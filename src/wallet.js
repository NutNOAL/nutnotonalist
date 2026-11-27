import {recoverReceive} from './receive.js';
import {recoverSend} from './send-ecash.js';
import {claimDepositLocked as claimDeposit} from './onchain.js';
import {proofStates,seedBytes,counterSource,reclaim,scanSeed,mergeProofs,restoreOutputs} from './recovery.js';
import { Wallet, Amount, OutputData } from '@cashu/cashu-ts';
export function encode(x) {
 if(x instanceof Amount)return {$amount:x.toString()};
 if(typeof x==='bigint')return {$bigint:x.toString()};
 if(x instanceof Uint8Array)return {$bytes:Array.from(x)};
 if(Array.isArray(x))return x.map(encode);
 if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,encode(v)]));
 return x;
}
export function decode(x){
 if(x?.$amount!==undefined)return Amount.from(x.$amount);
 if(x?.$bigint!==undefined)return BigInt(x.$bigint);
 if(x?.$bytes)return new Uint8Array(x.$bytes);
 if(Array.isArray(x))return x.map(decode);
 if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,decode(v)]));
 return x;
}
export const pack=p=>encode({...p,outputData:p.outputData.map(OutputData.serialize)});
export const unpack=p=>{const x=decode(p);return {...x,outputData:x.outputData.map(OutputData.deserialize)}};
export const total=proofs=>proofs.reduce((n,p)=>n+Number(p.amount),0);
export function httpsURL(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('Use an HTTPS URL without credentials or a fragment.');return u.href.replace(/\/$/,'');}
export class CashWallet {
 constructor(state,save){this.state=state;this.save=save;this.persistenceBlocked=false;}

