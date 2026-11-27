import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs/promises';import {readFileSync} from 'node:fs';import os from 'node:os';import path from 'node:path';
import {Amount} from '@cashu/cashu-ts';
import {CashWallet,num,total} from '../src/wallet.js';
import {sendEcash} from '../src/send-ecash.js';
import {migrateRecovered,recoverReceive} from '../src/receive.js';
import {requireConnection} from '../src/connection.js';
import {createAppServer} from '../src/http-server.js';
import {createLimiter} from '../src/server-security.js';
import {assistantStatus,answerAssistant} from '../src/assistant-server.js';

const id='009a1f293253e41e',C='02'+'11'.repeat(32);
const proof=(secret,amount)=>({id,amount,secret,C});

// #10: Amount values are read without the implicit coercion that throws in cashu-ts v5.
test('amount helpers read cashu-ts Amounts without deprecated coercion',()=>{
 const warn=console.warn;const warnings=[];console.warn=(...a)=>warnings.push(a.join(' '));
 try{
  assert.equal(total([{amount:Amount.from(5)},{amount:3},{amount:'2'}]),10);
  assert.equal(num(Amount.from(64)),64);assert.equal(num('7'),7);assert.equal(num(undefined),NaN);
  assert.equal(Number.isSafeInteger(num(Amount.from('18446744073709551615'))),false);
 }finally{console.warn=warn;}
 assert.deepEqual(warnings.filter(w=>/coercion/.test(w)),[]);
});

// #7: before a spend only the selected inputs are sent to the mint for a state check.
function payWallet(){
 const state={mint:'https://mint.example',proofs:[proof('a',8),proof('b',4),proof('c',2)],pending:null};
 const w=new CashWallet(state,async()=>{});const checked=[];
 w.sdk={checkProofsStates:async ps=>{checked.push(ps.map(p=>p.secret));return ps.map(()=>({state:'UNSPENT'}));},
  selectProofsToSend:proofs=>({send:[proofs[0]],keep:proofs.slice(1)}),
  ops:{meltBolt11:quote=>({asRandom:()=>({prepare:async()=>({quote,outputData:[]})})})},
  completeMelt:async preview=>({quote:{...preview.quote,state:'PAID'},change:[]})};
 return {w,state,checked};
}
test('Lightning payment checks only the inputs it spends',async()=>{
 const {w,checked}=payWallet();
 assert.equal(await w.pay({quote:'q',amount:7,fee_reserve:1},'donation'),'Lightning payment confirmed by mint');
 assert.deepEqual(checked,[['a']]);
});
test('a pending selected input still stops the payment before reservation',async()=>{
 const {w,state}=payWallet();w.sdk.checkProofsStates=async ps=>ps.map(()=>({state:'PENDING'}));
 await assert.rejects(w.pay({quote:'q',amount:7,fee_reserve:1}),/reports as pending/);
 assert.equal(state.pending,null);assert.equal(state.proofs.length,3);
});
test('explicit Verify still checks every token',async()=>{
 const {w,checked}=payWallet();await w.checkBalance();assert.deepEqual(checked,[['a','b','c']]);
});
test('ecash send checks only the swap inputs',async()=>{
 const {w,checked}=payWallet();
 w.sdk.prepareSwapToSend=async(amount,proofs)=>({amount,fees:0,keysetId:id,inputs:[proofs[1]],sendOutputs:[{blindedMessage:{amount:4}}],keepOutputs:[]});
 w.sdk.checkProofsStates=async ps=>{checked.push(ps.map(p=>p.secret));throw Error('stop after check');};
 await assert.rejects(sendEcash(w,4,{cost:4,tokenValue:4}),/stop after check/);
 assert.deepEqual(checked,[['b']]);assert.equal(w.state.pending,null);assert.equal(w.state.proofs.length,3);
});

// #6: a donation payment re-asks for the VPN in place after the tab was hidden.
function loadApp({vpn='',purpose='donation',checkpoint=async()=>{}}={}){
 const elements=new Map(),listeners={};let ctx;
 const get=id=>{if(!elements.has(id))elements.set(id,{value:({vpn,location:'skip',purpose,method:'unknown'})[id]??'',hidden:true,checked:true,textContent:'',addEventListener(){},querySelector:()=>({}),contains:()=>false});return elements.get(id);};
 const calls=[];
 const context=vm.createContext({requireConnection,checkpoint:async(...a)=>{calls.push(a[1]);return checkpoint();},initWalletPopover:fn=>{ctx=fn;return {};},httpsURL:x=>x,document:{getElementById:get,querySelectorAll:()=>[],addEventListener:(event,fn)=>listeners[event]=fn,visibilityState:'visible'},window:{addEventListener(){}},navigator:{},location:{hash:'#payment'},MutationObserver:class{observe(){}},total:()=>0});
 vm.runInContext(readFileSync('src/app.js','utf8').replace(/^import .*;\n/gm,''),context);
 return {get,calls,listeners,context,authorize:args=>ctx().authorizePayment(args),revision:()=>vm.runInContext('reviewRevision',context)};
}
test('wallet Pay re-confirms the VPN in place for a donation instead of failing',async()=>{
 const app=loadApp();
 await app.authorize({purpose:'donation',quoteRevision:app.revision()});
 assert.deepEqual(app.calls,['Confirm VPN before paying']);assert.equal(app.get('vpn').value,'on');
});
test('declining the VPN re-confirmation blocks the payment',async()=>{
 const app=loadApp({checkpoint:async()=>{throw Error('Paused. Nothing was sent.');}});
 await assert.rejects(app.authorize({purpose:'donation',quoteRevision:app.revision()}),/Paused/);
 assert.equal(app.get('vpn').value,'');
});
test('an already confirmed VPN pays without a dialog, and a hidden tab during the dialog voids the quote',async()=>{
 const ok=loadApp({vpn:'on'});await ok.authorize({purpose:'donation',quoteRevision:ok.revision()});assert.deepEqual(ok.calls,[]);
 let app;app=loadApp({checkpoint:async()=>{app.context.document.visibilityState='hidden';app.listeners.visibilitychange();}});
 await assert.rejects(app.authorize({purpose:'donation',quoteRevision:app.revision()}),/fresh quote/);
});

