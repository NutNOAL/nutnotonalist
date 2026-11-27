// Authenticated, bounded VPS bridge. Only a TLS reverse proxy may reach it.
import http from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {readObject,createLimiter,clientKey,securityHeaders} from './server-security.js';
const digest=value=>createHash('sha256').update(value).digest();

export function createOllamaBridge({token,fetchImpl=globalThis.fetch,limiter=createLimiter()}={}){
 if(!/^[A-Za-z0-9_-]{43,256}$/.test(token||''))throw Error('A protected bridge token is required.');
 const expected=digest('Bearer '+token);let busy=false;
 const send=(res,code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
 const server=http.createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
  securityHeaders(res);
  const timer=setTimeout(()=>{if(!res.writableEnded){res.writeHead(408,{'Connection':'close'});res.end();req.destroy();}},15000);
  timer.unref();res.once('close',()=>clearTimeout(timer));
  try{
   if(!timingSafeEqual(expected,digest(req.headers.authorization||''))){send(res,401,{error:'Unauthorized.'});return;}
   if(!limiter(clientKey(req))){res.setHeader('Retry-After','60');send(res,429,{error:'Too many requests.'});return;}
   const tags=req.url==='/api/tags'&&req.method==='GET';
   const generate=req.url==='/api/generate'&&req.method==='POST';
   if(!tags&&!generate){send(res,404,{error:'Not found.'});return;}
   if(busy){send(res,429,{error:'Assistant busy.'});return;}
   let body;
   if(generate){
    body=await readObject(req,16384);
    if(body.model!=='llama3.2:3b'||body.stream!==false||typeof body.prompt!=='string'||body.prompt.length>14000||typeof body.system!=='string'||body.system.length>2000){send(res,400,{error:'Invalid model request.'});return;}
    // Do not forward caller-supplied model options, tools, images, or keep_alive.
    body={model:'llama3.2:3b',stream:false,prompt:body.prompt,system:body.system,options:{temperature:0,num_predict:200,num_ctx:4096},keep_alive:'5m'};
   }
   if(busy){send(res,429,{error:'Assistant busy.'});return;}
   clearTimeout(timer);busy=true;
   try{
    const response=await fetchImpl('http://127.0.0.1:11434'+(tags?'/api/tags':'/api/generate'),{method:tags?'GET':'POST',redirect:'error',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(tags?8000:40000),...(body?{body:JSON.stringify(body)}:{})});
    if(!response.ok)throw Error('Upstream unavailable');
    let size=0;const chunks=[];
    for await(const chunk of response.body){size+=chunk.length;if(size>131072)throw Error('Upstream too large');chunks.push(chunk);}
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(tags){send(res,200,{models:Array.isArray(data.models)?data.models.filter(m=>m.name==='llama3.2:3b').map(m=>({name:m.name})):[]});}
    else if(data.done===true&&typeof data.response==='string')send(res,200,{done:true,response:data.response.slice(0,2000)});
    else throw Error('Incomplete model response');
   }finally{busy=false;}
  }catch(error){if(!res.writableEnded&&!res.destroyed)send(res,[400,413,415].includes(error.status)?error.status:503,{error:'Assistant request failed.'});}
  finally{if(res.writableEnded)clearTimeout(timer);}
 });
 server.maxRequestsPerSocket=100;return server;
}
