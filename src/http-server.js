import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {assistantStatus,answerAssistant} from './assistant-server.js';
import {createLimiter,normalizeOrigin,sameOrigin,clientKey,readObject,securityHeaders} from './server-security.js';

export async function createAppServer({root='dist',production=false,publicOrigin='',status=assistantStatus,answer=answerAssistant,limiter=createLimiter(),trustFlyClientIp=false}={}){
 root=await fs.realpath(root);
 publicOrigin=normalizeOrigin(publicOrigin,{production});
 if(production&&!publicOrigin)throw Error('Set PUBLIC_ORIGIN to the exact public HTTPS application origin.');
 const html=await fs.readFile(path.join(root,'index.html'),'utf8');
 const csp=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
 if(!csp)throw Error('Built Content-Security-Policy missing; rebuild before starting.');
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
 const json=(res,code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
 // One inference slot. Clients turned away while it was busy get the next turn
 // before the previous holder, so one client cannot hold the slot back-to-back.
 let busy=false,lastHolder;const waiting=new Map();
 const noteWaiting=client=>{if(waiting.has(client)||waiting.size<4096)waiting.set(client,Date.now());};
 const othersWaiting=client=>{const cutoff=Date.now()-60_000;for(const [key,time] of waiting){if(time<cutoff)waiting.delete(key);else if(key!==client)return true;}return false;};
 const server=http.createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
  securityHeaders(res,{csp,production});
  const timer=setTimeout(()=>{if(!res.writableEnded){res.writeHead(408,{'Connection':'close'});res.end();req.destroy();}},15000);
  timer.unref();res.once('close',()=>clearTimeout(timer));
  try{
   const url=new URL(req.url,'http://localhost');
   if(url.pathname==='/healthz'&&req.method==='GET'){json(res,200,{status:'ok'});return;}
   if(url.pathname.startsWith('/api/')){
    // The removed payment checker must not remain an exposed fetch proxy.
    if(!['/api/assistant/status','/api/assistant/answer'].includes(url.pathname)){json(res,404,{error:'Not found.'});return;}
    if(req.method!=='POST'){json(res,405,{error:'Method not allowed.'});return;}
    if(!sameOrigin(req,publicOrigin)){json(res,403,{error:'Same-origin request required.'});return;}
    const client=clientKey(req,{trustFlyClientIp});
    // Busy rejections do not spend the client's budget.
    if(busy){noteWaiting(client);json(res,429,{error:'Assistant is busy. Try again shortly.'});return;}
    if(client===lastHolder&&othersWaiting(client)){json(res,429,{error:'Assistant is serving other visitors. Try again shortly.'});return;}
    if(!limiter(client)){res.setHeader('Retry-After','60');json(res,429,{error:'Too many assistant requests. Try again in a minute.'});return;}
    const body=await readObject(req);
    // A second request may have acquired the slot while this body was arriving.
    if(busy){noteWaiting(client);json(res,429,{error:'Assistant is busy. Try again shortly.'});return;}
    if(url.pathname.endsWith('/status')){
     if(Object.keys(body).length){json(res,400,{error:'Invalid request.'});return;}
    }else if(Object.keys(body).length!==1||!(typeof body.id==='string'||typeof body.question==='string')){json(res,400,{error:'Invalid assistant request.'});return;}
    clearTimeout(timer);busy=true;lastHolder=client;waiting.delete(client);
    // A visitor who disconnects must not keep holding the only inference slot: abort the model call so the slot frees at once.
    const abandoned=new AbortController();const onClose=()=>{if(!res.writableEnded)abandoned.abort();};res.once('close',onClose);
    try{json(res,200,url.pathname.endsWith('/status')?await status({signal:abandoned.signal}):await answer({...body,signal:abandoned.signal}));}
    finally{busy=false;res.off('close',onClose);}
    return;
   }
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
   const pathname=decodeURIComponent(url.pathname);
   const file=await fs.realpath(path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname)));
   if(!file.startsWith(root+path.sep))throw Error('Outside root');
   const data=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
   res.end(req.method==='HEAD'?undefined:data);
  }catch(error){
   if(res.writableEnded||res.destroyed)return;
   const code=[400,413,415,502,503].includes(error.status)?error.status:404;
   json(res,code,{error:code===404?'Not found.':code>=500?'Assistant unavailable.':error.message});
  }finally{if(res.writableEnded)clearTimeout(timer);}
 });
 server.maxRequestsPerSocket=100;
 return server;
}
