import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
function setup({stored=null}={}){
 const nodes=new Map(),events={};
 const get=id=>{
  if(!nodes.has(id))nodes.set(id,{value:'',hidden:true,textContent:'',checked:false,disabled:false,dataset:{},style:{},children:[],listeners:{},
   classList:{add(){},remove(){},toggle(){}},focus(){},
   addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);},
   async fire(type){for(const fn of this.listeners[type]??[])await fn({});},
   querySelector:s=>get(s),querySelectorAll:()=>[],replaceChildren(){this.children=[];this.value='';},
   append(el){this.children.push(el);if(this.children.length===1)this.value=el.value;}
  });return nodes.get(id);
 };
 const ctx={state:{proofs:[],mint:'https://mint.example'},wallet:null,total:()=>100,revision:0,
  paymentReviewVersion(){return ctx.revision;},paymentPurpose:()=> 'donation',
  authorizePayment:async({quoteRevision})=>{if(quoteRevision!==ctx.revision)throw Error('stale');}};
 ctx.wallet={sdk:{selectProofsToSend:()=>({send:[]}),getFeesForProofs:()=>0}};
 const document={getElementById:get,querySelectorAll:()=>[],visibilityState:'visible',createElement:()=>({value:'',textContent:''}),addEventListener:(e,f)=>events[e]=f};
 const sandbox=vm.createContext({document,window:{},localStorage:{getItem:()=>stored},setInterval,clearInterval});
 vm.runInContext(fs.readFileSync('src/wallet-popover.js','utf8').replace('export function','function'),sandbox);
 const api=sandbox.initWalletPopover(()=>ctx);
 return {get,ctx,api,hide:()=>{document.visibilityState='hidden';events.visibilitychange();}};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
test('popover discards late Lightning quote after invoice edit',async()=>{
 const {get,ctx}=setup(),d=deferred();ctx.wallet.quote=()=>d.promise;
 get('wpPayInvoice').value='invoice A';const request=get('wpQuote').fire('click');
 get('wpPayInvoice').value='invoice B';await get('wpPayInvoice').fire('input');
 d.resolve({amount:10,fee_reserve:1});await request;
 assert.equal(get('wpReview').hidden,true);assert.match(get('wpStatus').textContent,/review changed/);
});
test('popover discards late onchain quote after amount edit or background',async()=>{
 for(const change of ['edit','background']){
 const {get,ctx,hide}=setup(),d=deferred();ctx.wallet.quoteOnchain=()=>d.promise;
 get('wpOnchainAddress').value='address';get('wpOnchainAmount').value='10';
 const request=get('wpOnchainQuote').fire('click');
 if(change==='edit'){get('wpOnchainAmount').value='20';await get('wpOnchainAmount').fire('input');}else hide();
 d.resolve({amount:10,request:'address',fee_options:[{fee_index:0,fee_reserve:1,estimated_blocks:1}]});await request;
 assert.equal(get('wpOnchainReview').hidden,true);
 }
});
test('onchain fee must be selected and authorization can stop send',async()=>{
 const {get,ctx}=setup();let sends=0,auth=0;
 ctx.wallet.quoteOnchain=async()=>({amount:10,request:'address',fee_options:[0,1].map(fee_index=>({fee_index,fee_reserve:1,estimated_blocks:1}))});
 ctx.wallet.payOnchain=async()=>{sends++;};
 ctx.authorizePayment=async()=>{auth++;throw Error('VPN not confirmed');};
 await get('wpOnchainQuote').fire('click');
 assert.equal(get('wpOnchainPay').disabled,true);
 await get('wpOnchainPay').fire('click');assert.equal(auth,0);assert.equal(sends,0);
 get('wpOnchainFee').value='0';await get('wpOnchainFee').fire('change');
 await get('wpOnchainPay').fire('click');assert.equal(auth,1);assert.equal(sends,0);
});
test('authorization wait cannot send after close',async()=>{
 const {get,ctx,api}=setup(),d=deferred();let sends=0;
 ctx.wallet.quote=async()=>({amount:10,fee_reserve:1});
 ctx.wallet.pay=async()=>{sends++;};ctx.authorizePayment=()=>d.promise;
 await get('wpQuote').fire('click');const pending=get('wpPay').fire('click');api.closePop();d.resolve();await pending;assert.equal(sends,0);
});
test('funding invoice survives reopening and unpaid recovery',async()=>{
 const {get,ctx,api}=setup();
 ctx.state.pending={kind:'mint',quote:{request:'lnbc-test'}};
 ctx.wallet.recover=async()=> 'Awaiting Lightning payment';
 api.openPop('fund');assert.equal(get('wpInvoiceOut').value,'lnbc-test');
 await get('wpCheck').fire('click');assert.equal(get('wpFunding').hidden,false);
 api.closePop();api.openPop('fund');assert.equal(get('wpWalletLink').href,'lightning:lnbc-test');
 assert.equal(get('wpFund').disabled,true);
});
test('background and close clear displayed and entered secrets',()=>{
 for(const mode of ['close','background']){
 const {get,api,hide}=setup();
 for(const id of ['wpPassword','wpPasswordRecover','wpPasswordUnlock','wpRestorePhrase','restorePhrase'])get(id).value='synthetic secret';
 get('wpPhraseOut').textContent='synthetic phrase';
 if(mode==='close')api.closePop();else hide();
 assert.equal(get('wpPhraseOut').textContent,'');
 for(const id of ['wpPassword','wpPasswordRecover','wpPasswordUnlock','wpRestorePhrase','restorePhrase'])assert.equal(get(id).value,'');
 }
});

