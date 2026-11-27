import {getEncodedToken,getDecodedToken,serializeSwapPreview,deserializeSwapPreview} from '@cashu/cashu-ts';
import {total} from './wallet.js';
import {mergeProofs,restoreOutputs,proofStates} from './recovery.js';
export const MAX_ECASH_SEND=100000;
const num=x=>typeof x?.toNumber==='function'?x.toNumber():Number(x);
const outputSum=outputs=>(outputs??[]).reduce((n,o)=>n+num(o.blindedMessage.amount),0);
function checkAmount(amount){if(!Number.isSafeInteger(amount)||amount<1||amount>MAX_ECASH_SEND)throw Error('Enter 1–100,000 sats.');}
function costOf(preview,amount){
 const tokenValue=outputSum(preview.sendOutputs),swapFee=num(preview.fees);
 if(!Number.isSafeInteger(tokenValue)||tokenValue<amount||!Number.isSafeInteger(swapFee)||swapFee<0)throw Error('Mint returned an invalid send preview.');
 return {amount,tokenValue,receiverFee:tokenValue-amount,swapFee,cost:tokenValue+swapFee};
}
// Review: computes the exact cost with throwaway random outputs, so no seed counters are used and nothing is reserved.
export async function reviewEcashSend(wallet,amount){
 wallet.assertWritable();if(wallet.state.pending)throw Error('Resolve the pending operation first.');checkAmount(amount);
 if(total(wallet.state.proofs)<amount)throw Error(`Not enough funds: ${total(wallet.state.proofs)} sats available.`);
 const preview=await wallet.sdk.prepareSwapToSend(amount,wallet.state.proofs,{includeFees:true},{send:{type:'random'},keep:{type:'random'}});
 return costOf(preview,amount);
}
export async function sendEcash(wallet,amount,expected){return wallet.runOperation(()=>sendEcashLocked(wallet,amount,expected));}
async function sendEcashLocked(wallet,amount,expected){
 wallet.assertWritable();if(wallet.state.pending)throw Error('Resolve the pending operation first.');checkAmount(amount);
 const outputs=wallet.state.seed?{send:{type:'deterministic',counter:0},keep:{type:'deterministic',counter:0}}:{send:{type:'random'},keep:{type:'random'}};
 const preview=await wallet.sdk.prepareSwapToSend(amount,wallet.state.proofs,{includeFees:true},outputs);
 const cost=costOf(preview,amount);
 if(!expected||cost.cost!==expected.cost||cost.tokenValue!==expected.tokenValue)throw Error('Fee changed. Review again.');
 // Only the swap inputs are checked, so the mint cannot link the rest of the wallet to this send.
 await wallet._checkBalance(preview.inputs,{spending:true});
 const spent=new Set(preview.inputs.map(p=>p.secret));
 wallet.state.pending={kind:'send',amount,tokenValue:cost.tokenValue,preview:serializeSwapPreview(preview)};
 wallet.state.proofs=wallet.state.proofs.filter(p=>!spent.has(p.secret));
 await wallet.persist();
 return recoverSend(wallet);
}
// Created tokens, newest first. Wallets saved before this list existed have only lastSent.
export function sentTokens(state){return Array.isArray(state?.sentTokens)?state.sentTokens:state?.lastSent?.token?[state.lastSent]:[];}
// Forget only tokens the mint reports fully SPENT (claimed by the recipient, or taken back via Receive).
export async function checkSentTokens(wallet){return wallet.runOperation(async()=>{
 wallet.assertWritable();const list=sentTokens(wallet.state);if(!list.length)return 'No created tokens to check.';
 const ids=wallet.sdk.keyChain.getAllKeysetIds();const keep=[];let claimed=0;
 for(const entry of list){
  let proofs;try{proofs=getDecodedToken(entry.token,ids).proofs;}catch{keep.push(entry);continue;}
  const states=await proofStates(wallet.sdk,proofs);
  if(states.every(s=>s.state==='SPENT'))claimed++;else keep.push(entry);
 }
 wallet.state.sentTokens=keep;if(keep.length)wallet.state.lastSent=keep[0];else delete wallet.state.lastSent;
 await wallet.persist();
 return `${claimed} claimed token${claimed===1?'':'s'} removed. ${keep.length} unclaimed token${keep.length===1?' remains':'s remain'} in your encrypted wallet. To take one back, paste it under Receive.`;
});}
// Resumable: finishes an interrupted send, or returns the inputs if the mint never swapped them.
export async function recoverSend(wallet){
 const p=wallet.state.pending;if(p?.kind!=='send')throw Error('No ecash send pending.');
 const preview=deserializeSwapPreview(p.preview);
 let keep,send;
 try{({keep,send}=await wallet.sdk.completeSwap(preview));}
 catch{
  const states=await proofStates(wallet.sdk,preview.inputs);
  if(states.every(s=>s.state==='UNSPENT')){mergeProofs(wallet.state,preview.inputs);wallet.state.pending=null;await wallet.persist();return 'Ecash send cancelled: the mint did not process it. Nothing was sent; funds are back in your balance.';}
  if(states.some(s=>s.state==='PENDING'))throw Error('Send is still pending at the mint. Funds stay reserved; check again shortly.');
  try{send=await restoreOutputs(wallet.sdk,preview.sendOutputs);}
  catch(error){
   // The inputs are spent but the mint never signed this send's outputs: another copy of the wallet spent them. Return whatever is still unspent.
   if(error.notIssued){const unspent=preview.inputs.filter((x,i)=>states[i].state==='UNSPENT');mergeProofs(wallet.state,unspent);wallet.state.pending=null;await wallet.persist();return 'Ecash send cancelled: these funds were already spent elsewhere, probably by another copy of this wallet, so no token was created.'+(unspent.length?' Unspent funds are back in your balance.':'');}
   throw Error('Send unresolved: mint unavailable. Funds stay reserved; keep your backup and check pending again.');
  }
  try{keep=preview.keepOutputs?.length?await restoreOutputs(wallet.sdk,preview.keepOutputs):[];}
  catch{throw Error('Send unresolved: mint unavailable. Funds stay reserved; keep your backup and check pending again.');}
 }
 const secrets=new Set([...send,...keep].map(x=>x.secret));
 if(!send.length||secrets.size!==send.length+keep.length||total(send)!==p.tokenValue)throw Error('Incomplete or invalid send result. Keep the pending send and backup.');
 const token=getEncodedToken({mint:wallet.state.mint,unit:'sat',proofs:send});
 mergeProofs(wallet.state,keep);
 const entry={amount:p.amount,token,createdAt:new Date().toISOString()};
 // Every token is kept until the mint shows it claimed: a token string is the only copy of that money.
 wallet.state.sentTokens=[entry,...sentTokens(wallet.state)];wallet.state.lastSent=entry;
 wallet.state.pending=null;await wallet.persist();
 return `Ecash token created for ${p.amount} sats. Copy it and send it privately. Anyone holding it can claim it.`;
}
