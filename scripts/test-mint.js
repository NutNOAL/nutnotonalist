import {getEncodedToken} from '@cashu/cashu-ts';
import {inspectToken,receiveToken} from '../src/receive.js';
// Opt-in integration test: this endpoint uses fake funds, never real Lightning.
import assert from 'node:assert/strict';
import {newPhraseWallet,phraseSeed} from '../src/mnemonic.js';
import {CashWallet,total} from '../src/wallet.js';
import {derive,seal,open} from '../src/vault.js';
const timeout=setTimeout(()=>{console.error('FAIL: test mint integration timed out');process.exit(1);},120000);
timeout.unref();
const mint='https://testnut.cashu.space';
const password='ephemeral integration test only';
const salt=crypto.getRandomValues(new Uint8Array(16));
const key=await derive(password,salt);
let disk,state={version:1,mint,...newPhraseWallet(),proofs:[],pending:null},wallet;
const save=async()=>{disk=await seal(state,key,salt);};
async function reload(){state=(await open(disk,password)).state;wallet=new CashWallet(state,save);await wallet.connect();}
async function resolve(){for(let i=0;i<45;i++){await wallet.recover();if(!state.pending)return;await new Promise(r=>setTimeout(r,1000));}throw Error('Test mint did not settle within 45 checks');}
wallet=new CashWallet(state,save);await wallet.connect();
await wallet.fund(1000);await reload();
const realMint=wallet.sdk.completeMint.bind(wallet.sdk);
wallet.sdk.completeMint=async p=>{await realMint(p);throw Error('Injected lost funding response');};
await assert.rejects(resolve(),/Injected lost funding response/);await reload();await resolve();assert.equal(total(state.proofs),1000);
console.log('PASS: interrupted issuance restored from saved outputs after encrypted restart');
console.log('PASS: live funding, encrypted restart, claim (1000 fake sats)');
async function payment(lost){
 const invoice=await wallet.sdk.createMintQuoteBolt11(100);
 const quote=await wallet.quote(invoice.request);
 const before=total(state.proofs);
 if(lost){const complete=wallet.sdk.completeMelt.bind(wallet.sdk);wallet.sdk.completeMelt=async p=>{await complete(p);throw Error('Injected lost response');};await assert.rejects(wallet.pay(quote),/Injected lost response/);assert.equal(state.pending.kind,'melt');await reload();await resolve();}
 else {await wallet.pay(quote);if(state.pending)await resolve();}
 assert.equal(state.pending,null);const after=total(state.proofs);assert(after<=before-100);assert(after>=before-100-Number(quote.fee_reserve)-10);
 await reload();assert.equal(total(state.proofs),after);await wallet.recover();assert.equal(total(state.proofs),after);
 console.log(`PASS: ${lost?'lost response + encrypted restart + recovery':'live melt + change'} (${before-after} fake sats debited)`);
}
await payment(false);await payment(true);

// Request never reached the mint; recovery must reissue, not merely unreserve inputs.
const failedInvoice=await wallet.sdk.createMintQuoteBolt11(100);
const failedQuote=await wallet.quote(failedInvoice.request);
const beforeFailed=total(state.proofs);
wallet.sdk.completeMelt=async()=>{throw Error('Injected failure before sending');};
await assert.rejects(wallet.pay(failedQuote),/Injected failure/);await reload();
const realSwap=wallet.sdk.completeSwap.bind(wallet.sdk);
wallet.sdk.completeSwap=async p=>{await realSwap(p);throw Error('Injected lost swap response');};
wallet.sdk.mint.restore=async()=>{throw Error('Injected offline restore');};
await assert.rejects(wallet.recover(),/Injected offline restore/);assert(state.pending.reclaim);await reload();await wallet.recover();assert.equal(state.pending,null);assert(total(state.proofs)<=beforeFailed);assert(total(state.proofs)>beforeFailed-20);
console.log('PASS: unsent melt safely reclaimed, including lost swap response');
const expected=total(state.proofs),source=phraseSeed(state.mnemonic);
state={version:1,mint,...newPhraseWallet(),proofs:[],pending:null,seedRecovery:{seeds:[source],cursors:{}}};
wallet=new CashWallet(state,save);await wallet.connect();await wallet.scanSeed();assert.equal(total(state.proofs),expected);
await wallet.scanSeed();assert.equal(total(state.proofs),expected);
console.log('PASS: phrase-only restore finds unspent funding/change/reclaim proofs and excludes spent proofs');
await payment(false);
const incoming=getEncodedToken({mint,unit:'sat',proofs:state.proofs});
const incomingAmount=total(state.proofs);
state={version:1,mint,...newPhraseWallet(),proofs:[],pending:null};wallet=new CashWallet(state,save);await wallet.connect();
const receiveReview=inspectToken(wallet,incoming);
const actualSwap=wallet.sdk.completeSwap.bind(wallet.sdk);
wallet.sdk.completeSwap=async p=>{await actualSwap(p);throw Error('Lost receive response');};
wallet.sdk.mint.restore=async()=>{throw Error('Offline restore');};
await assert.rejects(receiveToken(wallet,incoming,receiveReview),/unresolved/);
assert.equal(state.pending.kind,'receive');assert.equal(total(state.proofs),0);
await reload();await wallet.recover();assert.equal(total(state.proofs),incomingAmount-receiveReview.fee);
const received=total(state.proofs);await wallet.recover();assert.equal(total(state.proofs),received);
const duplicate=inspectToken(wallet,incoming);await assert.rejects(receiveToken(wallet,incoming,duplicate),/spent or pending/);assert.equal(total(state.proofs),received);
console.log('PASS: receive swap, lost response, encrypted reload, exact recovery and duplicate redemption rejection');
clearTimeout(timeout);
console.log('PASS: testnut integration. Browser UI and real-money payments NOT tested.');
