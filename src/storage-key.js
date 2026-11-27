// Wallet storage keys. Older builds saved the vault under LEGACY_STORE.
export const STORE='nutnoal', LEGACY_STORE='quiet-give-v1';

// Call only while holding the 'quiet-give-wallet' Web Lock, so no tab (old build
// or new) can be writing either key. Never discards a vault that differs.
// Returns 'none', 'moved', or 'conflict' (both keys hold different vaults).
export function migrateLegacyStore(storage){
 const legacy=storage.getItem(LEGACY_STORE);
 if(legacy===null)return 'none';
 const current=storage.getItem(STORE);
 if(current===null)storage.setItem(STORE,legacy);
 else if(current!==legacy)return 'conflict';
 storage.removeItem(LEGACY_STORE);
 return 'moved';
}

export const hasStoredWallet=storage=>storage.getItem(STORE)!==null||storage.getItem(LEGACY_STORE)!==null;
