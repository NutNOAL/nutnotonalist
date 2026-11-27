import test from 'node:test';import assert from 'node:assert/strict';
import {getEncodedToken} from '@cashu/cashu-ts';
import {inspectToken,receiveToken} from '../src/receive.js';
import {CashWallet} from '../src/wallet.js';
const proof={id:'009a1f293253e41e',amount:8,secret:'synthetic',C:'02'+'11'.repeat(32)};
const token=(changes={})=>getEncodedToken({mint:'https://mint.example',proofs:[proof],unit:'sat',...changes});
function wallet(){const w=new CashWallet({mint:'https://mint.example',proofs:[],pending:null},async()=>{});w.sdk={keyChain:{getAllKeysetIds:()=>[proof.id]},getKeyset:()=>({}),checkProofsStates:async ps=>ps.map(()=>({state:'UNSPENT'})),getFeesForProofs:()=>1};return w;}
test('receive reviews same-mint amount and net without fetching',()=>{const r=inspectToken(wallet(),token());assert.equal(r.net,7);});
test('receive rejects wrong mint, unit, duplicate, locked, oversized and malformed tokens',()=>{for(const raw of [token({mint:'https://evil.example'}),token({unit:'usd'}),token({proofs:[proof,proof]}),token({proofs:[{...proof,secret:'["P2PK",{}]'}]}),'x'.repeat(100001),'cashuBinvalid'])assert.throws(()=>inspectToken(wallet(),raw));const w=wallet();w.state.proofs=[proof];assert.throws(()=>inspectToken(w,token()),/Duplicate/);});
test('pending operation and changed review prevent receive',async()=>{const w=wallet();w.state.pending={kind:'mint'};assert.throws(()=>inspectToken(w,token()),/pending/);w.state.pending=null;await assert.rejects(receiveToken(w,token(),{amount:8,fee:0}),/changed/);});
test('storage failure prevents swap submission',async()=>{const w=wallet();let called=false;w.save=async()=>{throw Error('disk');};w.sdk.prepareSwapToReceive=async()=>({amount:7,fees:1,keysetId:proof.id,inputs:[proof],keepOutputs:[],sendOutputs:[]});w.sdk.completeSwap=async()=>{called=true;};await assert.rejects(receiveToken(w,token(),{amount:8,fee:1}),/storage/);assert(!called);assert.equal(w.state.pending.kind,'receive');});
test('spent or pending inputs rejected before saving any claim',async()=>{for(const status of ['SPENT','PENDING']){const w=wallet();w.sdk.checkProofsStates=async()=>[{state:status}];await assert.rejects(receiveToken(w,token(),{amount:8,fee:1}),/spent or pending/);assert.equal(w.state.pending,null);}});
test('redemption race retains pending and never credits balance',async()=>{const w=wallet();w.sdk.prepareSwapToReceive=async()=>({amount:7,fees:1,keysetId:proof.id,inputs:[proof],keepOutputs:[],sendOutputs:[]});w.sdk.completeSwap=async()=>{throw Error('Spent by competing receiver');};await assert.rejects(receiveToken(w,token(),{amount:8,fee:1}),/unresolved/);assert.equal(w.state.proofs.length,0);assert.equal(w.state.pending.kind,'receive');});
test('failed final save blocks further operations and retry does not duplicate credit',async()=>{const w=wallet();let saves=0;w.save=async()=>{if(++saves===2)throw Error('disk');};w.sdk.prepareSwapToReceive=async()=>({amount:7,fees:1,keysetId:proof.id,inputs:[proof],keepOutputs:[],sendOutputs:[]});w.sdk.completeSwap=async()=>({keep:[{...proof,secret:'fresh',amount:7}],send:[]});await assert.rejects(receiveToken(w,token(),{amount:8,fee:1}),/storage/);assert(w.persistenceBlocked);assert.throws(()=>inspectToken(w,token()),/not saved/);await w.recover();assert.equal(w.state.proofs.length,1);assert(!w.persistenceBlocked);});
test('incomplete, duplicate and wrong-amount swap results cannot clear pending claim',async()=>{
 for(const proofs of [[],[{...proof,secret:'fresh',amount:6}],[{...proof,secret:'fresh',amount:3},{...proof,secret:'fresh',amount:4}]]){
 const w=wallet();w.sdk.prepareSwapToReceive=async()=>({amount:7,fees:1,keysetId:proof.id,inputs:[proof],keepOutputs:[],sendOutputs:[]});w.sdk.completeSwap=async()=>({keep:proofs,send:[]});
 await assert.rejects(receiveToken(w,token(),{amount:8,fee:1}),/invalid claim result/);assert.equal(w.state.proofs.length,0);assert.equal(w.state.pending.kind,'receive');assert.equal(w.state.lastReceive,undefined);
 }
});
