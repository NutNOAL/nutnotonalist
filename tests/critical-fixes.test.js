import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
import {OutputData,getDecodedToken,serializeSwapPreview} from '@cashu/cashu-ts';
import {CashWallet,encode,total} from '../src/wallet.js';
import {sendEcash,recoverSend,sentTokens,checkSentTokens} from '../src/send-ecash.js';
import {recoverReceive} from '../src/receive.js';
import {createDeposit,claimDeposit} from '../src/onchain.js';

const id='009a1f293253e41e',C='02'+'11'.repeat(32);
const proof=(secret,amount)=>({id,amount,secret,C});

// #1: an unpaid funding invoice no longer locks the wallet.
function fundingWallet(state){
 let saves=0;const w=new CashWallet({mint:'https://mint.example',proofs:[],pending:{kind:'mint',amount:10,quote:encode({quote:'mq',request:'lnbc10test'})}},async()=>{saves++;});
 const calls={minted:0};w.sdk={checkMintQuoteBolt11:async()=>({quote:'mq',state}),createMintQuoteBolt11:async amount=>({quote:'new',request:'lnbc'+amount}),
  ops:{mintBolt11:()=>({asRandom:()=>({prepare:async()=>({outputData:[]})})})},completeMint:async()=>{calls.minted++;return [proof('funded',10)];}};
 return {w,calls,saves:()=>saves};
}
test('an unpaid funding invoice can be cancelled, and the wallet works again',async()=>{
 const {w,saves}=fundingWallet('UNPAID');
 assert.equal(await w.claim(),'Awaiting Lightning payment');
 await assert.rejects(w.fund(5),/Resolve the pending operation/);
 assert.match(await w.discardFunding(),/cancelled/);assert.equal(w.state.pending,null);assert.equal(saves(),1);
 assert.equal(await w.fund(5),'lnbc5');assert.equal(w.state.pending.kind,'mint');
});
test('cancelling a funding invoice the mint shows as paid collects it instead',async()=>{
 const {w,calls}=fundingWallet('PAID');
 assert.equal(await w.discardFunding(),'Funding claimed and saved');assert.equal(calls.minted,1);assert.equal(total(w.state.proofs),10);assert.equal(w.state.pending,null);
});
test('cancel refuses without a funding invoice and when the mint cannot be reached',async()=>{
 const {w}=fundingWallet('UNPAID');w.state.pending={kind:'send'};await assert.rejects(w.discardFunding(),/No funding invoice/);
 const offline=fundingWallet('UNPAID');offline.w.sdk.checkMintQuoteBolt11=async()=>{throw Error('offline');};
 await assert.rejects(offline.w.discardFunding(),/offline/);assert.equal(offline.w.state.pending.kind,'mint');
});
test('an invoice already issued elsewhere clears instead of dead-ending',async()=>{
 const {w,calls}=fundingWallet('ISSUED');
 assert.match(await w.claim(),/already collected/);assert.equal(w.state.pending,null);assert.equal(calls.minted,0);assert.equal(w.state.proofs.length,0);
});
function loadPopover(ctx,confirmAnswer){
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,{id,value:'',hidden:true,textContent:'',checked:false,disabled:false,dataset:{},style:{},children:[],listeners:{},classList:{add(){},remove(){},toggle(){}},focus(){},
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);},async fire(type){for(const fn of this.listeners[type]??[])await fn({});},
  querySelector:s=>get(s),querySelectorAll:()=>[],replaceChildren(){this.children=[];this.value='';},append(el){this.children.push(el);if(this.children.length===1)this.value=el.value;}});return nodes.get(id);};
 const document={getElementById:get,querySelectorAll:()=>[],visibilityState:'visible',createElement:()=>({value:'',textContent:''}),addEventListener(){}};
 const asked=[];const sandbox=vm.createContext({document,window:{},localStorage:{getItem:()=>'vault'},setInterval,clearInterval,confirm:text=>{asked.push(text);return confirmAnswer;}});
 vm.runInContext(fs.readFileSync('src/wallet-popover.js','utf8').replace('export function','function'),sandbox);
 const api=sandbox.initWalletPopover(()=>ctx);return {get,api,asked};
}
test('the wallet offers Cancel invoice, and only cancels after the user confirms',async()=>{
 for(const answer of [false,true]){
  const {w}=fundingWallet('UNPAID');const ctx={state:w.state,wallet:w,total};
  const {get,api,asked}=loadPopover(ctx,answer);api.renderPop();
  assert.equal(get('wpFunding').hidden,false);
  await get('wpCancelFunding').fire('click');
  assert.equal(asked.length,1);assert.match(asked[0],/would not reach this wallet/);
  if(answer){assert.equal(w.state.pending,null);assert.match(get('wpStatus').textContent,/cancelled/);assert.equal(get('wpFunding').hidden,true);}
  else assert.equal(w.state.pending.kind,'mint');
 }
});

