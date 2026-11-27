import {getDecodedToken,serializeSwapPreview,deserializeSwapPreview} from '@cashu/cashu-ts';
import {httpsURL,total,num} from './wallet.js';
import {mergeProofs,restoreOutputs,proofStates} from './recovery.js';
export function inspectToken(wallet,raw){
 wallet.assertWritable();if(wallet.state.pending)throw Error('Resolve pending activity first.');
 if(typeof raw!=='string'||raw.length>100000)throw Error('Invalid token size.');
 let token;try{const text=raw.trim().replace(/^cashu:/,'');if(!/^cashu[AB]/.test(text))throw Error();token=getDecodedToken(text,wallet.sdk.keyChain.getAllKeysetIds());}catch{throw Error('Invalid or unsupported Cashu token.');}
 if(httpsURL(token.mint)!==httpsURL(wallet.state.mint))throw Error('Different mint. Only tokens from your current wallet mint are supported.');
 if((token.unit??'sat')!=='sat'||!token.proofs.length||token.proofs.length>512)throw Error('Unsupported token unit or proof count.');
 const seen=new Set(wallet.state.proofs.map(p=>p.secret));
 for(const p of token.proofs){if(typeof p.secret!=='string'||p.secret.length>1024||p.secret.trim().startsWith('[')||p.witness)throw Error('Locked or unsupported token.');if(seen.has(p.secret))throw Error('Duplicate token proof.');seen.add(p.secret);if(!Number.isSafeInteger(num(p.amount))||num(p.amount)<=0)throw Error('Invalid token amount.');wallet.sdk.getKeyset(p.id);}
 const amount=total(token.proofs),fee=num(wallet.sdk.getFeesForProofs(token.proofs));
 if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(fee)||fee<0||amount<=fee)throw Error('Invalid amount or fees exceed value.');
 return {token,amount,fee,net:amount-fee};
}
export async function receiveToken(wallet,raw,expected){
 return wallet.runOperation(()=>receiveTokenLocked(wallet,raw,expected));
}
async function receiveTokenLocked(wallet,raw,expected){
 const review=inspectToken(wallet,raw);if(review.fee!==expected.fee||review.amount!==expected.amount)throw Error('Token or fee changed. Review again.');
 const states=await proofStates(wallet.sdk,review.token.proofs);if(states.some(s=>s.state!=='UNSPENT'))throw Error('Token already spent or pending; not received.');
 const preview=await wallet.sdk.prepareSwapToReceive(review.token,{},wallet.state.seed?{type:'deterministic',counter:0}:{type:'random'});
 if(num(preview.fees)!==review.fee)throw Error('Fee changed. Review again.');
 wallet.state.pending={kind:'receive',net:review.net,preview:serializeSwapPreview(preview)};
 await wallet.persist();return recoverReceive(wallet);
}
// Tokens restored from an older phrase are swapped to the current seed, so the user does not need to keep the old phrase for them.
// Uses the crash-safe receive claim: inputs leave the balance and the swap preview is saved in one write, and Check pending finishes it.
export async function migrateRecovered(wallet,proofs){
 if(!wallet.state.seed||!proofs.length)return '';
 const held=new Set(wallet.state.proofs.map(p=>p.secret));const inputs=proofs.filter(p=>held.has(p.secret));
 if(!inputs.length)return '';
 const fee=num(wallet.sdk.getFeesForProofs(inputs)),net=total(inputs)-fee;
 if(!Number.isSafeInteger(fee)||!Number.isSafeInteger(net)||net<=0)return ' The recovered tokens are worth less than the mint fee to move them, so they stay under the original phrase.';
 const preview=await wallet.sdk.prepareSwapToReceive(inputs,{},{type:'deterministic',counter:0});
 if(num(preview.fees)!==fee)return ' The mint fee changed, so the recovered tokens were not moved yet; they stay spendable under the original phrase.';
 const moving=new Set(inputs.map(p=>p.secret));
 wallet.state.pending={kind:'receive',migration:true,net,preview:serializeSwapPreview(preview)};
 wallet.state.proofs=wallet.state.proofs.filter(p=>!moving.has(p.secret));
 await wallet.persist();
 try{await recoverReceive(wallet);}catch{return ' Moving the recovered tokens to your current phrase is unresolved. Use Check pending, and keep the original phrase until it completes.';}
 return ` Moved ${net} sats of recovered tokens to your current phrase (mint fee ${fee} sats).`;
}
export async function recoverReceive(wallet){
 const preview=deserializeSwapPreview(wallet.state.pending.preview);
 let proofs;
 const unresolved=()=>Error('Claim unresolved: token may be spent or mint unavailable. Keep the encrypted backup and check pending again.');
 const migration=wallet.state.pending.migration===true;
 try{const result=await wallet.sdk.completeSwap(preview);proofs=[...result.keep,...result.send];}
 catch{
  // The mint refused or the reply was lost. Its view of the inputs decides: never redeemed, still in flight, or redeemed (by us or by someone else).
  let states;try{states=await proofStates(wallet.sdk,preview.inputs);}catch{throw unresolved();}
  if(states.some(s=>s.state==='PENDING'))throw Error('Claim is still pending at the mint. Check again shortly.');
  const release=async claimedElsewhere=>{
   const unspent=preview.inputs.filter((p,i)=>states[i].state==='UNSPENT');
   if(migration)mergeProofs(wallet.state,unspent);
   wallet.state.pending=null;await wallet.persist();
   if(migration)return claimedElsewhere?'The recovered tokens were already spent elsewhere, so they could not be moved. Any unspent ones are back in your balance under the original phrase.':'The mint did not move the recovered tokens. They are back in your balance under the original phrase.';
   return claimedElsewhere?'This token was already claimed by someone else, so nothing was received. The claim was cleared.':'The mint did not redeem this token, so nothing was received. The claim was cleared; you can try receiving the token again.';
  };
  if(states.every(s=>s.state==='UNSPENT'))return release(false);
  try{proofs=await restoreOutputs(wallet.sdk,[...(preview.keepOutputs??[]),...(preview.sendOutputs??[])]);}
  catch(error){if(error.notIssued)return release(true);throw unresolved();}
 }
 const expected=wallet.state.pending.net??(total(preview.inputs)-num(preview.fees));
 const secrets=new Set(proofs.map(p=>p.secret));
 if(!proofs.length||secrets.size!==proofs.length||proofs.some(p=>typeof p.secret!=='string'||!p.secret||!Number.isSafeInteger(num(p.amount))||num(p.amount)<=0)||!Number.isSafeInteger(expected)||expected<=0||total(proofs)!==expected)throw Error('Incomplete or invalid claim result. Keep the pending claim and backup.');
 mergeProofs(wallet.state,proofs);if(!migration)wallet.state.lastReceive={amount:expected,confirmedAt:new Date().toISOString()};wallet.state.pending=null;await wallet.persist();return migration?'Recovered tokens moved to your current phrase and saved. Save an updated encrypted backup.':'Cashu received and saved. Save an updated encrypted backup.';
}
