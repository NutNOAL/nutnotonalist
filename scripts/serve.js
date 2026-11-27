// Serve only the built public artifact. Fly terminates HTTPS at its proxy.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {assistantStatus,answerAssistant} from '../src/assistant-server.js';
import {publicHttpsTarget,fetchPublicPage,textFromHtml,detectPaymentOptions} from '../companion/nutnoal-companion.mjs';
const port=Number(process.env.PORT||5173);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
const host=process.env.HOST||(process.env.NODE_ENV==='production'?'0.0.0.0':'127.0.0.1');
const root=await fs.realpath('dist');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
let assistantBusy=false;
let paymentCheckBusy=false;
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
async function readJSON(req,limit=1024){let size=0,raw='';for await(const chunk of req){size+=chunk.length;if(size>limit)throw Error('Request too large.');raw+=chunk;}try{return JSON.parse(raw||'{}');}catch{throw Error('Invalid request.');}}
function samePublicOrigin(req){
 try{
  const origin=new URL(req.headers.origin);
  // A TLS reverse proxy may pass the backend an internal Host. Prefer its
  // original public host when supplied, but only compare hosts here: HTTPS is
  // terminated before this loopback server receives the request.
  const forwarded=req.headers['x-forwarded-host'];
  const host=(typeof forwarded==='string'?forwarded.split(',')[0].trim():req.headers.host);
  return Boolean(host)&&origin.host===host;
 }catch{return false;}
}
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/healthz'&&req.method==='GET'){json(res,200,{status:'ok'});return;}
 if(url.pathname.startsWith('/api/assistant/')){
  if(req.method!=='POST'){json(res,405,{error:'Method not allowed.'});return;}
  if(assistantBusy){json(res,429,{error:'Assistant is busy. Try again shortly.'});return;}
  const body=await readJSON(req,8192);
  if(url.pathname==='/api/assistant/status'){
   if(Object.keys(body).length){json(res,400,{error:'Invalid request.'});return;}
   assistantBusy=true;try{json(res,200,await assistantStatus());}finally{assistantBusy=false;}return;
  }
  if(url.pathname==='/api/assistant/answer'){
   if(Object.keys(body).length!==1||!(typeof body.id==='string'||typeof body.question==='string')){json(res,400,{error:'Invalid assistant request.'});return;}
   assistantBusy=true;try{json(res,200,await answerAssistant({id:body.id,question:body.question}));}catch(error){json(res,error.status||500,{error:error.message||'Assistant request failed.'});}finally{assistantBusy=false;}return;
  }
  json(res,404,{error:'Not found.'});return;
 }
 if(url.pathname==='/api/payment-check'){
  if(req.method!=='POST'){json(res,405,{error:'Method not allowed.'});return;}
  // Do not make this a general browser-accessible proxy. Same-origin fetches
  // carry Origin; use the proxy's forwarded public host when it is available.
  if(!samePublicOrigin(req)){json(res,403,{error:'Same-origin request required.'});return;}
  if(paymentCheckBusy){json(res,429,{error:'Payment checker is busy. Try again shortly.'});return;}
  try{
   const body=await readJSON(req,8192);
   if(Object.keys(body).length!==1||typeof body.url!=='string'){json(res,400,{error:'Invalid payment-check request.'});return;}
   paymentCheckBusy=true;
   const target=await publicHttpsTarget(body.url);
   const html=await fetchPublicPage(target);
   const result=detectPaymentOptions(textFromHtml(html));
   json(res,200,{checkedUrl:target.url.href,options:result.options,evidence:result.evidence,notice:'Public-page labels only. Choose a route yourself and confirm actual checkout options before paying.'});
  }catch(error){json(res,400,{error:error.message||'Payment check failed.'});}
  finally{paymentCheckBusy=false;}
  return;
 }
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
 const pathname=decodeURIComponent(url.pathname);
 const file=await fs.realpath(path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname)));
 if(!file.startsWith(root+path.sep))throw Error('Outside root');
 const data=await fs.readFile(file);
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Security-Policy':"frame-ancestors 'none'"});res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,host,()=>console.log(`NutNOAL listening on ${host}:${port}`));
