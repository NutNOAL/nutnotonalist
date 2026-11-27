import {getDecodedToken,serializeSwapPreview,deserializeSwapPreview} from '@cashu/cashu-ts';
import {httpsURL,total} from './wallet.js';
import {mergeProofs,restoreOutputs,proofStates} from './recovery.js';
export function inspectToken(wallet,raw){
 wallet.assertWritable();if(wallet.state.pending)throw Error('Resolve pending activity first.');
 if(typeof raw!=='string'||raw.length>100000)throw Error('Invalid token size.');
 let token;try{const text=raw.trim().replace(/^cashu:/,'');if(!/^cashu[AB]/.test(text))throw Error();token=getDecodedToken(text,wallet.sdk.keyChain.getAllKeysetIds());}catch{throw Error('Invalid or unsupported Cashu token.');}
 if(httpsURL(token.mint)!==httpsURL(wallet.state.mint))throw Error('Different mint. Only tokens from your current wallet mint are supported.');
 if((token.unit??'sat')!=='sat'||!token.proofs.length||token.proofs.length>512)throw Error('Unsupported token unit or proof count.');
 const seen=new Set(wallet.state.proofs.map(p=>p.secret));
 for(const p of token.proofs){if(typeof p.secret!=='string'||p.secret.length>1024||p.secret.trim().startsWith('[')||p.witness)throw Error('Locked or unsupported token.');if(seen.has(p.secret))throw Error('Duplicate token proof.');seen.add(p.secret);if(!Number.isSafeInteger(Number(p.amount))||Number(p.amount)<=0)throw Error('Invalid token amount.');wallet.sdk.getKeyset(p.id);}
 const amount=total(token.proofs),fee=Number(wallet.sdk.getFeesForProofs(token.proofs));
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
 if(Number(preview.fees)!==review.fee)throw Error('Fee changed. Review again.');
 wallet.state.pending={kind:'receive',net:review.net,preview:serializeSwapPreview(preview)};
 await wallet.persist();return recoverReceive(wallet);
}
export async function recoverReceive(wallet){
 const preview=deserializeSwapPreview(wallet.state.pending.preview);
 let proofs;
 try{const result=await wallet.sdk.completeSwap(preview);proofs=[...result.keep,...result.send];}
 catch{try{proofs=await restoreOutputs(wallet.sdk,[...(preview.keepOutputs??[]),...(preview.sendOutputs??[])]);}catch{throw Error('Claim unresolved: token may be spent or mint unavailable. Keep the encrypted backup and check pending again.');}}
 const expected=wallet.state.pending.net??(total(preview.inputs)-Number(preview.fees));
 const secrets=new Set(proofs.map(p=>p.secret));
 if(!proofs.length||secrets.size!==proofs.length||proofs.some(p=>typeof p.secret!=='string'||!p.secret||!Number.isSafeInteger(Number(p.amount))||Number(p.amount)<=0)||!Number.isSafeInteger(expected)||expected<=0||total(proofs)!==expected)throw Error('Incomplete or invalid claim result. Keep the pending claim and backup.');
 mergeProofs(wallet.state,proofs);wallet.state.lastReceive={amount:expected,confirmedAt:new Date().toISOString()};wallet.state.pending=null;await wallet.persist();return 'Cashu received and saved. Save an updated encrypted backup.';
}