// #9: a visitor who disconnects frees the single assistant slot at once.
test('assistant aborts the model call when the visitor disconnects',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'nutnoal-abort-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.writeFile(path.join(root,'index.html'),'<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">Test');
 let started,aborted;const isStarted=new Promise(r=>started=r),isAborted=new Promise(r=>aborted=r);let calls=0;
 const server=await createAppServer({root,limiter:createLimiter({limit:10}),answer:async({signal})=>{if(++calls>1)return {answer:'second'};started();await new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted();reject(Object.assign(Error('aborted'),{status:503}));}));}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();return new Promise(r=>server.close(r));});
 const base='http://127.0.0.1:'+server.address().port;
 const post=(body,signal)=>fetch(base+'/api/assistant/answer',{method:'POST',signal,headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const leaving=new AbortController();const first=post({question:'What is Cashu?'},leaving.signal).catch(()=>null);
 await isStarted;leaving.abort();await first;await isAborted;
 const next=await post({question:'Again?'});assert.equal(next.status,200);assert.equal((await next.json()).answer,'second');
});
test('assistant calls pass the disconnect signal to the model request',async()=>{
 const controller=new AbortController();controller.abort();
 const seen=[];const fetchImpl=async(url,opts)=>{seen.push(opts.signal.aborted);throw Error('aborted');};
 assert.equal((await assistantStatus({fetchImpl,signal:controller.signal})).status,'unavailable');
 await assert.rejects(answerAssistant({id:'cashu-basics',fetchImpl,signal:controller.signal}),e=>e.status===503);
 assert.deepEqual(seen,[true,true]);
});

// #8: tokens recovered from an older phrase are moved to the current seed.
function migrationWallet(){
 const w=new CashWallet({mint:'https://mint.example',seed:'ab'.repeat(32),proofs:[proof('keep',2),proof('old1',8),proof('old2',4)],pending:null},async()=>{});
 const calls={prepare:[],swap:0};
 w.sdk={getFeesForProofs:ps=>ps.length?1:0,
  prepareSwapToReceive:async(proofs,config,outputs)=>{calls.prepare.push({secrets:proofs.map(p=>p.secret),outputs});return {amount:11,fees:1,keysetId:id,inputs:proofs,keepOutputs:[],sendOutputs:[]};},
  completeSwap:async()=>{calls.swap++;return {keep:[proof('new8',8),proof('new2',2),proof('new1',1)],send:[]};}};
 return {w,calls};
}
test('recovered tokens are swapped to the current seed without recording a receipt',async()=>{
 const {w,calls}=migrationWallet();
 const message=await migrateRecovered(w,[proof('old1',8),proof('old2',4)]);
 assert.match(message,/Moved 11 sats/);
 assert.deepEqual(calls.prepare,[{secrets:['old1','old2'],outputs:{type:'deterministic',counter:0}}]);
 assert.deepEqual(w.state.proofs.map(p=>p.secret).sort(),['keep','new1','new2','new8']);
 assert.equal(w.state.pending,null);assert.equal(w.state.lastReceive,undefined);
});
test('an interrupted move stays pending and Check pending finishes it',async()=>{
 const {w}=migrationWallet();const complete=w.sdk.completeSwap;let fail=true;
 w.sdk.completeSwap=async()=>{if(fail)throw Error('offline');return complete();};w.sdk.mint={restore:async()=>{throw Error('offline');}};
 assert.match(await migrateRecovered(w,[proof('old1',8),proof('old2',4)]),/unresolved/);
 assert.equal(w.state.pending.kind,'receive');assert.equal(w.state.pending.migration,true);
 assert.deepEqual(w.state.proofs.map(p=>p.secret),['keep']);
 fail=false;assert.match(await w.recover(),/moved to your current phrase/);
 assert.equal(w.state.pending,null);assert.equal(total(w.state.proofs),13);assert.equal(w.state.lastReceive,undefined);
});
test('recovered tokens are left alone when moving them is not possible or not worth it',async()=>{
 const legacy=migrationWallet();delete legacy.w.state.seed;assert.equal(await migrateRecovered(legacy.w,[proof('old1',8)]),'');
 const dust=migrationWallet();dust.w.sdk.getFeesForProofs=()=>12;assert.match(await migrateRecovered(dust.w,[proof('old1',8),proof('old2',4)]),/less than the mint fee/);
 const changed=migrationWallet();changed.w.sdk.prepareSwapToReceive=async proofs=>({fees:2,inputs:proofs});assert.match(await migrateRecovered(changed.w,[proof('old1',8)]),/fee changed/);
 for(const {w,calls} of [legacy,dust,changed]){assert.equal(w.state.pending,null);assert.equal(w.state.proofs.length,3);assert.equal(calls.swap,0);}
 assert.equal(dust.calls.prepare.length,0);
});
test('a normal receive still records its receipt',async()=>{
 const {w}=migrationWallet();w.state.pending={kind:'receive',net:11,preview:(await import('@cashu/cashu-ts')).serializeSwapPreview({amount:11,fees:1,keysetId:id,inputs:[proof('t',12)],keepOutputs:[],sendOutputs:[]})};
 assert.match(await recoverReceive(w),/Cashu received/);assert.equal(w.state.lastReceive.amount,11);
});