 async runOperation(fn){if(this.operationBusy)throw Error('Wallet operation in progress. Wait before trying again.');this.operationBusy=true;try{return await fn();}finally{this.operationBusy=false;}}
 async fund(...args){return this.runOperation(()=>this._fund(...args));}
 async claim(...args){return this.runOperation(()=>this._claim(...args));}
 async quote(...args){return this.runOperation(()=>this._quote(...args));}
 async pay(...args){return this.runOperation(()=>this._pay(...args));}
 async quoteOnchain(...args){return this.runOperation(()=>this._quoteOnchain(...args));}
 async payOnchain(...args){return this.runOperation(()=>this._payOnchain(...args));}
 async recover(...args){return this.runOperation(()=>this._recover(...args));}
 async checkBalance(...args){return this.runOperation(()=>this._checkBalance(...args));}
 async scanSeed(...args){return this.runOperation(()=>this._scanSeed(...args));}
 async persist(){try{await this.save();this.persistenceBlocked=false;}catch(error){this.persistenceBlocked=true;throw Error("Wallet storage failed. Keep this tab open; retry Check pending / save before continuing.",{cause:error});}}
 assertWritable(){if(this.persistenceBlocked)throw Error("Wallet storage is not saved. Keep this tab open and use Check pending to retry saving.");}
 async connect(){this.sdk=new Wallet(this.state.mint,this.state.seed?{bip39seed:seedBytes(this.state.seed),counterSource:counterSource(this)}:{});await this.sdk.loadMint();}
 outputs(builder){return this.state.seed?builder.asDeterministic():builder.asRandom();}
 async _scanSeed(){return scanSeed(this);}
 async _checkBalance(){this.assertWritable();const states=await proofStates(this.sdk,this.state.proofs);if(states.some(s=>s.state!=='UNSPENT'))throw Error('This wallet contains spent or pending tokens. Spending stopped. Close other wallet copies and restore from your recovery phrase into an empty profile; do not retry this payment from another copy.');return 'Mint checked: current tokens are unspent. This is not multi-device synchronization.';}
 async _fund(amount){this.assertWritable();if(this.state.pending)throw Error('Resolve the pending operation first.');if(!Number.isSafeInteger(amount)||amount<1||amount>100000)throw Error('Enter 1–100,000 sats.');const quote=await this.sdk.createMintQuoteBolt11(amount);this.state.pending={kind:'mint',quote:encode(quote),amount};await this.persist();return quote.request;}
 async _claim(){this.assertWritable();const p=this.state.pending;if(p?.kind!=='mint')throw Error('No funding invoice pending.');const q=await this.sdk.checkMintQuoteBolt11(decode(p.quote).quote);if(q.state==='UNPAID')return 'Awaiting Lightning payment';if(!['PAID','ISSUED'].includes(q.state))throw Error('Unknown funding status; no funds claimed.');if(!p.preview){if(q.state==='ISSUED')throw Error('Already issued: restore the latest wallet backup.');p.preview=pack(await this.outputs(this.sdk.ops.mintBolt11(p.amount,decode(p.quote))).prepare());await this.persist();}const preview=unpack(p.preview);const proofs=q.state==='ISSUED'?await restoreOutputs(this.sdk,preview.outputData):await this.sdk.completeMint(preview);mergeProofs(this.state,proofs);this.state.pending=null;await this.persist();return 'Funding claimed and saved';}
 async _quote(invoice){this.assertWritable();if(this.state.pending)throw Error('Resolve the pending operation first.');const value=invoice.trim().replace(/^lightning:/i,'');if(!/^ln(bc|tb|bcrt)[0-9]/i.test(value))throw Error('Paste an amount-bearing BOLT11 Lightning invoice.');const q=await this.sdk.createMeltQuoteBolt11(value);validateQuote(q);return q;}
 async _pay(quote,purpose='unspecified'){this.assertWritable();validateQuote(quote);if(this.state.pending)throw Error('Resolve pending operation first.');if(quote.expiry&&quote.expiry*1000<Date.now())throw Error('Quote expired. Request a new quote.');await this._checkBalance();const {send,keep}=this.sdk.selectProofsToSend(this.state.proofs,Number(quote.amount)+Number(quote.fee_reserve),true);const preview=await this.outputs(this.sdk.ops.meltBolt11(quote,send)).prepare();this.state.pending={kind:'melt',purpose:['card','donation','vpn'].includes(purpose)?purpose:'unspecified',preview:pack(preview),reserved:send};this.state.proofs=keep;await this.persist();const result=await this.sdk.completeMelt(preview);return this.settle(result.quote,result.change);}
 onchainSendAvailable(){return supportsOnchainMelt(this.sdk);}
 async _quoteOnchain(address,amount){this.assertWritable();if(this.state.pending)throw Error('Resolve the pending operation first.');const destination=validateBitcoinAddress(address);if(!this.onchainSendAvailable())throw Error('This mint does not advertise on-chain Bitcoin sends. Use Lightning or another trusted mint.');if(!Number.isSafeInteger(amount)||amount<1)throw Error('Enter a whole Bitcoin amount in sats.');const q=await this.sdk.createMeltQuoteOnchain(destination,amount);validateOnchainQuote(q,destination,amount);return q;}
 async _payOnchain(quote,feeIndex){this.assertWritable();const option=validateOnchainQuote(quote);if(!Number.isInteger(feeIndex)||!option.some(x=>x.fee_index===feeIndex))throw Error('Choose one of the mint’s on-chain fee options.');if(this.state.pending)throw Error('Resolve pending operation first.');if(quote.expiry&&quote.expiry*1000<Date.now())throw Error('Quote expired. Request a new quote.');if(typeof this.sdk.prepareMelt!=='function'||typeof this.sdk.completeMelt!=='function')throw Error('This wallet library cannot safely prepare an on-chain payment. Update NutNOAL before sending.');await this._checkBalance();const fee=option.find(x=>x.fee_index===feeIndex);const {send,keep}=this.sdk.selectProofsToSend(this.state.proofs,Number(quote.amount)+Number(fee.fee_reserve),true);const preview=await this.sdk.prepareMelt('onchain',quote,send);this.state.pending={kind:'melt-onchain',purpose:'onchain',preview:pack(preview),reserved:send,feeIndex};this.state.proofs=keep;await this.persist();const result=await this.sdk.completeMelt(preview,undefined,{extraPayload:{fee_index:feeIndex}});return this.settleOnchain(result.quote,result.change);}
 async settle(quote,change){if(quote.state!=='PAID')return 'Payment unresolved. Funds remain reserved; use Check pending.';this.state.lastPayment={purpose:this.state.pending?.purpose??'unspecified',status:'paid',confirmedAt:new Date().toISOString()};this.state.proofs.push(...change);this.state.pending=null;await this.persist();return 'Lightning payment confirmed by mint';}
 async settleOnchain(quote,change){if(quote.state!=='PAID')return 'Bitcoin payment is awaiting mint confirmation. Funds remain reserved; use Check / claim funds.';this.state.lastPayment={purpose:'onchain',status:'paid',confirmedAt:new Date().toISOString()};this.state.proofs.push(...change);this.state.pending=null;await this.persist();return 'Bitcoin payment confirmed by mint';}
 async _recover(){if(this.persistenceBlocked)await this.persist();const p=this.state.pending;if(!p)return 'No pending operation';if(p.kind==='receive')return recoverReceive(this);if(p.kind==='send')return recoverSend(this);if(p.kind==='onchain')return claimDeposit(this);if(p.kind==='mint')return this._claim();const preview=unpack(p.preview);const isOnchain=p.kind==='melt-onchain';const q=await (isOnchain?this.sdk.checkMeltQuoteOnchain(preview.quote.quote):this.sdk.checkMeltQuoteBolt11(preview.quote.quote));if(q.state==='PAID'){const change=this.sdk.createMeltChangeProofs(preview.outputData,q.change??[]);return isOnchain?this.settleOnchain(q,change):this.settle(q,change);}if(q.state==='UNPAID')return reclaim(this,p);return (isOnchain?'Bitcoin':'Payment')+' payment is '+q.state+'. Funds stay reserved to prevent double spending. Keep your backup; do not repeat payment.';}
}