// #2: a rejected swap releases its claim; moved recovery tokens come back.
test('a rejected move of recovered tokens returns them to the balance',async()=>{
 const w=new CashWallet({mint:'https://mint.example',seed:'ab'.repeat(32),proofs:[proof('keep',2)],pending:null},async()=>{});
 w.state.pending={kind:'receive',migration:true,net:11,preview:serializeSwapPreview({amount:11,fees:1,keysetId:id,inputs:[proof('old1',8),proof('old2',4)],keepOutputs:[OutputData.createSingleRandomData(11,id)],sendOutputs:[]})};
 w.sdk={completeSwap:async()=>{throw Error('keyset inactive');},checkProofsStates:async ps=>ps.map(()=>({state:'UNSPENT'}))};
 assert.match(await recoverReceive(w),/back in your balance/);
 assert.equal(w.state.pending,null);assert.deepEqual(w.state.proofs.map(p=>p.secret).sort(),['keep','old1','old2']);
});
test('a send whose inputs were spent elsewhere clears and returns what is left',async()=>{
 const w=new CashWallet({mint:'https://mint.example',proofs:[],pending:null},async()=>{});
 w.state.pending={kind:'send',amount:4,tokenValue:4,preview:serializeSwapPreview({amount:4,fees:0,keysetId:id,inputs:[proof('gone',8),proof('left',4)],sendOutputs:[OutputData.createSingleRandomData(4,id)],keepOutputs:[OutputData.createSingleRandomData(8,id)]})};
 w.sdk={completeSwap:async()=>{throw Error('already spent');},checkProofsStates:async ps=>ps.map(p=>({state:p.secret==='gone'?'SPENT':'UNSPENT'})),mint:{restore:async()=>({outputs:[],signatures:[]})}};
 assert.match(await recoverSend(w),/already spent elsewhere.*back in your balance/);
 assert.equal(w.state.pending,null);assert.deepEqual(w.state.proofs.map(p=>p.secret),['left']);
 // An unreachable mint during restore still keeps the send pending.
 w.state.pending={kind:'send',amount:4,tokenValue:4,preview:serializeSwapPreview({amount:4,fees:0,keysetId:id,inputs:[proof('gone',8)],sendOutputs:[OutputData.createSingleRandomData(4,id)],keepOutputs:[]})};
 w.sdk.mint.restore=async()=>{throw Error('offline');};
 await assert.rejects(recoverSend(w),/unresolved/);assert.equal(w.state.pending.kind,'send');
});

