import {Wallet,serializeSwapPreview,deserializeSwapPreview} from '@cashu/cashu-ts';
export const newSeed=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export function seedBytes(seed){if(!/^(?:[0-9a-f]{64}|[0-9a-f]{128})$/.test(seed))throw Error('Invalid recovery seed');return Uint8Array.from(seed.match(/../g),b=>parseInt(b,16));}
export function recoveryFile(state){if(!state.seed)throw Error('Legacy wallet: use encrypted backup.');const raw=JSON.stringify({format:'nutnoal-seed-v1',mint:state.mint,seed:state.seed,sources:state.seedRecovery?.seeds??[]});parseRecovery(raw);return raw;}
export function parseRecovery(raw){if(raw.length>4096)throw Error('Invalid seed file');const data=JSON.parse(raw);if(data.format!=='nutnoal-seed-v1')throw Error('Choose a NutNOAL seed recovery file, not a mnemonic or encrypted backup.');seedBytes(data.seed);if(!Array.isArray(data.sources)||data.sources.length>8)throw Error('Invalid recovery sources');for(const seed of data.sources)seedBytes(seed);return data;}
export function counterSource(wallet){const state=wallet.state;state.counters??={};return {
 async reserve(id,n){wallet.assertWritable();const start=state.counters[id]??0;if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(start+n))throw Error('Invalid counter');if(n){state.counters[id]=start+n;await wallet.persist();}return {start,count:n};},
 async advanceToAtLeast(id,next){wallet.assertWritable();if(!Number.isSafeInteger(next)||next<0)throw Error('Invalid counter');state.counters[id]=Math.max(state.counters[id]??0,next);await wallet.persist();},
 async snapshot(){return {...state.counters};}
 };}
export function mergeProofs(state,proofs){const seen=new Set(state.proofs.map(p=>p.secret));for(const p of proofs)if(!seen.has(p.secret)){state.proofs.push(p);seen.add(p.secret);}}
export async function proofStates(sdk,proofs){const states=await sdk.checkProofsStates(proofs);if(states.length!==proofs.length||states.some(s=>!['UNSPENT','SPENT','PENDING'].includes(s.state)))throw Error('Incomplete or unknown proof states; nothing released.');return states;}
// Always reissue failed-payment inputs: an in-flight melt and this swap cannot both spend them.
export async function reclaim(wallet,p){
 if(!p.reclaim){const states=await proofStates(wallet.sdk,p.reserved);if(!states.length||states.some(s=>s.state!=='UNSPENT'))return 'Inputs are spent or pending. Funds remain reserved; check again.';
 const preview=await wallet.sdk.prepareSwapToReceive(p.reserved,{},wallet.state.seed?{type:'deterministic',counter:0}:{type:'random'});
 p.reclaim=serializeSwapPreview(preview);await wallet.persist();}
 const preview=deserializeSwapPreview(p.reclaim);
 let result;try{result=await wallet.sdk.completeSwap(preview);}catch(error){const proofs=await restoreOutputs(wallet.sdk,[...(preview.keepOutputs??[]),...(preview.sendOutputs??[])]);result={keep:proofs,send:[]};}
 mergeProofs(wallet.state,[...result.keep,...result.send]);wallet.state.pending=null;await wallet.persist();
 return 'Failed payment recovered: unused funds reissued by mint (mint fees may apply).';
}
// Bounded, resumable scan. Restored wallets generate NEW secrets under a fresh seed,
// never reuse a guessed counter from the lost wallet. Stop using the old wallet.
// found (optional) collects the unspent tokens restored in this call, so the caller can move them to the current seed.
export async function scanSeed(wallet,found=[]){
 wallet.assertWritable();if(wallet.state.pending)throw Error('Resolve the pending operation before scanning.');
 const scan=wallet.state.seedRecovery;if(!scan)throw Error('No imported recovery seed.');
 const sources=scan.seeds??[scan.seed];const before=found.length;
 for(const seed of sources){const sdk=new Wallet(wallet.state.mint,{bip39seed:seedBytes(seed)});await sdk.loadMint();const {keysets}=await sdk.mint.getKeySets();
 for(const ks of keysets.filter(k=>k.unit==='sat')){
 const slot=seed+':'+ks.id;const start=scan.cursors[slot]??0;
 const {proofs}=await sdk.restore(start,100,{keysetId:ks.id});
 const states=await proofStates(sdk,proofs);
 if(states.some(s=>s.state==='PENDING'))throw Error('Restored tokens still pending at mint. Retry this scan later.');
 const available=proofs.filter((p,i)=>states[i].state==='UNSPENT');found.push(...available);mergeProofs(wallet.state,available);
 scan.cursors[slot]=start+100;await wallet.persist();
 }}
 return `Scanned another 100 counters per sat keyset and source seed; found ${found.length-before} unspent tokens. Continue scanning for older activity; an empty batch is not proof of a complete restore.`;
}

// Restore exactly the persisted outputs after an issued mint/swap response was lost.
export async function restoreOutputs(sdk,outputs){
 if(!outputs.length)throw Error('No saved outputs to restore.');
 const result=await sdk.mint.restore({outputs:outputs.map(o=>o.blindedMessage)});
 // notIssued: the mint answered and signed none of these outputs, so the operation that would have created them never happened.
 if(!result.outputs.length&&!result.signatures.length)throw Object.assign(Error('Mint has not restored all saved outputs; keep the pending operation.'),{notIssued:true});
 if(result.outputs.length!==outputs.length||result.signatures.length!==outputs.length)throw Error('Mint has not restored all saved outputs; keep the pending operation.');
 const signatures=new Map(result.outputs.map((o,i)=>[o.B_,result.signatures[i]]));
 const proofs=outputs.map(o=>{const sig=signatures.get(o.blindedMessage.B_);if(!sig)throw Error('Missing restored signature');return o.toProof(sig,sdk.getKeyset(sig.id));});
 const states=await proofStates(sdk,proofs);if(states.some(s=>s.state!=='UNSPENT'))throw Error('Restored outputs are not all unspent; keep the pending operation.');
 return proofs;
}
