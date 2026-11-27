import {generateMnemonic,validateMnemonic,mnemonicToSeedSync} from '@scure/bip39';
import {wordlist} from '@scure/bip39/wordlists/english.js';
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export function phraseSeed(phrase,passphrase=''){
 const normalized=phrase.normalize('NFKD').trim().split(/\s+/).join(' ');
 if(![12,24].includes(normalized.split(' ').length)||!validateMnemonic(normalized,wordlist))throw Error('Enter a valid 12- or 24-word English BIP39 phrase.');
 return hex(mnemonicToSeedSync(normalized,passphrase));
}
export function newPhraseWallet(){const mnemonic=generateMnemonic(wordlist,128);return {mnemonic,seed:phraseSeed(mnemonic),counters:{}};}
