// Same lock as the unlocked wallet. Hold it across asynchronous validation/write.
export async function installBackup({locks,storage,store,legacyStore,file,password,validate}){
 if(!locks)throw Error('Web Locks support is required.');
 return locks.request('quiet-give-wallet',{ifAvailable:true},async lock=>{
 if(!lock)throw Error('Wallet is open in another tab. Lock it there first.');
 if(storage.getItem(store)||(legacyStore&&storage.getItem(legacyStore)))throw Error('Restore only into an empty browser profile.');
 if(!file||file.size>5000000)throw Error('Choose a wallet backup below 5 MB.');
 const raw=await file.text();await validate(raw,password);
 if(storage.getItem(store)||(legacyStore&&storage.getItem(legacyStore)))throw Error('A wallet was created during restore; nothing overwritten.');
 storage.setItem(store,raw);
 });
}
