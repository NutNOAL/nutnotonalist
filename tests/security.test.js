import test from 'node:test';
import assert from 'node:assert/strict';
import {CashWallet,validateQuote} from '../src/wallet.js';
import {derive,seal,open} from '../src/vault.js';

test('failed post-payment storage blocks spending until saved; recovery does not duplicate change',async()=>{
 const state={proofs:[],pending:{kind:'melt'}};let fail=true,calls=0;
 const w=new CashWallet(state,async()=>{calls++;if(fail)throw Error('quota');});
 await assert.rejects(w.settle({state:'PAID'},[{amount:19}]),/storage failed/);
 assert.equal(w.persistenceBlocked,true);
 await assert.rejects(w.quote('lnbc80test'),/not saved/);
 await assert.rejects(w.fund(10),/not saved/);
 await assert.rejects(w.pay({quote:'q',amount:1,fee_reserve:0}),/not saved/);
 fail=false;await w.recover();assert.equal(w.persistenceBlocked,false);assert.equal(state.proofs.length,1);assert.equal(calls,2);
});
test('reservation storage failure prevents outgoing payment request',async()=>{
 const state={proofs:[{amount:100}],pending:null};let sends=0;
 const w=new CashWallet(state,async()=>{throw Error('disk full');});
 w.sdk={checkProofsStates:async proofs=>proofs.map(()=>({state:'UNSPENT'})),selectProofsToSend:proofs=>({send:proofs,keep:[]}),ops:{meltBolt11:quote=>({asRandom:()=>({prepare:async()=>({quote,outputData:[]})})})},completeMelt:async()=>{sends++;}};
 await assert.rejects(w.pay({quote:'q',amount:80,fee_reserve:1}),/storage failed/);assert.equal(sends,0);assert.equal(w.persistenceBlocked,true);assert.equal(state.pending.kind,'melt');
});
test('invalid or unsafe quote values fail closed',()=>{
 for(const patch of [{amount:-1},{amount:0},{amount:1.5},{amount:Infinity},{amount:Number.MAX_SAFE_INTEGER,fee_reserve:1},{fee_reserve:-1},{fee_reserve:NaN},{quote:''}])assert.throws(()=>validateQuote({quote:'q',amount:10,fee_reserve:1,...patch}));
});
test('unknown mint funding status never invokes issuance',async()=>{
 const w=new CashWallet({proofs:[],pending:{kind:'mint',quote:{quote:'q'}}},async()=>{});
 w.sdk={checkMintQuoteBolt11:async()=>({state:'SURPRISE'})};await assert.rejects(w.claim(),/Unknown funding status/);
});
test('large encrypted vault roundtrips without argument stack overflow',async()=>{
 const salt=crypto.getRandomValues(new Uint8Array(16)),key=await derive('test-only long passphrase',salt);
 const state={version:1,proofs:[],padding:'x'.repeat(200000)};
 const raw=await seal(state,key,salt);assert.equal((await open(raw,'test-only long passphrase')).state.padding.length,200000);
});
test('malformed backup encryption envelope rejected before decrypting',async()=>{
 await assert.rejects(open(JSON.stringify({version:1,salt:'AA==',iv:'AA==',data:'AA=='}),'unused'),/parameters/);
 await assert.rejects(open('x'.repeat(5000001),'unused'),/size/);
});