// #3: spent tokens are removed instead of blocking all spending.
test('Verify removes already-spent tokens and keeps the rest',async()=>{
 const w=new CashWallet({mint:'https://mint.example',proofs:[proof('dead',16),proof('live',4)],pending:null},async()=>{});
 w.sdk={checkProofsStates:async ps=>ps.map(p=>({state:p.secret==='dead'?'SPENT':'UNSPENT'}))};
 assert.match(await w.checkBalance(),/Removed 1 already-spent token \(16 sats\).*current tokens are unspent/);
 assert.deepEqual(w.state.proofs.map(p=>p.secret),['live']);
 assert.match(await w.checkBalance(),/^Mint checked/);
});
test('after a spent token is removed the next payment goes through',async()=>{
 const w=new CashWallet({mint:'https://mint.example',proofs:[proof('dead',16),proof('live',16)],pending:null},async()=>{});let paid=0;
 w.sdk={checkProofsStates:async ps=>ps.map(p=>({state:p.secret==='dead'?'SPENT':'UNSPENT'})),selectProofsToSend:proofs=>({send:[proofs[0]],keep:proofs.slice(1)}),
  ops:{meltBolt11:quote=>({asRandom:()=>({prepare:async()=>({quote,outputData:[]})})})},completeMelt:async preview=>{paid++;return {quote:{...preview.quote,state:'PAID'},change:[]};}};
 const quote={quote:'q',amount:10,fee_reserve:1};
 await assert.rejects(w.pay(quote),/Nothing was paid/);assert.equal(paid,0);
 assert.equal(await w.pay(quote),'Lightning payment confirmed by mint');assert.equal(paid,1);
});
test('pending tokens still stop Verify and spending',async()=>{
 const w=new CashWallet({mint:'https://mint.example',proofs:[proof('busy',4)],pending:null},async()=>{});
 w.sdk={checkProofsStates:async ps=>ps.map(()=>({state:'PENDING'}))};
 await assert.rejects(w.checkBalance(),/reports as pending/);assert.equal(w.state.proofs.length,1);
});

// #4: a second token no longer overwrites the first.
function sendWallet(){
 const w=new CashWallet({mint:'https://mint.example',proofs:[proof('a',16),proof('b',16)],pending:null},async()=>{});let n=0;
 const spent=new Set();
 w.sdk={keyChain:{getAllKeysetIds:()=>[id]},checkProofsStates:async ps=>ps.map(p=>({state:spent.has(p.secret)?'SPENT':'UNSPENT'})),
  prepareSwapToSend:async(amount,proofs)=>({amount,fees:0,keysetId:id,inputs:[proofs[0]],sendOutputs:[OutputData.createSingleRandomData(8,id)],keepOutputs:[OutputData.createSingleRandomData(8,id)]}),
  completeSwap:async()=>{n++;return {send:[proof('send'+n,8)],keep:[proof('keep'+n,8)]};}};
 return {w,spent};
}
test('every created token is kept until the mint shows it claimed',async()=>{
 const {w,spent}=sendWallet();
 await sendEcash(w,8,{cost:8,tokenValue:8});await sendEcash(w,8,{cost:8,tokenValue:8});
 const list=sentTokens(w.state);assert.equal(list.length,2);
 assert.deepEqual(list.map(t=>getDecodedToken(t.token,[id]).proofs[0].secret),['send2','send1']);
 assert.equal(w.state.lastSent.token,list[0].token);
 spent.add('send2');
 assert.match(await checkSentTokens(w),/1 claimed token removed\. 1 unclaimed token remains/);
 assert.deepEqual(sentTokens(w.state).map(t=>getDecodedToken(t.token,[id]).proofs[0].secret),['send1']);assert.equal(w.state.lastSent.token,sentTokens(w.state)[0].token);
 spent.add('send1');await checkSentTokens(w);assert.deepEqual(sentTokens(w.state),[]);assert.equal(w.state.lastSent,undefined);
});
test('a wallet saved with only lastSent keeps that token when the next one is created',async()=>{
 const {w}=sendWallet();await sendEcash(w,8,{cost:8,tokenValue:8});const first=w.state.lastSent;
 delete w.state.sentTokens;assert.deepEqual(sentTokens(w.state),[first]);
 await sendEcash(w,8,{cost:8,tokenValue:8});assert.equal(sentTokens(w.state).length,2);assert.equal(sentTokens(w.state)[1].token,first.token);
});
test('the wallet lists all created tokens and switches between them',async()=>{
 const {w}=sendWallet();await sendEcash(w,8,{cost:8,tokenValue:8});await sendEcash(w,8,{cost:8,tokenValue:8});
 const {get,api}=loadPopover({state:w.state,wallet:w,total},true);api.renderPop();
 assert.equal(get('wpEcashResult').hidden,true);assert.equal(get('wpEcashShowLast').textContent,'Show created tokens (2)');assert.equal(get('wpEcashCheckClaimed').hidden,false);
 await get('wpEcashShowLast').fire('click');
 assert.equal(get('wpEcashToken').value,w.state.sentTokens[0].token);assert.equal(get('wpEcashSentList').hidden,false);assert.equal(get('wpEcashSentList').children.length,2);
 get('wpEcashSentList').value='1';await get('wpEcashSentList').fire('change');
 assert.equal(get('wpEcashToken').value,w.state.sentTokens[1].token);
});

