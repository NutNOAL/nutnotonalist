import {isIP} from 'node:net';

// Fixed windows, bounded memory, no persistence or raw-IP logging.
// Forwarded headers are intentionally not trusted. A shared reverse proxy may
// share one bucket; the global budget still protects inference from IP rotation.
export function createLimiter({limit=10,globalLimit=30,windowMs=60_000,maxClients=4096,now=Date.now}={}){
 const clients=new Map();let global={start:now(),count:0};
 return key=>{
  const time=now();
  if(time-global.start>=windowMs){global={start:time,count:0};clients.clear();}
  if(!clients.has(key)&&clients.size>=maxClients)return false;
  const count=clients.get(key)||0;
  if(count>=limit||global.count>=globalLimit)return false;
  clients.set(key,count+1);global.count++;return true;
 };
}
export function normalizeOrigin(value,{production=false}={}){
 if(!value)return '';
 const url=new URL(value);
 if(url.username||url.password||url.hash||url.search||url.pathname!=='/'||!['http:','https:'].includes(url.protocol)||(production&&url.protocol!=='https:'))throw Error('PUBLIC_ORIGIN must be an exact HTTPS origin in production.');
 return url.origin;
}
export function sameOrigin(req,publicOrigin){
 try{
  if(req.headers['sec-fetch-site']==='cross-site')return false;
  const origin=normalizeOrigin(req.headers.origin);
  return Boolean(origin)&&origin===(publicOrigin||'http://'+req.headers.host);
 }catch{return false;}
}
export function clientKey(req){
 const peer=req.socket.remoteAddress||'unknown';
 return isIP(peer)?peer:'unknown';
}
export async function readObject(req,limit=8192){
 const type=(req.headers['content-type']||'').split(';')[0].trim().toLowerCase();
 if(type!=='application/json')throw Object.assign(Error('Use application/json.'),{status:415});
 if(Number(req.headers['content-length'])>limit)throw Object.assign(Error('Request too large.'),{status:413});
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(Error('Request too large.'),{status:413});chunks.push(chunk);}
 let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(Error('Invalid JSON.'),{status:400});}
 if(!body||typeof body!=='object'||Array.isArray(body))throw Object.assign(Error('Expected a JSON object.'),{status:400});
 return body;
}
export function securityHeaders(res,{csp,production=false}={}){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');
 res.setHeader('Cross-Origin-Opener-Policy','same-origin');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Content-Security-Policy',(csp||"default-src 'none'; base-uri 'none'; form-action 'none'")+"; frame-ancestors 'none'");
 if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
}
