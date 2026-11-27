import test from 'node:test';import assert from 'node:assert/strict';
import {createDeposit,claimDeposit,validateDeposit} from '../src/onchain.js';
import {CashWallet} from '../src/wallet.js';
const q={quote:'test',pubkey:'public',request:'bc1'+'q'.repeat(39),method:'onchain',unit:'sat',expiry:null,amount_paid:0,amount_issued:0};
test('unsupported mint refuses onchain creation',async()=>{
 const w=new CashWallet({proofs:[]},async()=>{});w.sdk={mint:{getInfo:async()=>({nuts:{}})}};
 await assert.rejects(createDeposit(w),/does not advertise/);
});
test('unconfirmed onchain quote does not credit tokens',async()=>{
 const w=new CashWallet({proofs:[],onchain:{quote:q,pubkey:q.pubkey,settings:{}}},async()=>{throw Error('unexpected save');});
 w.sdk={checkMintQuoteOnchain:async()=>q};assert.match(await claimDeposit(w),/No new confirmed/);assert.equal(w.state.proofs.length,0);
});
test('invalid deposit identity and accounting fail closed',()=>{
 for(const patch of [{pubkey:'wrong'},{method:'bolt11'},{unit:'usd'},{amount_paid:-1},{amount_issued:1},{expiry:0},{request:'javascript:bad'}])
 assert.throws(()=>validateDeposit({...q,...patch},q.pubkey));
});
test('changed quote identity cannot mint',async()=>{
 const w=new CashWallet({proofs:[],onchain:{quote:q,pubkey:q.pubkey,settings:{}}},async()=>{});
 w.sdk={checkMintQuoteOnchain:async()=>({...q,quote:'different'})};await assert.rejects(claimDeposit(w),/identity changed/);
});
test('onchain issuance cannot execute before saved reservation',async()=>{
 const state={proofs:[],onchain:{quote:q,pubkey:q.pubkey,privkey:'test',settings:{}}};
 const w=new CashWallet(state,async()=>{throw Error('disk full');});
 let sends=0;w.sdk={checkMintQuoteOnchain:async()=>({...q,amount_paid:100}),ops:{mintOnchain:()=>({privkey:()=>({asRandom:()=>({prepare:async()=>({outputData:[]})})})})},completeMint:async()=>{sends++;}};
 await assert.rejects(claimDeposit(w),/storage failed/);assert.equal(sends,0);assert.equal(state.pending.kind,'onchain');
});