// #5: the on-chain deposit address can be replaced; old addresses stay claimable.
const address=n=>'bc1q'+String(n).repeat(38).slice(0,38);
function depositWallet(){
 const quotes=new Map();let n=0,minted=0,last;
 const w=new CashWallet({mint:'https://mint.example',proofs:[],pending:null},async()=>{});
 w.sdk={mint:{getInfo:async()=>({nuts:{'4':{methods:[{method:'onchain',unit:'sat'}]}}})},
  createMintQuoteOnchain:async pubkey=>{n++;const q={quote:'dq'+n,pubkey,request:address(n),method:'onchain',unit:'sat',expiry:null,amount_paid:0,amount_issued:0};quotes.set(q.quote,q);return {...q};},
  checkMintQuoteOnchain:async quote=>{const q=quotes.get(quote);if(!q)throw Error('unknown quote');return {...q};},
  ops:{mintOnchain:(amount,q)=>{last={quote:q.quote,amount};return {privkey:()=>({asRandom:()=>({prepare:async()=>({outputData:[]})})})};}},
  completeMint:async()=>{minted++;quotes.get(last.quote).amount_issued+=last.amount;return [proof('deposit'+minted,50)];}};
 return {w,quotes,minted:()=>minted};
}
test('an unused, unexpired deposit address is reused; a used, expired or explicitly refreshed one is replaced',async()=>{
 const {w,quotes}=depositWallet();
 const first=await createDeposit(w);assert.equal((await createDeposit(w)).pubkey,first.pubkey);
 const fresh=await createDeposit(w,{fresh:true});assert.notEqual(fresh.quote.request,first.quote.request);assert.equal(w.state.onchainArchive.length,1);
 w.state.onchain.quote={...w.state.onchain.quote,expiry:Math.floor(Date.now()/1000)-60};
 const afterExpiry=await createDeposit(w);assert.notEqual(afterExpiry.quote.request,fresh.quote.request);assert.equal(w.state.onchainArchive.length,2);
 quotes.get(afterExpiry.quote.quote).amount_paid=50;await claimDeposit(w);
 const afterUse=await createDeposit(w);assert.notEqual(afterUse.quote.request,afterExpiry.quote.request);assert.equal(w.state.onchainArchive.length,3);
});
test('a late deposit to a replaced address is still claimed',async()=>{
 const {w,quotes,minted}=depositWallet();
 const old=await createDeposit(w);const current=await createDeposit(w,{fresh:true});assert.notEqual(current.quote.request,old.quote.request);
 assert.match(await claimDeposit(w),/No new confirmed/);
 quotes.get(old.quote.quote).amount_paid=50;
 assert.match(await claimDeposit(w),/claimed as Cashu/);assert.equal(minted(),1);assert.equal(total(w.state.proofs),50);
 assert.match(await claimDeposit(w),/No new confirmed/);assert.equal(minted(),1);
});
test('an interrupted claim on an old address resumes on that address',async()=>{
 const {w,quotes,minted}=depositWallet();
 const old=await createDeposit(w);await createDeposit(w,{fresh:true});quotes.get(old.quote.quote).amount_paid=50;
 const complete=w.sdk.completeMint;w.sdk.completeMint=async()=>{throw Error('offline');};
 await assert.rejects(claimDeposit(w),/offline/);assert.equal(w.state.pending.kind,'onchain');assert.equal(w.state.pending.quoteId,old.quote.quote);
 w.sdk.completeMint=complete;assert.match(await w.recover(),/claimed as Cashu/);assert.equal(minted(),1);assert.equal(w.state.pending,null);
});
test('an old address the mint no longer knows does not block the others',async()=>{
 const {w,quotes}=depositWallet();
 const old=await createDeposit(w);await createDeposit(w,{fresh:true});quotes.delete(old.quote.quote);
 assert.match(await claimDeposit(w),/No new confirmed.*1 older address could not be checked/);
 quotes.get(w.state.onchain.quote.quote).amount_paid=50;assert.match(await claimDeposit(w),/claimed as Cashu/);
});
