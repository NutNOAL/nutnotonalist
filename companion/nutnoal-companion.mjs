// Optional NutNOAL local companion. Runs only on 127.0.0.1 and never proxies via cloud.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns/promises';
import net from 'node:net';
import {pathToFileURL} from 'node:url';

const PORT=Number(process.env.NUTNOAL_COMPANION_PORT||11435);
const APP_ORIGIN=process.env.NUTNOAL_ORIGIN||'http://127.0.0.1:5173';
const MAX_BYTES=750_000;
const TIMEOUT_MS=10_000;

function privateV4(address){
  const [a,b]=address.split('.').map(Number);
  return a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===0||b===88||b===168)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51)||a===203&&b===0;
}
// Expand an IPv6 address (including a trailing dotted IPv4 part) to 8 numeric groups.
function ipv6Groups(address){
  let text=address;
  const dotted=text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if(dotted){const p=dotted[2].split('.').map(Number);text=dotted[1]+(p[0]<<8|p[1]).toString(16)+':'+(p[2]<<8|p[3]).toString(16);}
  const [head,tail]=text.split('::');
  const h=head?head.split(':'):[],t=tail?tail.split(':'):[];
  const groups=tail===undefined?h:[...h,...Array(8-h.length-t.length).fill('0'),...t];
  return groups.map(group=>parseInt(group,16));
}
const embeddedV4=(hi,lo)=>[hi>>8,hi&255,lo>>8,lo&255].join('.');
export function privateAddress(address){
  const normalized=address.toLowerCase().replace(/^\[|\]$/g,'').replace(/%.*$/,'');
  const family=net.isIP(normalized);
  if(family===4)return privateV4(normalized);
  if(family!==6)return true;
  const g=ipv6Groups(normalized);
  if(g.length!==8||g.some(x=>!Number.isInteger(x)||x<0||x>0xffff))return true;
  // ::/8 — IPv4-mapped (::ffff:a.b.c.d) is judged by its IPv4 address; everything
  // else here (::, ::1, IPv4-compatible ::a.b.c.d, SIIT) is blocked.
  if(g[0]===0)return g.slice(0,5).every(x=>x===0)&&g[5]===0xffff?privateV4(embeddedV4(g[6],g[7])):true;
  // NAT64: the well-known prefix reaches the embedded IPv4 address; local-use NAT64 (64:ff9b:1::/48) is private.
  if(g[0]===0x64&&g[1]===0xff9b)return g.slice(2,6).every(x=>x===0)?privateV4(embeddedV4(g[6],g[7])):true;
  if(g[0]===0x2002)return privateV4(embeddedV4(g[1],g[2])); // 6to4
  if(g[0]===0x100&&g[1]===0&&g[2]===0&&g[3]===0)return true; // discard-only
  if(g[0]===0x2001&&(g[1]<0x200||g[1]===0xdb8))return true; // IETF special-purpose (incl. Teredo), documentation
  if((g[0]&0xfe00)===0xfc00)return true; // unique local
  if((g[0]&0xffc0)===0xfe80||(g[0]&0xffc0)===0xfec0)return true; // link-local, site-local
  if((g[0]&0xff00)===0xff00)return true; // multicast
  return false;
}
export async function publicHttpsTarget(raw,lookup=dns.lookup){
  let url;try{url=new URL(raw);}catch{throw Error('Invalid URL.');}
  if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('Only normal HTTPS URLs are allowed.');
  const hostname=url.hostname.replace(/^\[|\]$/g,'');
  if(hostname==='localhost'||net.isIP(hostname)&&privateAddress(hostname))throw Error('Local and private addresses are blocked.');
  const records=net.isIP(hostname)?[{address:hostname}]:await lookup(hostname,{all:true,verbatim:true});
  if(!records.length||records.some(record=>privateAddress(record.address)))throw Error('Private-network target blocked.');
  return {url,address:records[0].address,family:net.isIP(records[0].address)};
}
export async function publicHttpsUrl(raw,lookup=dns.lookup){return (await publicHttpsTarget(raw,lookup)).url;}
export function textFromHtml(html){
  return html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<noscript\b[\s\S]*?<\/noscript>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim().slice(0,120_000);
}
const MATCHERS={
 lightning:/\b(lightning|bolt\s?11|lnurl|lnbc)\b/i,
 bitcoin:/\b(bitcoin|btc|on[- ]chain)\b/i,
 card:/\b(credit\s*card|debit\s*card|card\s*payment|visa|mastercard|american\s*express)\b/i
};
export function detectPaymentOptions(text){
  const evidence=[];const options={lightning:false,bitcoin:false,card:false};
  for(const [kind,matcher] of Object.entries(MATCHERS)){
    const match=matcher.exec(text);if(!match)continue;
    options[kind]=true;const start=Math.max(0,match.index-90),end=Math.min(text.length,match.index+match[0].length+130);
    evidence.push({type:kind,text:text.slice(start,end)});
  }
  return {options,evidence};
}
export async function fetchPublicPage(target){
  const {url,address,family}=target;
  return new Promise((resolve,reject)=>{
    let settled=false;
    const fail=error=>{if(!settled){settled=true;reject(error);}};
    // Disable Node's multi-address connection mode: it asks custom lookup
    // functions for an address list, while this checker deliberately pins one
    // validated address to prevent DNS rebinding.
    const request=https.request(url,{headers:{Accept:'text/html,application/xhtml+xml'},autoSelectFamily:false,lookup:(_host,_options,done)=>done(null,address,family)},response=>{
      if(response.statusCode>=300&&response.statusCode<400){response.resume();return fail(Error('Redirects are not followed. Use the final HTTPS page URL.'));}
      if(response.statusCode===401||response.statusCode===403){response.resume();return fail(Error('The site blocked this public-page checker (HTTP '+response.statusCode+'). It may require a normal browser, cookies, login, or bot check. Inspect payment options manually; do not retry automatically.'));}
      if(response.statusCode<200||response.statusCode>=300){response.resume();return fail(Error('Page returned HTTP '+response.statusCode+'.'));}
      const type=response.headers['content-type']||'';if(!type.includes('text/html')){response.resume();return fail(Error('The URL did not return an HTML page.'));}
      const chunks=[];let size=0;
      response.on('data',chunk=>{size+=chunk.length;if(size>MAX_BYTES){request.destroy();fail(Error('Page is too large.'));}else chunks.push(chunk);});
      response.on('end',()=>{if(!settled){settled=true;resolve(Buffer.concat(chunks).toString('utf8'));}});
      response.on('error',fail);
    });
    request.setTimeout(TIMEOUT_MS,()=>request.destroy(Error('Page request timed out.')));
    request.on('error',fail);request.end();
  });
}
function send(res,status,body){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':APP_ORIGIN,'Vary':'Origin'});res.end(JSON.stringify(body));}
export function startCompanion(){return http.createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(req.method==='OPTIONS'&&origin===APP_ORIGIN){res.writeHead(204,{'Access-Control-Allow-Origin':APP_ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'});res.end();return;}
  if(req.method==='GET'&&req.url==='/v1/status'&&origin===APP_ORIGIN){send(res,200,{status:'ready'});return;}
  if(req.method!=='POST'||req.url!=='/v1/check-payment-options'||origin!==APP_ORIGIN){send(res,404,{error:'Not found.'});return;}
  try{
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw Error('Request too large.');}
    const body=JSON.parse(raw);if(!body||typeof body.url!=='string')throw Error('Missing URL.');
    const target=await publicHttpsTarget(body.url);const html=await fetchPublicPage(target);const result=detectPaymentOptions(textFromHtml(html));
    send(res,200,{checkedUrl:target.url.href,options:result.options,evidence:result.evidence,notice:'Public-page labels only. Choose a route yourself and confirm actual checkout options before paying.'});
  }catch(error){send(res,400,{error:error.message||'Check failed.'});}
}).listen(PORT,'127.0.0.1',()=>console.log(`NutNOAL local companion: http://127.0.0.1:${PORT} · allowed origin ${APP_ORIGIN}`));}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)startCompanion();
