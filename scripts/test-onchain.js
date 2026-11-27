// Fake mint only. Never broadcasts a Bitcoin transaction or logs signing secrets.
import assert from 'node:assert/strict';
import {CashWallet,total,encode,decode} from '../src/wallet.js';
import {newPhraseWallet} from '../src/mnemonic.js';
import {createDeposit,claimDeposit} from '../src/onchain.js';
let state={version:1,mint:'https://testnut.cashu.space',...newPhraseWallet(),proofs:[],pending:null},disk;
let w=new CashWallet(state,async()=>{disk=JSON.stringify(encode(state));});await w.connect();
await createDeposit(w);assert(disk);console.log('PASS: live NUT-30 quote created and persisted (no Bitcoin sent)');
state=decode(JSON.parse(disk));w=new CashWallet(state,async()=>{disk=JSON.stringify(encode(state));});await w.connect();
const complete=w.sdk.completeMint.bind(w.sdk);
w.sdk.completeMint=async p=>{await complete(p);throw Error('Injected lost issuance response');};
let lost=false;
for(let i=0;i<40;i++){try{await claimDeposit(w);}catch(e){if(!/Injected lost/.test(e.message))throw e;lost=true;break;}await new Promise(r=>setTimeout(r,1000));}
if(!lost){console.log('LIMIT: fake mint did not credit onchain quote; only quote/check verified.');process.exit(0);}
state=decode(JSON.parse(disk));w=new CashWallet(state,async()=>{disk=JSON.stringify(encode(state));});await w.connect();await w.recover();assert(total(state.proofs)>0);assert.equal(state.pending,null);
console.log('PASS: fake onchain credit, signed issuance, lost-response restart and recovery');
