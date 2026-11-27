import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {createAppServer} from '../src/http-server.js';
import {createLimiter,sameOrigin,normalizeOrigin} from '../src/server-security.js';
import {createTransport,loadToken} from '../src/ollama-transport.js';
import {createOllamaBridge} from '../src/ollama-bridge.js';

async function listen(t,server){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
 return 'http://127.0.0.1:'+server.address().port;
}
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'nutnoal-http-test-'));
 await fs.writeFile(path.join(root,'index.html'),'<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-fixture\'">Test');
 t.after(()=>fs.rm(root,{recursive:true,force:true}));return root;
}
const post=(origin,body)=>({method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});

test('production requires explicit HTTPS origin and ignores forwarded host spoofing',async t=>{
 const root=await fixture(t);
 await assert.rejects(createAppServer({root,production:true}),/PUBLIC_ORIGIN/);
 assert.throws(()=>normalizeOrigin('http://example.test',{production:true}));
 assert.equal(sameOrigin({headers:{origin:'https://evil.test',host:'good.test','x-forwarded-host':'evil.test'}},'https://good.test'),false);
});
test('HTTP responses preserve CSP, secure errors, reject cross-origin and disabled checker',async t=>{
 const root=await fixture(t);let calls=0;
 const base=await listen(t,await createAppServer({root,production:true,publicOrigin:'https://app.example',status:async()=>{calls++;return {status:'ready'};}}));
 for(const resource of ['/','/missing','/healthz']){
  const response=await fetch(base+resource);
  assert.match(response.headers.get('content-security-policy'),/sha256-fixture/);
  assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(response.headers.get('x-frame-options'),'DENY');
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  assert.match(response.headers.get('strict-transport-security'),/31536000/);
 }
 let r=await fetch(base+'/api/assistant/status',post('https://evil.test',{}));assert.equal(r.status,403);assert.equal(calls,0);
 r=await fetch(base+'/api/payment-check',post('https://app.example',{url:'https://example.test'}));assert.equal(r.status,404);
 r=await fetch(base+'/api/assistant/status',post('https://app.example',{}));assert.equal(r.status,200);assert.equal(calls,1);
 r=await fetch(base+'/api/assistant/status',post('https://app.example',null));assert.equal(r.status,400);
 r=await fetch(base+'/api/assistant/status',post('https://app.example',{question:'x'.repeat(9000)}));assert.equal(r.status,413);
 r=await fetch(base+'/api/assistant/status',{method:'POST',headers:{Origin:'https://app.example','Content-Type':'text/plain'},body:'{}'});assert.equal(r.status,415);
});
test('rate limits have global cap, bounded clients and refill',()=>{
 let now=0;const limit=createLimiter({limit:2,globalLimit:3,maxClients:2,windowMs:60,now:()=>now});
 assert(limit('a'));assert(limit('a'));assert(!limit('a'));assert(limit('b'));assert(!limit('c'));
 now=61;assert(limit('c'));
});
test('HTTP inference slots and rate limit reject overlapping and excess work',async t=>{
 const root=await fixture(t);let release,started;const pending=new Promise(r=>release=r),begun=new Promise(r=>started=r);
 let calls=0;
 const base=await listen(t,await createAppServer({root,limiter:createLimiter({limit:2}),answer:async()=>{calls++;started();await pending;return {answer:'ok'};}}));
 const first=fetch(base+'/api/assistant/answer',post(base,{question:'What is Cashu?'}));
 await begun;
 const second=await fetch(base+'/api/assistant/answer',post(base,{question:'Again'}));assert.equal(second.status,429);assert.equal(calls,1);
 release();assert.equal((await first).status,200);
 // The busy rejection did not spend budget: one more request fits, then the limit applies.
 const third=await fetch(base+'/api/assistant/answer',post(base,{question:'Again'}));assert.equal(third.status,200);
 const fourth=await fetch(base+'/api/assistant/answer',post(base,{question:'Again'}));assert.equal(fourth.status,429);assert.equal(fourth.headers.get('retry-after'),'60');
});
test('remote model transport requires private token file, HTTPS, and rejects redirects',async t=>{
 const root=await fixture(t);const file=path.join(root,'token');
 await fs.writeFile(file,randomBytes(32).toString('base64url'),{mode:0o600});
 assert.throws(()=>createTransport({NUTNOAL_OLLAMA_URL:'http://remote.example'}),/HTTPS/);
 assert.throws(()=>createTransport({NUTNOAL_OLLAMA_URL:'https://remote.example'}),/token file/);
 assert.throws(()=>createTransport({NUTNOAL_OLLAMA_URL:'https://user:password@remote.example'}),/credentials/);
 const transport=createTransport({NUTNOAL_OLLAMA_URL:'https://remote.example',NUTNOAL_OLLAMA_TOKEN_FILE:file});
 await transport('/api/tags',{},async(url,options)=>{assert.equal(url,'https://remote.example/api/tags');assert.equal(options.redirect,'error');assert.ok(options.headers.Authorization.startsWith('Bearer '));});
 await fs.chmod(file,0o644);assert.throws(()=>loadToken(file),/private regular file/);
 const managed=createTransport({NUTNOAL_OLLAMA_URL:'https://remote.example',NUTNOAL_OLLAMA_TOKEN:randomBytes(32).toString('base64url')});
 await managed('/api/tags',{},async(url,options)=>{assert.ok(options.headers.Authorization.startsWith('Bearer '));});
});
test('bridge authenticates before model access and only forwards bounded allowed operations',async t=>{
 const token=randomBytes(32).toString('base64url');let calls=0;
 const base=await listen(t,createOllamaBridge({token,fetchImpl:async(url,options)=>{
  calls++;assert.equal(url,'http://127.0.0.1:11434/api/generate');
  const body=JSON.parse(options.body);assert.equal(body.options.num_predict,200);assert.equal(body.tools,undefined);assert.equal(body.keep_alive,'5m');
  return new Response(JSON.stringify({done:true,response:'Test answer'}));
 }}));
 let r=await fetch(base+'/api/generate',post(base,{}));assert.equal(r.status,401);assert.equal(calls,0);
 const opts=post(base,{model:'llama3.2:3b',stream:false,prompt:'Test',system:'Test',options:{num_predict:999999},tools:['disallowed']});opts.headers.Authorization='Bearer '+token;
 r=await fetch(base+'/api/delete',opts);assert.equal(r.status,404);assert.equal(calls,0);
 r=await fetch(base+'/api/generate',opts);assert.equal(r.status,200);assert.equal(calls,1);assert.equal((await r.json()).response,'Test answer');
});
