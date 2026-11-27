import './assistant-ui.js';
import './theme.js';
import './polish.js';
import {inspectToken,receiveToken} from './receive.js';
import {initWalletPopover} from './wallet-popover.js';
import {createDeposit,claimDeposit} from './onchain.js';
import './style.css';
import {runRecovery} from './recovery-run.js';
let stopRecovery=false;
import {newPhraseWallet,phraseSeed} from './mnemonic.js';
import {recoveryFile,parseRecovery} from './recovery.js';
import {installBackup} from './backup-import.js';
import {checkpoint} from './checkpoint.js';
import {checkIP,compareIP} from './ip-check.js';
import {requireConnection} from './connection.js';
import {CashWallet,total,httpsURL,num} from './wallet.js';
import {derive,seal,open} from './vault.js';
import {STORE,LEGACY_STORE,migrateLegacyStore,hasStoredWallet} from './storage-key.js';
const $=id=>document.getElementById(id);
const CONFLICT_NOTICE=' Warning: an older NutNOAL tab saved a different copy of this wallet. It is kept unchanged in this browser; close other NutNOAL tabs and run Check pending before spending.';
// Move a vault saved by older builds only while holding the wallet lock: an
// unlocked older tab holds that lock and keeps writing the legacy key. If the
// lock is busy now, unlock repeats this step once it holds the lock.
try{if(navigator.locks&&localStorage.getItem(LEGACY_STORE)!==null)navigator.locks.request('quiet-give-wallet',{ifAvailable:true},lock=>{if(lock&&migrateLegacyStore(localStorage)==='moved')render();}).catch(()=>{});}catch{}
let importedSeed;
let cardPurchasePaid=false,cardFlowRevision=0;
let cardStage='choose', checkoutAttempted=false, fundingReturn=false;
let state,key,salt,wallet,paymentQuote,busy=false,lease,reviewRevision=0,cardCheckoutMode=false;
const status=s=>{$('status').textContent=s;};
function render(){renderCardHandoff();renderCardStage();renderReceive();window._updateWalletChip?.(state,total);$('lock').hidden=!state;if(state?.onchain&&!wallet?.persistenceBlocked)showDeposit(state.onchain);else {$('onchainAddress').value='';$('onchainTerms').textContent='';} $('balance').textContent=wallet?.persistenceBlocked?'Unsaved':state?total(state.proofs).toLocaleString():'—';$('setup').hidden=!!state;$('controls').hidden=!state;if(state?.lastPayment?.purpose==='card')$('cardInvoiceState').textContent='Last card-purpose invoice: paid (mint-confirmed). Card issuance and donation remain unverified.';if(state)$('mintLabel').textContent='Mint: '+state.mint+(state.pending?' · Operation pending':''); }
async function save(){const raw=await seal(state,key,salt);localStorage.setItem(STORE,raw);render();window._updateWalletChip?.(state,total);}
async function exclusive(fn){if(!navigator.locks)throw Error('This browser needs Web Locks support to safely use this wallet.');return navigator.locks.request('quiet-give-wallet',{ifAvailable:true},async lock=>{if(!lock)throw Error('Wallet is open in another tab. Lock it there first.');let release;const held=new Promise(r=>release=r);lease=release;try{await fn();await held;}finally{lease=undefined;}});}
function action(id,fn){$(id).onclick=async()=>{if(busy)return;busy=true;document.querySelectorAll('button,input,select,textarea').forEach(b=>b.disabled=true);try{await fn();}catch(e){status(e.name==='OperationError'?'Could not unlock: check passphrase and backup.':'Operation did not complete. '+e.message);}finally{busy=false;document.querySelectorAll('button,input,select,textarea').forEach(b=>b.disabled=false);render();}};}
action('unlock',async()=>{const password=$('password').value;let resolve,reject;const ready=new Promise((a,b)=>{resolve=a;reject=b;});exclusive(async()=>{try{const migration=migrateLegacyStore(localStorage);const raw=localStorage.getItem(STORE);let recovery=importedSeed;const phrase=$('restorePhrase').value.trim();if(phrase){if(recovery)throw Error('Choose phrase OR file restoration.');recovery={mint:httpsURL($('mint').value),seed:phraseSeed(phrase,$('bip39Passphrase').value),sources:[]};}if(raw){if(recovery)throw Error('Seed restore requires an empty browser profile.');({state,key,salt}=await open(raw,password));}else{if(password.length<12)throw Error('Use a passphrase of at least 12 characters.');salt=crypto.getRandomValues(new Uint8Array(16));key=await derive(password,salt);state={version:1,mint:httpsURL(recovery?.mint||$('mint').value),...newPhraseWallet(),proofs:[],pending:null};if(recovery)state.seedRecovery={seeds:[...new Set([recovery.seed,...recovery.sources])],cursors:{}};}wallet=new CashWallet(state,save);await wallet.connect();await save();$('password').value='';$('restorePhrase').value='';$('bip39Passphrase').value='';importedSeed=undefined;$('seedFile').value='';status('Wallet unlocked. Fund with Lightning or review a payment.'+(migration==='conflict'?CONFLICT_NOTICE:''));resolve();}catch(e){state=null;key=null;wallet=null;paymentQuote=null;lease?.();reject(e);}}).catch(reject);await ready;});
action('lock',async()=>{walletPopover?.clearSensitive?.();if(wallet?.operationBusy)throw Error('Wait for the wallet operation before locking.');clearReceive();$('phraseOut').value='';$('phrasePanel').hidden=true;if(state)await save();state=null;key=null;wallet=null;paymentQuote=null;$('review').hidden=true;$('funding').hidden=true;$('invoiceOut').value='';lease?.();status('Wallet locked.');});
action('fund',async()=>{if(!wallet)throw Error('Unlock first.');const invoice=await wallet.fund(Number($('amount').value));$('invoiceOut').value=invoice;$('walletLink').href='lightning:'+invoice;$('funding').hidden=false;status('Pay this invoice from another Lightning wallet, then check pending to claim ecash.');});
action('copy',async()=>{await navigator.clipboard.writeText($('invoiceOut').value);status('Funding invoice copied.');});
action('check',async()=>{if(!wallet)throw Error('Unlock first.');status(await wallet.recover());if(!state.pending)$('funding').hidden=true;});
action('quote',async()=>{const confirming=confirmConnection();if(confirming)await confirming;if(!wallet)throw Error('Unlock first.');paymentQuote=null;$('review').hidden=true;const revision=reviewRevision;const q=await wallet.quote($('payInvoice').value);if(revision!==reviewRevision)throw Error('Payment review changed. Request a new quote.');guard();const selected=wallet.sdk.selectProofsToSend(state.proofs,num(q.amount)+num(q.fee_reserve),true);const inputFee=wallet.sdk.getFeesForProofs(selected.send);paymentQuote=q;$('quoteInfo').textContent=`Amount: ${q.amount} sats · Lightning fee reserve: ${q.fee_reserve} sats. Mint input fee: ${inputFee} sats. Available: ${total(state.proofs)} sats.`;$('review').hidden=false;status('Review the amount and recipient before confirming.');});
$('payInvoice').oninput=invalidateReview;
action('pay',async()=>{guard();if(!wallet||!paymentQuote)throw Error('Review a fresh quote first.');if($('purpose').value==='card'){const revision=reviewRevision;await cardCheckpoint('purchase');guard();if(revision!==reviewRevision||!paymentQuote)throw Error('Connection or review changed. Request a fresh quote.');}const q=paymentQuote;paymentQuote=null;$('review').hidden=true;const cardRevision=cardFlowRevision;const result=await wallet.pay(q,$('purpose').value);status(result);completePayment({purpose:$('purpose').value,result,cardRevision});if($('purpose').value==='card')$('cardInvoiceState').textContent=result==='Lightning payment confirmed by mint'?'Provider invoice: paid (mint-confirmed)':'Provider payment: unresolved — check Activity';});
action('backup',async()=>{if(!state)throw Error('Unlock first.');await save();const url=URL.createObjectURL(new Blob([localStorage.getItem(STORE)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='NutNOAL-encrypted-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Encrypted backup downloaded. Keep it and your passphrase safe.');});
$('restore').onchange=async e=>{if(busy)return;try{await installBackup({locks:navigator.locks,storage:localStorage,store:STORE,legacyStore:LEGACY_STORE,file:e.target.files[0],password:$('password').value,validate:open});status('Backup restored. Unlock to connect to the mint.');}catch(error){status('Restore failed: '+error.message);}finally{e.target.value='';}};
$('vpn').onchange=()=>{$('vpnStatus').textContent=$('vpn').value==='on'?'VPN confirmed by you—not independently verified.':'Enable your VPN in its own app, then return and confirm here.';};
action('visit',async()=>{guard('donation');const url=httpsURL($('recipient').value);window.open(url,'_blank','noopener,noreferrer');status('Donation page opened. No payment has been made.');});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
let walletPopover;
walletPopover=initWalletPopover(()=>({
 state,wallet,save,total,httpsURL,sdk:wallet?.sdk,
 paymentPurpose:()=>$('purpose').value,
 paymentReviewVersion:()=>reviewRevision,
 cardPurchasePaid:()=>cardPurchasePaid,
 cardFlowRevision:()=>cardFlowRevision,
 returnToCard:()=>{walletPopover?.closePop();navigate('card-options');$('cardReceiptHandoff')?.scrollIntoView?.({block:'center'});$('cardOptionReceivedChecks')?.focus?.();},
 authorizePayment:async({purpose,quoteRevision})=>{
   if(quoteRevision!==reviewRevision)throw Error('Connection or invoice changed. Request a fresh quote.');
   if(purpose==='card'){
     await cardCheckpoint('purchase');
     guard('card');
     if(quoteRevision!==reviewRevision)throw Error('Connection changed. Request a fresh quote.');
   }else{
     await confirmConnection(purpose);
     if(quoteRevision!==reviewRevision)throw Error('Connection changed. Request a fresh quote.');
   }
 },
 paymentComplete:completePayment

}));
function completePayment({purpose,result,cardRevision}){
 status(result);
 if(purpose!=='card'||cardRevision!==cardFlowRevision)return;
 const paid=result==='Lightning payment confirmed by mint';
 $('cardInvoiceState').textContent=paid?'Provider invoice: paid (mint-confirmed)':'Provider payment unresolved. Check pending in Wallet before retrying.';
 if(paid){cardPurchasePaid=true;cardStage='receive';navigate('card-options');}
 renderCardHandoff();
}
function renderCardHandoff(){
 $('cardProviderChoices').hidden=cardPurchasePaid;
 $('cardChangeProvider').hidden=!cardPurchasePaid;
 $('cardPurchaseProgress').textContent=cardPurchasePaid?'Provider paid → Confirm card received → Donate':'Choose a card → Pay provider → Receive card → Donate';
 $('cardReceiptHint').textContent=cardPurchasePaid?'Provider invoice paid. Get the card from your provider, then confirm below. Your donation has not been made.':'Once the provider delivers your card, confirm below. You can also continue if you paid outside NutNOAL.';
 $('cardOptionDonate').disabled=!$('cardOptionChecks').checked||!$('cardOptionReceivedChecks').checked;
 $('cardDonationDestination').textContent=$('recipient').value?'Donation checkout: '+$('recipient').value:'';
}
function resetCardPurchase(){
 cardFlowRevision++;cardPurchasePaid=false;
 for(const id of ['cardOptionChecks','cardOptionReceivedChecks','cardOptionExistingChecks','cardEligible','cardReceived'])$(id).checked=false;
 checkoutAttempted=false;$('receiptStep').hidden=true;$('donationState').textContent='Donation: not verified';
 invalidateReview();renderCardHandoff();
}
$('cardOptionUrl').addEventListener('input',resetCardPurchase);
$('cardOptionChecks').addEventListener('change',renderCardHandoff);
$('cardOptionReceivedChecks').addEventListener('change',renderCardHandoff);
action('cardChangeProvider',async()=>{resetCardPurchase();$('cardOptionUrl')?.focus?.();});
// Keep the visible route short; detailed limits remain in the disclosure.
$('cardAlreadyReceived').textContent='I already have a usable card →';
$('cardCheckoutOpen').textContent='Confirm VPN & open checkout ↗';
const cardRouteWarning=typeof document.querySelector==='function'&&document.querySelector('#cardRoute > .note > strong');
if(cardRouteWarning)cardRouteWarning.textContent='Reduces exposure of your usual card. Not anonymous.';
render();

// Privacy review is its own optional first screen; Connection stays focused on the VPN.
function installPrivacyStep(){
 if(typeof document.querySelector!=='function'||typeof document.createElement!=='function')return;
 const connection=document.querySelector('[data-page="connection"]');
 const steps=document.querySelector('.steps');
 const setup=[...document.querySelectorAll('details')].find(el=>el.querySelector('summary')?.textContent==='Privacy setup (optional)');
 if(!connection||!steps||!setup)return;
 const vpnHelp=$('vpnHelp');
 if(vpnHelp&&setup.contains(vpnHelp))connection.insertBefore(vpnHelp,setup);
 const privacy=document.createElement('section');
 privacy.className='glass privacy-review';privacy.dataset.page='privacy';privacy.hidden=true;
 privacy.innerHTML='<p class="eyebrow">STEP 00 · PRIVACY</p><h2>Before you start</h2><p class="note">These steps reduce some exposure. They do not make a card donation anonymous.</p>';
 // Privacy is a reference screen, not a set of hidden disclosures. Preserve
 // its controls while presenting every area as a readable, open section.
 for(const detail of [...setup.querySelectorAll(':scope > details')]){
  const heading=document.createElement('h3');heading.textContent=detail.querySelector('summary')?.textContent||'Privacy information';
  const content=[...detail.children].filter(child=>child.tagName!=='SUMMARY');
  detail.replaceWith(heading,...content);
 }
 privacy.append(...[...setup.children].filter(child=>child.tagName!=='SUMMARY'));
 const footer=document.createElement('div');footer.className='flow-next privacy-next';
 const next=document.createElement('button');next.id='privacyNext';next.className='primary';next.type='button';next.textContent='Continue to Connect →';
 next.addEventListener('click',()=>navigate('connection'));
 footer.append(next);privacy.append(footer);
 setup.remove();
 connection.before(privacy);
 const link=document.createElement('a');link.href='#privacy';link.textContent='00 Privacy';steps.prepend(link);
 const back=document.createElement('a');back.className='back-link';back.href='#privacy';back.textContent='← Review privacy';connection.prepend(back);
 document.querySelector('.brand')?.setAttribute('href','#privacy');
}
installPrivacyStep();

// All donation and wallet screens share one hash-based navigation shell.
let focusedPage;
const pages=['privacy','connection','recipient','method','card-options','payment','activity'];
// A status message belongs to the step it was shown on; moving to another step clears it.
let shownPage;
function navigate(page){location.hash=page;showPage();}
function openWallet(tab='receive'){if(tab==='send')walletPopover?.setSendMethod?.('lightning');walletPopover?.openPop(tab);}
function showPage(){const requested=location.hash.slice(1);if(requested==='wallet'){location.hash='privacy';openWallet('receive');return;}const page=pages.includes(requested)?requested:'privacy';const allowedCardPage=$('method').value==='card';const allowedPaymentPage=allowedCardPage||$('purpose').value!=='donation';const visiblePage=page==='card-options'&&!allowedCardPage?'method':page==='payment'&&!allowedPaymentPage?'method':page;if(shownPage!==undefined&&shownPage!==visiblePage)status('');shownPage=visiblePage;$('paymentStep').hidden=!allowedCardPage;document.querySelectorAll('[data-page]').forEach(el=>{el.hidden=el.dataset.page!==visiblePage;if(!el.hidden&&focusedPage!==visiblePage){const heading=el.querySelector?.('h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}});document.querySelectorAll('.steps a').forEach(el=>{if(el.hash==='#'+visiblePage)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});focusedPage=visiblePage;updateJourney();}
function updateJourney(){
 $('summaryConnection').textContent=$('vpn').value==='on'?'VPN: confirmed by you':'VPN: not confirmed';
 $('summaryRecipient').textContent='Recipient: '+($('recipient').value.trim()||'not selected');
 $('summaryMethod').textContent='Route: '+({unknown:'not selected',lightning:'Lightning',bitcoin:'Bitcoin on-chain',card:'Prepaid-card checkout'}[$('method').value]);
 $('summaryBalance').textContent=wallet?.persistenceBlocked?'Wallet: unsaved · spending blocked':state?`Wallet: ${total(state.proofs)} sats available`:'Wallet: locked';
 const activityState=$('activityState');if(activityState)activityState.textContent=!state?'Unlock your wallet to view pending activity.':state.pending?.kind==='receive'?'Cashu claim pending. Check pending to recover; do not discard the token or backup.':state.pending?.kind==='send'?'Ecash send pending. Check pending to finish it; funds stay reserved until then.':state.pending?'An operation is pending. Check its status before attempting another payment.':'No pending wallet operation. External payments are not tracked.';
 $('paymentContext').textContent=({donation:'Donation invoice — obtain it from the official recipient page.',vpn:'VPN invoice — payment buys the subscription; connect in your VPN app afterward.',card:'Card-provider invoice — paying does not complete your donation. Return to the recipient’s checkout afterward.'})[$('purpose').value];
}
window.addEventListener('hashchange',showPage);
$('vpn').onchange=()=>{const value=$('vpn').value;$('vpnHelp').hidden=value==='on';$('vpnStatus').textContent=value==='on'?'VPN confirmed by you—not independently verified.':value==='none'?'Choose a provider below, then connect in its app and confirm here.':'Connect in your VPN app, then confirm here.';updateJourney();};
$('vpnProvider').onchange=()=>{const provider=$('vpnProvider').value;$('vpnURL').value=provider&&provider!=='custom'?provider:'';};
$('location').onchange=()=>{$('locationNote').textContent=$('location').value==='change'?'Change location in your VPN app, then choose “I changed it” here.':$('location').value==='done'?'Location change confirmed by you—not independently verified.':'Optional. Does not change card eligibility.';};
action('connectionNext',async()=>{if($('vpn').value!=='on')throw Error('Confirm your VPN is on before continuing.');if($('location').value==='change')throw Error('Confirm your optional location change, or choose to keep the current location.');navigate('recipient');});
action('recipientNext',async()=>{httpsURL($('recipient').value);navigate('method');});
$('recipient').addEventListener('input',()=>{resetCardPurchase();$('cardEligible').checked=false;$('cardReceived').checked=false;checkoutAttempted=false;$('receiptStep').hidden=true;cardStage='choose';$('donationState').textContent='Donation: not verified';invalidateReview();paymentQuote=null;$('review').hidden=true;updateJourney();});
 $('method').onchange=()=>{const card=$('method').value==='card';$('methodNext').textContent=$('method').value==='bitcoin'?'Open wallet to pay Bitcoin →':$('method').value==='lightning'?'Open wallet to pay Lightning →':'Choose a payment option above';cardCheckoutMode=false;syncReview();$('methodNext').hidden=card;$('cardOptionsStep').hidden=!card;$('paymentStep').hidden=!card;$('cardRoute').hidden=true;$('methodNote').textContent=({unknown:'Payment options are unverified. Check the official donation page.',lightning:'Open your wallet to pay the recipient’s Lightning invoice.',bitcoin:'Open your wallet to pay the recipient’s Bitcoin address.',card:'Continue to Card options in this flow. A prepaid or virtual card is not anonymous.'})[$('method').value];if(card)navigate('card-options');else if(location.hash==='#card-options'||location.hash==='#payment')navigate('method');updateJourney();};
async function externalRecipient(){if($('method').value==='card'||$('purpose').value==='card'){if(!$('cardReceived').checked)throw Error('Confirm you received the card in Payment first.');await cardCheckpoint('donation');}guard('donation');window.open(httpsURL($('recipient').value),'_blank','noopener,noreferrer');checkoutAttempted=true;$('receiptStep').hidden=false;$('donationState').textContent='Finish payment on the donation site and check its receipt · donation not verified';status('Continue on the donation website: pay with your selected method and check its receipt. Opening checkout does not complete a donation.');}
action('methodNext',async()=>{const method=$('method').value;if(method==='unknown')throw Error('Check and select the recipient’s payment method first.');if(method==='lightning'){setPurpose('donation');openWallet('send');}else if(method==='bitcoin'){setPurpose('donation');openWallet('send');walletPopover?.setSendMethod?.('onchain');}else{if(!$('cardEligible').checked)throw Error('Check the specific card’s eligibility and fees first.');status('Use the provider checkout link; return with its Lightning invoice if offered.');}});
function setPurpose(purpose){cardCheckoutMode=false;syncReview();invalidateReview();$('purpose').value=purpose;paymentQuote=null;$('payInvoice').value='';$('review').hidden=true;updateJourney();}
$('purpose').onchange=()=>{invalidateReview();updateJourney();};
action('visitVPN',async()=>{window.open(httpsURL($('vpnURL').value),'_blank','noopener,noreferrer');status('VPN checkout opened. Purchase and VPN connection are not confirmed.');});
action('payVPN',async()=>{setPurpose('vpn');openWallet('send');walletPopover?.setSendMethod?.('lightning');status('Enter the VPN provider’s Lightning invoice in your wallet. Payment does not activate or connect the VPN.');});
action('payCard',async()=>{guard('card');if(!$('cardEligible').checked)throw Error('Check the card’s eligibility and fees before payment.');setPurpose('card');fundingReturn=true;openWallet(wallet?'send':'fund');});
action('returnRecipient',async()=>{if(!$('cardReceived').checked)throw Error('Confirm the card arrived first.');cardCheckoutMode=true;syncReview();navigate('payment');});
action('cardCheckoutOpen',externalRecipient);
action('paymentReturn',externalRecipient);
action('walletNext',async()=>{if(!wallet)throw Error('Create or unlock your wallet first.');openWallet('send');});
action('backToWallet',async()=>{fundingReturn=true;openWallet('fund');});
const journeyObserver=new MutationObserver(updateJourney);
journeyObserver.observe($('balance'),{childList:true});
showPage();

function guard(purpose=$('purpose').value){requireConnection({purpose,vpn:$('vpn').value,location:$('location').value,eligible:$('cardEligible').checked});}
// Leaving the tab clears the VPN confirmation (see visibilitychange). For a donation, ask again in place instead of sending the user back to Connection; card payments already use their own checkpoint.
// Synchronous when already confirmed (returns null), so callers keep their existing timing; otherwise returns the checkpoint promise.
function confirmConnection(purpose=$('purpose').value){try{guard(purpose);return null;}catch(error){if(purpose!=='donation')throw error;return cardCheckpoint('payment').then(()=>guard(purpose));}}
function invalidateReview(){reviewRevision++;paymentQuote=null;$('review').hidden=true;}
for(const id of ['vpn','location','cardEligible'])$(id).addEventListener('change',invalidateReview);
action('cardProvider',async()=>{if(!$('cardEligible').checked)throw Error('Check card eligibility, acceptance and fees first.');await cardCheckpoint('purchase');guard('card');window.open(httpsURL($('cardProviderUrl').value),'_blank','noopener,noreferrer');status('Card provider opened. Purchase status is unverified.');});
for(const button of document.querySelectorAll('.chooseCardProvider'))button.onclick=()=>{resetCardPurchase();$('cardOptionUrl').value=button.dataset.provider;$('cardOptionChecks').focus();$('cardOptionsStatus').textContent='Provider selected. Review its official terms, then confirm the checks below.';};
function showCardRoute(){const route=$('cardOptionRoute').value;$('cardNewRoute').hidden=route!=='choose';$('cardExistingRoute').hidden=route!=='existing';$('cardOptionsStatus').textContent=route==='choose'?'Choose a provider or enter its official checkout URL.':route==='existing'?'Confirm your existing card is usable before continuing.':'';}
$('cardOptionRoute').onchange=showCardRoute;
action('cardOptionProvider',async()=>{if($('method').value!=='card'||$('cardOptionRoute').value!=='choose')throw Error('Choose “Choose a card” first.');if(!$('cardOptionChecks').checked)throw Error('Confirm eligibility, fees, refund terms, and card acceptance first.');const url=httpsURL($('cardOptionUrl').value);$('cardProviderUrl').value=url;$('cardEligible').checked=true;cardStage='choose';await cardCheckpoint('purchase');guard('card');window.open(url,'_blank','noopener,noreferrer');$('cardOptionsStatus').textContent='Provider checkout opened in a new tab. Return here when it gives you a Lightning invoice.';status('Card provider opened. Purchase status is unverified.');});
action('cardOptionInvoice',async()=>{if($('cardOptionRoute').value!=='choose')throw Error('Choose “Choose a card” first.');if(!$('cardOptionChecks').checked)throw Error('Confirm provider eligibility, fees and card acceptance first.');$('cardProviderUrl').value=httpsURL($('cardOptionUrl').value);$('cardEligible').checked=true;setPurpose('card');fundingReturn=true;openWallet('send');walletPopover?.setSendMethod?.('lightning');$('cardOptionsStatus').textContent='Wallet opened. Enter the provider’s Lightning invoice there.';status('Paying the provider invoice does not confirm card issuance or donation.');});
action('cardOptionDonate',async()=>{if($('method').value!=='card'||$('cardOptionRoute').value!=='choose')throw Error('Choose the card route first.');if(!$('cardOptionChecks').checked||!$('cardOptionReceivedChecks').checked)throw Error('Confirm eligibility and that you received a usable card before continuing.');$('cardEligible').checked=true;$('cardReceived').checked=true;cardStage='receive';cardCheckoutMode=true;syncReview();navigate('payment');status('Card receipt confirmed by you. Check your VPN, then make the donation on the recipient’s site.');});
action('cardOptionExisting',async()=>{if($('cardOptionRoute').value!=='existing')throw Error('Choose “I already have a card” first.');if(!$('cardOptionExistingChecks').checked)throw Error('Confirm the card is usable, eligible, and accepted first.');$('cardEligible').checked=true;$('cardReceived').checked=true;cardStage='receive';cardCheckoutMode=true;syncReview();navigate('payment');status('Card marked usable by you. Confirm VPN, then finish checkout on the donation site.');});
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||!event.data||event.data.type!=='nutnoal-card-option')return;
 try{
  const {kind}=event.data;
  if(kind==='provider'){
   if(event.data.eligible!==true)throw Error('Provider checks were not confirmed.');
   $('cardProviderUrl').value=httpsURL(event.data.url);$('cardEligible').checked=true;cardStage='choose';
   status('Card provider saved. Complete its checkout in the card-options tab; return there once it gives you a Lightning invoice.');
  }else if(kind==='invoice'){
   if(!$('cardEligible').checked||!$('cardProviderUrl').value)throw Error('Save and verify a provider first.');
   setPurpose('card');fundingReturn=true;openWallet(wallet?'send':'fund');status('Enter the provider’s Lightning invoice in Wallet. Paying it does not confirm card issuance or donation.');
  }else if(kind==='existing'){
   if(event.data.eligible!==true)throw Error('Card acceptance and eligibility were not confirmed.');
   $('cardEligible').checked=true;$('cardReceived').checked=true;cardStage='receive';cardCheckoutMode=true;syncReview();navigate('payment');
   status('Card marked usable by you. Confirm VPN, then finish checkout on the donation site.');
  }
 }catch(error){status('Card option was not accepted. '+error.message);}
});
// Returning from another app may mean the connection changed. Ask again.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){
 $('phraseOut').value='';$('phrasePanel').hidden=true;invalidateReview();$('vpn').value='';$('vpnStatus').textContent='Reconfirm your VPN after returning.';
 if($('location').value==='done')$('location').value='change';
 updateJourney();
}});

let previousIP;
action('checkIP',async()=>{
 $('ipResult').textContent='Checking via ipapi.co… VPN remains unverified.';
 try{const current=await checkIP();$('ipResult').textContent=`${current.ip} · ${current.country} (approximate) · Checked ${current.checkedAt}. ${compareIP(previousIP,current)}`;previousIP=current;}
 catch(error){$('ipResult').textContent='Check failed or unavailable. No fresh IP reading; VPN remains unverified.';throw error;}
});
action('clearIP',async()=>{previousIP=undefined;$('ipResult').textContent='No IP check performed. VPN status unverified.';});

function syncReview(){$('cardCheckout').hidden=!cardCheckoutMode;$('invoiceReview').hidden=cardCheckoutMode;}
async function cardCheckpoint(stage){const donation=stage==='donation';await checkpoint($('connectionCheckpoint'),stage==='payment'?'Confirm VPN before paying':donation?'Confirm VPN before checkout':'Confirm VPN before buying a card',stage==='payment'?'Your VPN confirmation was cleared when you left this page. Open your VPN app and check it is connected. A location change is optional and does not prove privacy. Confirm below to pay this invoice. NutNOAL cannot detect your VPN.':donation?'Open your VPN app and confirm it is connected. A location change is optional and does not prove privacy. Confirm below to open the donation checkout. NutNOAL cannot detect your VPN.':'Check your VPN app before buying. A location change is optional and does not prove privacy. Your Cashu wallet pays the provider invoice; the provider issues the card.','VPN on · continue');$('vpn').value='on';if($('location').value==='change')$('location').value='done';$('vpnStatus').textContent='VPN confirmed by you—not independently verified.';updateJourney();}
$('cardReceived').addEventListener('change',()=>{checkoutAttempted=false;$('receiptStep').hidden=true;$('donationState').textContent='Donation: not verified';syncReview();});

$('seedFile').onchange=async e=>{try{if(state||hasStoredWallet(localStorage))throw Error('Use an empty browser profile; never overwrite an existing wallet.');const file=e.target.files[0];if(!file||file.size>4096)throw Error('Choose a small NutNOAL seed file.');const candidate=parseRecovery(await file.text());httpsURL(candidate.mint);importedSeed=candidate;$('mint').value=candidate.mint;status('Seed selected. Stop using the old wallet. Enter a NEW vault passphrase, create the recovery wallet, then scan below.');}catch(error){importedSeed=undefined;status(error.message);}finally{e.target.value='';}};
action('saveSeed',async()=>{if(!state)throw Error('Unlock first.');if(!$('seedWarning').checked)throw Error('Confirm you will protect the unencrypted seed file first.');const raw=recoveryFile(state);const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='NutNOAL-SECRET-seed.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('seedWarning').checked=false;status('Secret recovery file downloaded. Store offline, never share or upload. Keep encrypted backups too.');});
$('stopRecovery').onclick=()=>{stopRecovery=true;status('Pausing after the current batch is saved…');};
action('scanSeed',async()=>{if(!wallet)throw Error('Unlock first.');if(!$('recoveryBackedUp').checked)throw Error('Retain the original recovery secret and save the new wallet phrase plus an encrypted backup first.');stopRecovery=false;$('stopRecovery').disabled=false;if($('wpPauseRecovery'))$('wpPauseRecovery').disabled=false;status(await runRecovery(wallet,{stop:()=>stopRecovery,progress:status}));});
action('verifyBalance',async()=>{if(!wallet)throw Error('Unlock first.');status(await wallet.checkBalance());});
action('enableSeed',async()=>{if(!wallet)throw Error('Unlock first.');wallet.assertWritable();if(state.pending)throw Error('Resolve pending activity first.');if(state.seed)throw Error('Seed recovery already enabled.');Object.assign(state,newPhraseWallet());await wallet.persist();await wallet.connect();status('Seed recovery enabled for FUTURE funding/change. Existing tokens still require your encrypted backup. Save your seed file now.');});

action('showPhrase',async()=>{if(!state?.mnemonic)throw Error('This older wallet has no BIP39 phrase. Keep its original seed file and encrypted backup; a phrase cannot be retrofitted to that seed.');if(!$('seedWarning').checked)throw Error('Confirm you will protect the recovery secret first.');$('phraseOut').value=state.mnemonic;$('phrasePanel').hidden=false;status('Write down these 12 words privately, plus the mint URL. No BIP39 passphrase is used for new wallets. Imported source funds still need their original phrase/file.');});
action('hidePhrase',async()=>{$('phraseOut').value='';$('phrasePanel').hidden=true;});

action('onchainCreate',async()=>{if(!wallet)throw Error('Unlock first.');const d=await createDeposit(wallet);showDeposit(d);status('Deposit address saved. Save an encrypted backup BEFORE sending bitcoin.');});
function showDeposit(d){const q=d.quote;const expired=q.expiry!==null&&q.expiry*1000<=Date.now();$('onchainAddress').value=expired?'Expired — do not send. Create a new address; older addresses are still checked for deposits.':q.request;$('onchainTerms').textContent='Minimum per transaction: '+(d.settings.min_amount??'not specified')+' sats · Maximum claim: '+(d.settings.max_amount??'not specified')+' sats · Confirmations: '+(d.settings.options?.confirmations??'ask mint')+' · Expiry: '+(q.expiry?new Date(q.expiry*1000).toISOString():'none specified')+'. Verify Bitcoin network in your sending wallet. Network fees are additional.';}
action('onchainClaim',async()=>{if(!wallet)throw Error('Unlock first.');status(await claimDeposit(wallet));showDeposit(state.onchain);});

let receiveReview;
function clearReceive(){receiveReview=null;$('receiveToken').value='';$('receiveClaim').hidden=true;$('receiveInfo').textContent='Unclaimed · not available to spend';}
$('receiveToken').oninput=()=>{receiveReview=null;$('receiveClaim').hidden=true;$('receiveInfo').textContent='Unclaimed · review again';};
action('receiveReview',async()=>{if(!wallet)throw Error('Unlock first.');receiveReview=null;$('receiveClaim').hidden=true;const result=inspectToken(wallet,$('receiveToken').value);receiveReview={raw:$('receiveToken').value,amount:result.amount,fee:result.fee};$('receiveInfo').textContent=`Mint: ${state.mint} · ${result.amount} sats · fee ${result.fee} sats · receive ${result.net} sats. Unclaimed.`;$('receiveClaim').hidden=false;});
action('receiveClaim',async()=>{if(!wallet||!receiveReview||receiveReview.raw!==$('receiveToken').value)throw Error('Review the token first.');const reviewed=receiveReview;receiveReview=null;$('receiveClaim').hidden=true;$('receiveInfo').textContent='Claim in progress · check Activity if interrupted';try{const message=await receiveToken(wallet,reviewed.raw,reviewed);clearReceive();status(message);}catch{if(state.pending?.kind==='receive')$('receiveToken').value='';throw Error('Receive did not complete. Check Activity for a pending claim. If none is pending, your pasted token is retained: review it again.');}});

function renderReceive(){
 const blocked=!!state?.pending||!!wallet?.persistenceBlocked;
 $('receiveReview').disabled=blocked||!wallet;
 $('receiveToken').disabled=blocked||!wallet;
 if(blocked)$('receiveClaim').hidden=true;
 if(wallet?.persistenceBlocked)$('receiveInfo').textContent='Not saved · keep this tab open and use Check pending to retry storage.';
 else if(state?.pending?.kind==='receive')$('receiveInfo').textContent='Claim pending · use Check pending. Keep your encrypted backup.';
 else if(state?.lastReceive&&!$('receiveToken').value)$('receiveInfo').textContent=`Last receipt: ${state.lastReceive.amount} sats received and saved.`;
}

function renderSetup(){
 let existing=false;try{existing=typeof localStorage!=='undefined'&&hasStoredWallet(localStorage);}catch{ $('setupHint').textContent='Browser storage is unavailable. Enable local storage before creating a wallet.';return; }
 $('setupTitle').textContent=existing?'Welcome back':'Set up your wallet';
 $('setupHint').textContent=existing?'Your encrypted wallet is on this device. Enter its password to unlock.':'Choose a mint you trust, then create a password. Test funds only.';
 $('unlock').textContent=existing?'Unlock wallet':'Create / restore wallet';
 $('password').autocomplete=existing?'current-password':'new-password';
 $('mintGuide').hidden=existing;$('mintField').hidden=existing;
 $('passwordHelp').hidden=existing;
}
action('backupGuide',async()=>{$('recoveryTools').open=true;$('recoveryTools').scrollIntoView?.({block:'start'});$('recoveryTools').querySelector?.('summary')?.focus();status('Read the backup steps. Confirm you can keep the phrase private before revealing it.');});

function renderCardStage(){
 $('cardChoose').hidden=cardStage!=='choose';$('cardBuy').hidden=cardStage!=='buy';$('cardReceive').hidden=cardStage!=='receive';
 $('walletNext').textContent=fundingReturn?'Return to waiting payment →':'Continue to review & pay →';
 $('walletReturnHint').textContent=fundingReturn?'Your payment task is waiting. Add funds, then return below; no payment will be sent automatically.':'';
}
action('cardChosen',async()=>{if(!$('cardEligible').checked)throw Error('Check eligibility, acceptance and fees first.');cardStage='buy';});
action('cardAlreadyReceived',async()=>{if(!$('cardEligible').checked)throw Error('Check eligibility, acceptance and fees first.');cardStage='receive';});
action('cardBuyBack',async()=>{cardStage='choose';});
action('cardReceiveBack',async()=>{cardStage='choose';});
action('receiptYes',async()=>{if(!checkoutAttempted)throw Error('Open the donation checkout after reconfirming your VPN first.');$('donationState').textContent='Donation receipt checked — confirmed by you, not independently verified.';});
action('receiptNotYet',async()=>{$('donationState').textContent='Donation not confirmed · check the recipient’s receipt before paying again.';});
action('receiptProblem',async()=>{$('donationState').textContent='Donation unresolved · check the recipient and card issuer. Do not automatically repeat payment or buy another card.';});

const helpHeading=document.querySelector?.('[data-page="activity"] h2');if(helpHeading)helpHeading.textContent='Cashu and privacy AI assistant';
