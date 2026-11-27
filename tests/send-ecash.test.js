import test from 'node:test';import assert from 'node:assert/strict';
import {OutputData,getDecodedToken} from '@cashu/cashu-ts';
import {reviewEcashSend,sendEcash} from '../src/send-ecash.js';
import {CashWallet} from '../src/wallet.js';
const id='009a1f293253e41e',C='02'+'11'.repeat(32);
const proof=(secret,amount)=>({id,amount,secret,C});
// Wallet holds 16 + 4 sats. Sending 10 picks the 16-sat proof: token 11 (10 + 1 claim fee), swap fee 1, change 4.
function setup(){
 const w=new CashWallet({mint:'https://mint.example',proofs:[proof('a',16),proof('b',4)],pending:null},async()=>{});
 const calls={swap:0,prepare:[]};
 w.sdk={
  keyChain:{getAllKeysetIds:()=>[id]},
  checkProofsStates:async ps=>ps.map(()=>({state:'UNSPENT'})),
  prepareSwapToSend:async(amount,proofs,config,outputs)=>{calls.prepare.push({amount,config,outputs});
   return {amount,fees:1,keysetId:id,inputs:[proofs[0]],sendOutputs:[OutputData.createSingleRandomData(8,id),OutputData.createSingleRandomData(2,id),OutputData.createSingleRandomData(1,id)],keepOutputs:[OutputData.createSingleRandomData(4,id)],unselectedProofs:proofs.slice(1)};},
  completeSwap:async()=>{calls.swap++;return {send:[proof('s8',8),proof('s2',2),proof('s1',1)],keep:[proof('k4',4)]};},
 };
 return {w,calls};
}
test('review shows exact cost without reserving funds or seed counters',async()=>{
 const {w,calls}=setup();const r=await reviewEcashSend(w,10);
 assert.deepEqual(r,{amount:10,tokenValue:11,receiverFee:1,swapFee:1,cost:12});
 assert.equal(w.state.proofs.length,2);assert.equal(w.state.pending,null);
 assert.deepEqual(calls.prepare[0].outputs,{send:{type:'random'},keep:{type:'random'}});assert.equal(calls.prepare[0].config.includeFees,true);
});
test('review rejects bad amounts, insufficient funds and pending operations',async()=>{
 const {w}=setup();
 for(const amount of [0,-1,1.5,NaN,100001])await assert.rejects(reviewEcashSend(w,amount),/1–100,000/);
 await assert.rejects(reviewEcashSend(w,50),/Not enough funds/);
 w.state.pending={kind:'mint'};await assert.rejects(reviewEcashSend(w,10),/pending/);
});
test('send creates a same-mint token for the reviewed value and keeps the change',async()=>{
 const {w}=setup();const r=await reviewEcashSend(w,10);
 const msg=await sendEcash(w,10,r);
 assert.match(msg,/10 sats/);assert.equal(w.state.pending,null);
 const token=getDecodedToken(w.state.lastSent.token,[id]);
 assert.equal(token.mint,'https://mint.example');assert.equal(token.proofs.reduce((n,p)=>n+Number(p.amount),0),11);
 assert.deepEqual(w.state.proofs.map(p=>p.secret).sort(),['b','k4']);
});
test('seeded wallets use deterministic outputs for the real send',async()=>{
 const {w,calls}=setup();w.state.seed='ab'.repeat(32);const r=await reviewEcashSend(w,10);await sendEcash(w,10,r);
 assert.deepEqual(calls.prepare[1].outputs,{send:{type:'deterministic',counter:0},keep:{type:'deterministic',counter:0}});
});
test('changed fee aborts before anything is reserved',async()=>{
 const {w,calls}=setup();await assert.rejects(sendEcash(w,10,{cost:11,tokenValue:10}),/Fee changed/);
 assert.equal(calls.swap,0);assert.equal(w.state.pending,null);assert.equal(w.state.proofs.length,2);
});
test('storage failure stops the swap from being submitted',async()=>{
 const {w,calls}=setup();const r=await reviewEcashSend(w,10);w.save=async()=>{throw Error('disk');};
 await assert.rejects(sendEcash(w,10,r),/storage/i);assert.equal(calls.swap,0);
});
test('interrupted send the mint never processed returns the funds',async()=>{
 const {w}=setup();const r=await reviewEcashSend(w,10);w.sdk.completeSwap=async()=>{throw Error('network');};
 const msg=await sendEcash(w,10,r);
 assert.match(msg,/cancelled/);assert.equal(w.state.pending,null);assert.equal(w.state.lastSent,undefined);
 assert.equal(w.state.proofs.reduce((n,p)=>n+Number(p.amount),0),20);
});
test('interrupted send the mint did process stays reserved, then Check pending rebuilds the token',async()=>{
 const {w}=setup();const r=await reviewEcashSend(w,10);
 w._checkBalance=async()=>'ok';
 w.sdk.completeSwap=async()=>{throw Error('response lost');};w.sdk.checkProofsStates=async ps=>ps.map(()=>({state:'SPENT'}));
 w.sdk.mint={restore:async()=>{throw Error('mint offline');}};
 await assert.rejects(sendEcash(w,10,r),/unresolved/);
 assert.equal(w.state.pending.kind,'send');assert.deepEqual(w.state.proofs.map(p=>p.secret),['b']);assert.equal(w.state.lastSent,undefined);
 w.sdk.completeSwap=async()=>({send:[proof('s8',8),proof('s2',2),proof('s1',1)],keep:[proof('k4',4)]});
 assert.match(await w.recover(),/token created/);assert.equal(w.state.pending,null);
 assert.equal(getDecodedToken(w.state.lastSent.token,[id]).proofs.length,3);
});
test('send still pending at the mint keeps funds reserved',async()=>{
 const {w}=setup();const r=await reviewEcashSend(w,10);
 w._checkBalance=async()=>'ok';w.sdk.completeSwap=async()=>{throw Error('timeout');};w.sdk.checkProofsStates=async ps=>ps.map(()=>({state:'PENDING'}));
 await assert.rejects(sendEcash(w,10,r),/still pending/);assert.equal(w.state.pending.kind,'send');assert.deepEqual(w.state.proofs.map(p=>p.secret),['b']);
});
test('a wrong-value swap result cannot clear the pending send',async()=>{
 const {w}=setup();const r=await reviewEcashSend(w,10);w.sdk.completeSwap=async()=>({send:[proof('s8',8)],keep:[proof('k4',4)]});
 await assert.rejects(sendEcash(w,10,r),/invalid send result/);assert.equal(w.state.pending.kind,'send');assert.equal(w.state.lastSent,undefined);
});
test('wallet Check pending routes a pending send to its recovery',async()=>{
 const {w}=setup();const r=await reviewEcashSend(w,10);w.sdk.completeSwap=async()=>({send:[proof('s8',8)],keep:[]});
 await assert.rejects(sendEcash(w,10,r));
 w.sdk.completeSwap=async()=>({send:[proof('s8',8),proof('s2',2),proof('s1',1)],keep:[proof('k4',4)]});
 assert.match(await w.recover(),/token created/);assert.equal(w.state.pending,null);
});
