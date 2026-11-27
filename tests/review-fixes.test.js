import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createAppServer} from '../src/http-server.js';
import {createLimiter,sameOrigin,clientKey} from '../src/server-security.js';
import {STORE,LEGACY_STORE,migrateLegacyStore,hasStoredWallet} from '../src/storage-key.js';
import {installBackup} from '../src/backup-import.js';
import {privateAddress} from '../companion/nutnoal-companion.mjs';

const memoryStorage=(init={})=>{const m=new Map(Object.entries(init));return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),map:m};};

test('legacy vault moves to the new key, identical copies collapse, differing copies are both kept',()=>{
 let s=memoryStorage({[LEGACY_STORE]:'old'});
 assert.equal(migrateLegacyStore(s),'moved');assert.equal(s.getItem(STORE),'old');assert.equal(s.getItem(LEGACY_STORE),null);
 s=memoryStorage({[LEGACY_STORE]:'same',[STORE]:'same'});
 assert.equal(migrateLegacyStore(s),'moved');assert.equal(s.getItem(LEGACY_STORE),null);
 s=memoryStorage({[LEGACY_STORE]:'written-by-old-tab',[STORE]:'migrated-earlier'});
 assert.equal(migrateLegacyStore(s),'conflict');assert.equal(s.getItem(LEGACY_STORE),'written-by-old-tab');assert.equal(s.getItem(STORE),'migrated-earlier');
 assert.equal(migrateLegacyStore(memoryStorage()),'none');
 assert.equal(hasStoredWallet(memoryStorage({[LEGACY_STORE]:'x'})),true);assert.equal(hasStoredWallet(memoryStorage()),false);
});

test('app migrates the legacy key only while holding the wallet lock',async()=>{
 const src=await fs.readFile('src/app.js','utf8');
 assert.doesNotMatch(src,/localStorage\.removeItem\('quiet-give-v1'\)/);
 assert.match(src,/navigator\.locks\.request\('quiet-give-wallet',\{ifAvailable:true\},lock=>\{if\(lock&&migrateLegacyStore/);
 assert.match(src,/exclusive\(async\(\)=>\{try\{const migration=migrateLegacyStore\(localStorage\);const raw=localStorage\.getItem\(STORE\)/);
});

test('backup restore refuses a profile holding only a legacy vault',async()=>{
 const storage=memoryStorage({[LEGACY_STORE]:'old'});
 const locks={request:(_n,_o,fn)=>fn({})};
 await assert.rejects(installBackup({locks,storage,store:STORE,legacyStore:LEGACY_STORE,file:{size:10,text:async()=>'{}'},password:'p',validate:async()=>{}}),/empty browser profile/);
 assert.equal(storage.getItem(STORE),null);
});

test('development origin check rejects DNS-rebound Host headers',()=>{
 const req=(host,origin)=>({headers:{host,origin}});
 assert.equal(sameOrigin(req('evil.test:5173','http://evil.test:5173'),''),false);
 assert.equal(sameOrigin(req('127.0.0.1:5173','http://127.0.0.1:5173'),''),true);
 assert.equal(sameOrigin(req('localhost:5173','http://localhost:5173'),''),true);
 assert.equal(sameOrigin(req('evil.test','https://good.test'),'https://good.test'),true);
});

test('Fly-Client-IP is used only when explicitly trusted and valid',()=>{
 const req={headers:{'fly-client-ip':'203.0.113.9'},socket:{remoteAddress:'fdaa::1'}};
 assert.equal(clientKey(req),'fdaa::1');
 assert.equal(clientKey(req,{trustFlyClientIp:true}),'203.0.113.9');
 assert.equal(clientKey({headers:{'fly-client-ip':'not-an-ip'},socket:{remoteAddress:'fdaa::1'}},{trustFlyClientIp:true}),'fdaa::1');
});

test('a client turned away while busy gets the next turn before the previous holder',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'nutnoal-fair-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.writeFile(path.join(root,'index.html'),'<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">');
 let release,started;const pending=new Promise(r=>release=r),begun=new Promise(r=>started=r);let calls=0;
 const server=await createAppServer({root,trustFlyClientIp:true,limiter:createLimiter({limit:10}),answer:async()=>{calls++;if(calls===1){started();await pending;}return {answer:'ok'};}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();return new Promise(r=>server.close(r));});
 const base='http://127.0.0.1:'+server.address().port;
 const ask=ip=>fetch(base+'/api/assistant/answer',{method:'POST',headers:{Origin:base,'Content-Type':'application/json','Fly-Client-IP':ip},body:JSON.stringify({question:'q'})});
 const first=ask('198.51.100.1');await begun;
 assert.equal((await ask('198.51.100.2')).status,429);
 release();assert.equal((await first).status,200);
 const again=await ask('198.51.100.1');assert.equal(again.status,429);assert.match((await again.json()).error,/other visitors/);
 assert.equal((await ask('198.51.100.2')).status,200);
 assert.equal((await ask('198.51.100.1')).status,200);
});

test('companion blocks private IPv4 embedded in NAT64, 6to4 and IPv4-compatible IPv6',()=>{
 for(const a of ['64:ff9b::7f00:1','64:ff9b::a9fe:a9fe','64:ff9b:1::1','::127.0.0.1','::','::1','2002:7f00:1::1','2002:a00:1::1','::ffff:7f00:1','fec0::1','fe80::1%eth0','fd00::1','2001::1','2001:db8::1','ff02::1'])assert.equal(privateAddress(a),true,a);
 for(const a of ['64:ff9b::808:808','2002:808:808::1','::ffff:8.8.8.8','2606:4700::1111','2001:4860:4860::8888','1.1.1.1'])assert.equal(privateAddress(a),false,a);
});
