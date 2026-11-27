import test from 'node:test';import assert from 'node:assert/strict';
import {CashWallet,encode,decode,httpsURL,num,total,validateBitcoinAddress,validateOnchainQuote} from '../src/wallet.js';import {derive,seal,open} from '../src/vault.js';import {Amount} from '@cashu/cashu-ts';
test('encrypted vault roundtrip and wrong-password rejection',async()=>{const salt=crypto.getRandomValues(new Uint8Array(16));const key=await derive('long test passphrase',salt);const state={version:1,proofs:[{secret:'test-only',amount:Amount.from(64)}],mint:'https://mint.example'};const raw=await seal(state,key,salt);assert(!raw.includes('test-only'));assert.equal(num((await open(raw,'long test passphrase')).state.proofs[0].amount),64);await assert.rejects(open(raw,'wrong'));});
test('recovery serialization preserves SDK amounts and bytes',()=>{const data=decode(encode({amount:Amount.from(128),n:2n,b:new Uint8Array([1,2])}));assert.equal(data.amount.add(2).toString(),'130');assert.equal(data.n,2n);assert.deepEqual([...data.b],[1,2]);});
test('reject unsafe URLs',()=>{for(const u of ['http://example.com','javascript:alert(1)','https://name:pass@example.com'])assert.throws(()=>httpsURL(u));});
test('funding quote persisted before returning invoice',async()=>{const state={proofs:[],pending:null};let saved=false;const w=new CashWallet(state,async()=>{saved=true});w.sdk={createMintQuoteBolt11:async()=>({quote:'q',request:'lnbc-test',state:'UNPAID'})};assert.equal(await w.fund(20),'lnbc-test');assert(saved);assert.equal(state.pending.kind,'mint');await assert.rejects(w.fund(20));});
test('unpaid funding never credits balance',async()=>{const state={proofs:[],pending:{kind:'mint',quote:{quote:'q'}}};const w=new CashWallet(state,async()=>{});w.sdk={checkMintQuoteBolt11:async()=>({state:'UNPAID'})};await w.claim();assert.equal(state.proofs.length,0);assert(state.pending);});
test('pending payment not reported paid or released',async()=>{const state={proofs:[],pending:{kind:'melt'}};let saved=false;const w=new CashWallet(state,async()=>saved=true);assert.match(await w.settle({state:'PENDING'},[]),/unresolved/);assert(state.pending);assert(!saved);});
test('confirmed payment persists change and clears pending',async()=>{const state={proofs:[],pending:{kind:'melt'}};let saved=false;const w=new CashWallet(state,async()=>saved=true);await w.settle({state:'PAID'},[{amount:3}]);assert.equal(state.proofs[0].amount,3);assert.equal(state.pending,null);assert(saved);});
test('simulated mint: fund, claim, lost payment response, reload and recover without resending',async()=>{
 let disk,paid=false,sends=0;
 const state={proofs:[],pending:null};
 const save=async()=>{disk=JSON.stringify(encode(state));};
 const sdk={
  createMintQuoteBolt11:async()=>({quote:'fund-test',request:'lnbc100test',state:'UNPAID'}),
  checkMintQuoteBolt11:async()=>({state:paid?'PAID':'UNPAID'}),
  ops:{mintBolt11:()=>({asRandom:()=>({prepare:async()=>({outputData:[]})})}),meltBolt11:(quote)=>({asRandom:()=>({prepare:async()=>({quote,outputData:[]})})})},
  completeMint:async()=>[{amount:100,secret:'synthetic-test-proof'}],
  createMeltQuoteBolt11:async()=>({quote:'pay-test',amount:80,fee_reserve:2}),
  checkProofsStates:async proofs=>proofs.map(()=>({state:'UNSPENT'})),selectProofsToSend:proofs=>({send:proofs,keep:[]}),
  completeMelt:async()=>{sends++;assert.equal(JSON.parse(disk).pending.kind,'melt');assert.equal(JSON.parse(disk).proofs.length,0);throw Error('Simulated lost response');},
  checkMeltQuoteBolt11:async()=>({state:'PAID',change:[]}),
  createMeltChangeProofs:()=>[{amount:19,secret:'synthetic-change'}]
 };
 const w=new CashWallet(state,save);w.sdk=sdk;
 await w.fund(100);await w.recover();assert.equal(state.proofs.length,0);
 paid=true;await w.recover();assert.equal(state.proofs[0].amount,100);
 const q=await w.quote('lnbc80test');await assert.rejects(w.pay(q),/lost response/);
 const restored=decode(JSON.parse(disk));const after=new CashWallet(restored,async()=>{});after.sdk=sdk;
 await assert.rejects(after.pay(q),/pending/i);
 assert.match(await after.recover(),/confirmed/);assert.equal(restored.pending,null);assert.equal(restored.proofs[0].amount,19);
 await after.recover();assert.equal(restored.proofs.length,1);assert.equal(sends,1);
});

