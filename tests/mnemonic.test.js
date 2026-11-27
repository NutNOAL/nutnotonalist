import test from 'node:test';import assert from 'node:assert/strict';
import {newPhraseWallet,phraseSeed} from '../src/mnemonic.js';import {seedBytes} from '../src/recovery.js';
// Public BIP39 test vector, not a wallet secret.
const fixture='abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
test('BIP39 published vector matches with passphrase',()=>{assert.equal(phraseSeed(fixture,'TREZOR'),'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04');});
test('new wallets use 12 words and a 64-byte BIP39 seed',()=>{const wallet=newPhraseWallet();assert.equal(wallet.mnemonic.split(' ').length,12);assert.equal(wallet.seed,phraseSeed(wallet.mnemonic));assert.equal(seedBytes(wallet.seed).length,64);assert.equal(seedBytes('01'.repeat(32)).length,32);});
test('reject invalid phrase checksums and normalize whitespace',()=>{assert.throws(()=>phraseSeed('abandon '.repeat(12)));assert.equal(phraseSeed('  '+fixture.replaceAll(' ','\n')+'  '),phraseSeed(fixture));assert.notEqual(phraseSeed(fixture),phraseSeed(fixture,'TREZOR'));});