export function validateQuote(q){const amount=Number(q?.amount),fee=Number(q?.fee_reserve);if(!q||typeof q.quote!=='string'||!q.quote||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(fee)||fee<0||!Number.isSafeInteger(amount+fee))throw Error('Invalid payment quote; no payment made.');}
export function validateBitcoinAddress(value){const address=String(value??'').trim();if(!/^(?:(?:bc|tb|bcrt)1[ac-hj-np-z02-9]{11,87}|[123mn2][1-9A-HJ-NP-Za-km-z]{25,61})$/i.test(address))throw Error('Enter a valid Bitcoin address.');return address;}
export function supportsOnchainMelt(sdk){const info=sdk?.getMintInfo?.();if(info?.supportsMintMeltMethod)return info.supportsMintMeltMethod('melt','onchain','sat');const settings=info?.nuts?.['5'];return Boolean(settings&&!settings.disabled&&settings.methods?.some(m=>m.method==='onchain'&&m.unit==='sat'));}
export function validateOnchainQuote(q,address,amount){const value=Number(q?.amount);if(!q||typeof q.quote!=='string'||!q.quote||typeof q.request!=='string'||(address!==undefined&&q.request!==address)||!Number.isSafeInteger(value)||(amount!==undefined&&value!==amount)||!Array.isArray(q.fee_options)||!q.fee_options.length)throw Error('Invalid on-chain payment quote; no payment made.');const seen=new Set();for(const option of q.fee_options){const fee=Number(option?.fee_reserve),blocks=Number(option?.estimated_blocks);if(!Number.isInteger(option?.fee_index)||option.fee_index<0||seen.has(option.fee_index)||!Number.isSafeInteger(fee)||fee<0||!Number.isSafeInteger(value+fee)||!Number.isSafeInteger(blocks)||blocks<0)throw Error('Invalid on-chain fee option; no payment made.');seen.add(option.fee_index);}if(q.expiry!==null&&q.expiry!==undefined&&(!Number.isSafeInteger(q.expiry)||q.expiry<=0))throw Error('Invalid on-chain quote expiry.');return q.fee_options;}
