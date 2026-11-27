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
test('spent, pending, malformed and offline states prevent payment before reservation',async()=>{
 for(const response of [[{state:'SPENT'}],[{state:'PENDING'}],[],null]){
  const state={proofs:[{secret:'fake',amount:100}],pending:null};
  const wallet=new CashWallet(state,async()=>{throw Error('must not save');});
  wallet.sdk={checkProofsStates:async()=>{if(response===null)throw Error('offline');return response;},selectProofsToSend:()=>{throw Error('must not select');}};
  await assert.rejects(wallet.pay({quote:'q',amount:10,fee_reserve:1}),/wallet contains|Incomplete|offline/);
  assert.equal(state.pending,null);assert.equal(state.proofs.length,1);
 }
});
