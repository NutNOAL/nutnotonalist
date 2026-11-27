import test from 'node:test';import assert from 'node:assert/strict';
import {runRecovery} from '../src/recovery-run.js';
import {CashWallet} from '../src/wallet.js';
test('bounded recovery pauses after saved batch and resumes without declaring completeness',async()=>{
 let calls=0;const wallet={state:{seedRecovery:{}},scanSeed:async()=>{calls++;return 'saved';}};
 assert.match(await runRecovery(wallet,{stop:()=>calls===2}),/Paused.*2 batches/);
 assert.match(await runRecovery(wallet,{rounds:3}),/does not prove/);assert.equal(calls,5);
});
test('recovery stops on failure rather than continuing or claiming success',async()=>{
 let calls=0;const wallet={state:{seedRecovery:{}},scanSeed:async()=>{calls++;throw Error('offline');}};
 await assert.rejects(runRecovery(wallet),/offline/);assert.equal(calls,1);
});
test('pending, malformed and offline states prevent payment before reservation',async()=>{
 for(const response of [[{state:'PENDING'}],[],null]){
  const state={proofs:[{secret:'fake',amount:100}],pending:null};
  const wallet=new CashWallet(state,async()=>{throw Error('must not save');});
  wallet.sdk={checkProofsStates:async()=>{if(response===null)throw Error('offline');return response;},selectProofsToSend:proofs=>({send:proofs,keep:[]}),completeMelt:async()=>{throw Error('must not pay');}};
  await assert.rejects(wallet.pay({quote:'q',amount:10,fee_reserve:1}),/wallet contains|Incomplete|offline/);
  assert.equal(state.pending,null);assert.equal(state.proofs.length,1);
 }
});
test('a spent input is removed from the wallet and the payment is not made',async()=>{
 const state={proofs:[{secret:'spent',amount:100},{secret:'good',amount:5}],pending:null};let saves=0,paid=false;
 const wallet=new CashWallet(state,async()=>{saves++;});
 wallet.sdk={checkProofsStates:async ps=>ps.map(()=>({state:'SPENT'})),selectProofsToSend:proofs=>({send:[proofs[0]],keep:proofs.slice(1)}),completeMelt:async()=>{paid=true;}};
 await assert.rejects(wallet.pay({quote:'q',amount:10,fee_reserve:1}),/Removed 1 already-spent token \(100 sats\).*Nothing was paid/);
 assert.equal(state.pending,null);assert.deepEqual(state.proofs.map(p=>p.secret),['good']);assert.equal(saves,1);assert.equal(paid,false);
});