test('mint-confirmed card-purpose payment survives reload without claiming donation completion',async()=>{
 const state={proofs:[],pending:{kind:'melt',purpose:'card'}};
 let disk;const w=new CashWallet(state,async()=>{disk=JSON.stringify(state);});
 await w.settle({state:'PAID'},[]);
 const saved=JSON.parse(disk);assert.equal(saved.lastPayment.purpose,'card');assert.equal(saved.lastPayment.status,'paid');
 assert.equal(saved.donationConfirmed,undefined);
});
test('on-chain send requires a NUT-30 on-chain melt capability and a valid address',async()=>{
 const w=new CashWallet({proofs:[],pending:null},async()=>{});
 w.sdk={getMintInfo:()=>({nuts:{'5':{methods:[{method:'bolt11',unit:'sat'}]}}})};
 await assert.rejects(w.quoteOnchain('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',1),/does not advertise/);
 assert.throws(()=>validateBitcoinAddress('https://example.com'));
 assert.throws(()=>validateOnchainQuote({quote:'q',request:'bc1qbad',amount:1,fee_options:[]},'bc1qbad',1));
});
test('on-chain melt reserves before submitting and recovers without resending',async()=>{
 const address='bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
 const quote={quote:'chain-test',request:address,amount:80,fee_options:[{fee_index:0,fee_reserve:2,estimated_blocks:3}]};
 const state={proofs:[{amount:100,secret:'test-proof'}],pending:null};let disk,sends=0;
 const save=async()=>{disk=JSON.stringify(encode(state));};
 const sdk={
  getMintInfo:()=>({nuts:{'5':{methods:[{method:'onchain',unit:'sat'}]}}}),
  createMeltQuoteOnchain:async()=>quote,
  checkProofsStates:async proofs=>proofs.map(()=>({state:'UNSPENT'})),selectProofsToSend:proofs=>({send:proofs,keep:[]}),
  prepareMelt:async(method,q,proofs)=>{assert.equal(method,'onchain');assert.equal(q,quote);assert.equal(proofs.length,1);return {quote:q,outputData:[]};},
  completeMelt:async(_preview,_key,options)=>{sends++;assert.equal(JSON.parse(disk).pending.kind,'melt-onchain');assert.equal(options.extraPayload.fee_index,0);throw Error('Simulated lost response');},
  checkMeltQuoteOnchain:async()=>({state:'PAID',change:[]}),createMeltChangeProofs:()=>[{amount:18,secret:'change-proof'}]
 };
 const w=new CashWallet(state,save);w.sdk=sdk;const q=await w.quoteOnchain(address,80);await assert.rejects(w.payOnchain(q,0),/lost response/);
 const restored=decode(JSON.parse(disk));const after=new CashWallet(restored,async()=>{});after.sdk=sdk;
 await assert.match(await after.recover(),/Bitcoin payment confirmed/);assert.equal(restored.pending,null);assert.equal(restored.proofs[0].amount,18);assert.equal(sends,1);
});
test('wallet rejects concurrent funding and recovery before network completion',async()=>{
 let release,calls=0;
 const state={proofs:[],pending:null};const w=new CashWallet(state,async()=>{});
 w.sdk={createMintQuoteBolt11:()=>{calls++;return new Promise(r=>release=r);}};
 const first=w.fund(10);
 await assert.rejects(w.fund(20),/operation in progress/);
 await assert.rejects(w.recover(),/operation in progress/);
 release({quote:'first',request:'lnbc10test'});await first;
 assert.equal(calls,1);assert.equal(state.pending.quote.quote,'first');assert.equal(w.operationBusy,false);
});
test('operation lease releases after failure',async()=>{
 const w=new CashWallet({proofs:[],pending:null},async()=>{});
 w.sdk={createMintQuoteBolt11:async()=>{throw Error('offline');}};
 await assert.rejects(w.fund(10),/offline/);assert.equal(w.operationBusy,false);
 await assert.rejects(w.fund(10),/offline/);
});
