import {secp256k1} from '@noble/curves/secp256k1.js';
import {pack,unpack,encode,decode} from './wallet.js';
import {mergeProofs,restoreOutputs} from './recovery.js';
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
export function validateDeposit(q,pubkey){
 if(!q||typeof q.quote!=='string'||!q.quote||q.pubkey!==pubkey||q.unit!=='sat'||q.method!=='onchain'||typeof q.request!=='string'||! /^(bc1|tb1|bcrt1|[123mn2])[a-zA-Z0-9]{20,90}$/.test(q.request))throw Error('Invalid on-chain quote. No address shown.');
 for(const v of [q.amount_paid,q.amount_issued])if(!Number.isSafeInteger(Number(v))||Number(v)<0)throw Error('Invalid deposit accounting.');
 if(Number(q.amount_issued)>Number(q.amount_paid))throw Error('Invalid deposit accounting.');
 if(q.expiry!==null&&(!Number.isSafeInteger(q.expiry)||q.expiry<=0))throw Error('Invalid deposit expiry.');
 return q;
}
export async function createDeposit(w){return w.runOperation(()=>createDepositLocked(w));}
async function createDepositLocked(w){
 w.assertWritable();if(w.state.pending)throw Error('Resolve pending activity first.');
 if(w.state.onchain)return w.state.onchain;
 const info=await w.sdk.mint.getInfo();
 const settings=info.nuts?.['4'];
 const method=settings?.methods?.find(m=>m.method==='onchain'&&m.unit==='sat');
 if(!method||settings.disabled)throw Error('This mint does not advertise on-chain sat deposits. Use Lightning or another trusted mint.');
 const privkey=secp256k1.utils.randomSecretKey(),pubkey=hex(secp256k1.getPublicKey(privkey));
 const quote=validateDeposit(await w.sdk.createMintQuoteOnchain(pubkey),pubkey);
 if(quote.expiry!==null&&quote.expiry*1000<=Date.now())throw Error('Mint returned an expired deposit address.');
 w.state.onchain={quote:encode(quote),privkey:hex(privkey),pubkey,settings:method};
 await w.persist();return w.state.onchain;
}
export async function claimDeposit(w){return w.runOperation(()=>claimDepositLocked(w));}
export async function claimDepositLocked(w){
 w.assertWritable();
 const d=w.state.onchain;if(!d)throw Error('Create an on-chain address first.');
 if(w.state.pending&&w.state.pending.kind!=='onchain')throw Error('Resolve the other pending operation first.');
 const original=decode(d.quote);
 const q=validateDeposit(await w.sdk.checkMintQuoteOnchain(original.quote),d.pubkey);
 if(q.quote!==original.quote||q.request!==original.request)throw Error('Deposit quote identity changed.');
 let p=w.state.pending;
 if(!p){
  const amount=Number(q.amount_paid)-Number(q.amount_issued);
  if(!amount)return 'No new confirmed deposit available. Wait for the mint’s required confirmations. Do not resend automatically.';
  const min=Number(d.settings.min_amount??1),max=Number(d.settings.max_amount??Number.MAX_SAFE_INTEGER);
  const claim=Math.min(amount,max);
  if(!Number.isSafeInteger(claim)||claim<min||claim<=0)throw Error('Confirmed amount is outside the mint’s claim limits.');
  const preview=await w.outputs(w.sdk.ops.mintOnchain(claim,q).privkey(d.privkey)).prepare();
  p={kind:'onchain',baseline:Number(q.amount_issued),amount:claim,preview:pack(preview)};
  w.state.pending=p;await w.persist();
 }
 const issued=Number(q.amount_issued),preview=unpack(p.preview);
 let proofs;
 if(issued>=p.baseline+p.amount)proofs=await restoreOutputs(w.sdk,preview.outputData);
 else if(issued===p.baseline)proofs=await w.sdk.completeMint(preview);
 else throw Error('Ambiguous issuance accounting. Pending claim retained.');
 mergeProofs(w.state,proofs);w.state.pending=null;d.quote=encode(q);await w.persist();
 return 'On-chain deposit claimed as Cashu and saved. Back up again. Address retained for later confirmation checks.';
}