test('restore waits for completion then exposes recovery scan',async()=>{
 const {get,ctx}=setup(),d=deferred();ctx.state=null;
 get('wpRestorePhrase').value='synthetic test phrase';
 get('wpBip39Passphrase').value='synthetic passphrase';
 get('unlock').onclick=async()=>{await d.promise;ctx.state={proofs:[],seedRecovery:{seeds:[],cursors:{}}};};
 const request=get('wpRestoreBtn').fire('click');
 assert.equal(get('wpRecoverStatus').textContent,'Working…');
 assert.equal(get('bip39Passphrase').value,'synthetic passphrase');
 d.resolve();await request;
 assert.equal(get('wpRecoveryTools').hidden,false);
 assert.match(get('wpStatus').textContent,/not restored yet/);
 assert.equal(get('wpRestorePhrase').value,'');
 assert.equal(get('wpBip39Passphrase').value,'');
});
test('recovery scan requires backup confirmation and relays result',async()=>{
 const {get,ctx}=setup();ctx.state.seedRecovery={};let scans=0;
 get('scanSeed').onclick=async()=>{scans++;get('status').textContent='Scan paused safely';};
 await get('wpScanRecovery').fire('click');assert.equal(scans,0);
 get('wpRecoveryBackedUp').checked=true;await get('wpScanRecovery').fire('click');
 assert.equal(scans,1);assert.equal(get('recoveryBackedUp').checked,true);
 assert.equal(get('wpStatus').textContent,'Scan paused safely');
});

test('empty restore phrase cannot create a new wallet',async()=>{
 const {get,ctx}=setup();ctx.state=null;let calls=0;
 get('unlock').onclick=async()=>{calls++;};
 await get('wpRestoreBtn').fire('click');
 assert.equal(calls,0);assert.match(get('wpRecoverStatus').textContent,/original recovery phrase/);
});
test('create and restore never try to decrypt an existing saved wallet',async()=>{
 for(const [button,status] of [['wpUnlock','wpSetupStatus'],['wpRestoreBtn','wpRecoverStatus']]){
  const {get,ctx}=setup({stored:'{"version":1}'});ctx.state=null;let unlocked=false;
  get('unlock').onclick=async()=>{unlocked=true;};
  get('wpPassword').value=get('wpPasswordRecover').value='a new passphrase';get('wpRestorePhrase').value='phrase words';
  await get(button).fire('click');
  assert.equal(unlocked,false);assert.match(get(status).textContent,/already saved in this browser/);assert.equal(get('wpGoUnlock').hidden,false);
 }
});
test('last bearer token is not re-rendered on open; shown only on request and cleared when hidden',async()=>{
 const {get,ctx,api,hide}=setup({stored:'vault'});
 ctx.state.lastSent={token:'cashuBsecret',amount:10};
 api.renderPop();
 assert.equal(get('wpEcashToken').value,'');assert.equal(get('wpEcashResult').hidden,true);assert.equal(get('wpEcashShowLast').hidden,false);
 await get('wpEcashShowLast').fire('click');
 assert.equal(get('wpEcashToken').value,'cashuBsecret');assert.equal(get('wpEcashResult').hidden,false);
 hide();assert.equal(get('wpEcashToken').value,'');
 api.renderPop();assert.equal(get('wpEcashToken').value,'');
});
