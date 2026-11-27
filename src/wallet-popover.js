// cashu.me-style wallet popover — wires the slide-up panel to the existing wallet state.
// Reads cashu-ts Amount values without implicit coercion (throws in cashu-ts v5).
const num=x=>typeof x?.toBigInt==='function'?Number(x.toBigInt()):Number(x);
// Receives getWalletCtx() that returns {state,wallet,save,total,httpsURL,sdk}.
export function initWalletPopover(getCtx){
  const $=id=>document.getElementById(id);
  // Includes the legacy key: a vault from an older build counts as an existing wallet.
  const storedWallet=()=>!!(localStorage.getItem('nutnoal')||localStorage.getItem('quiet-give-v1'));
  const pop=$('walletPopover'), panel=$('walletPanel'), chip=$('walletChip');
  if(!pop||!panel||!chip) return;

  // --- Slide carousel ---
  const SLIDES=['wpSlide0','wpSlide1','wpSlide2New','wpSlide2Recover','wpSlide3Unlock'];
  let currentSlide='wpSlide0';
  function showSlide(id){
    SLIDES.forEach(s=>{
      const el=$( s);if(el)el.hidden=s!==id;
    });
    currentSlide=id;
    // show back button on all except welcome
    const prev=$('wpSlidePrev');if(prev)prev.hidden=id==='wpSlide0';
    // dots
    const dots=$('wpSlideDots');if(dots){
      const visible=SLIDES.filter(s=>!['wpSlide2Recover','wpSlide3Unlock'].includes(s)||s===id);
      const idx=visible.indexOf(id);
      dots.innerHTML=visible.map((_,i)=>`<div class="wp-dot${i===idx?' active':''}"></div>`).join('');
    }
  }
  // back: new/recover forms return to the choice slide; choice and unlock return to welcome
  $('wpSlidePrev')?.addEventListener('click',()=>showSlide(['wpSlide2New','wpSlide2Recover'].includes(currentSlide)?'wpSlide1':'wpSlide0'));
  // welcome → slide 1 (new/recover choice)
  $('wpSlideStart')?.addEventListener('click',()=>showSlide('wpSlide1'));
  // unlock existing wallet from welcome
  $('wpGoUnlock')?.addEventListener('click',()=>showSlide('wpSlide3Unlock'));
  // choice buttons
  $('wpChooseNew')?.addEventListener('click',()=>showSlide('wpSlide2New'));
  $('wpChooseRecover')?.addEventListener('click',()=>showSlide('wpSlide2Recover'));

  // Show setup or wallet tabs based on lock state
  function renderMode(){
    const {state}=getCtx();
    const locked=!state;
    const setupPanel=panel.querySelector('[data-panel="setup"]');
    const tabs=panel.querySelector('.wp-tabs');
    if(!setupPanel||!tabs) return;
    if(locked){
      tabs.hidden=true;
      panel.querySelectorAll('[data-panel]').forEach(p=>{
        p.hidden=p.dataset.panel!=='setup';
      });
      // Reset to welcome slide, except show unlock directly if existing
      const existing=storedWallet();
      const unlockBtn=$('wpGoUnlock');if(unlockBtn)unlockBtn.hidden=!existing;
      showSlide('wpSlide0');
    } else {
      tabs.hidden=false;
      panel.querySelectorAll('[data-panel]').forEach(p=>{
        p.hidden=p.dataset.panel!==activeTab;
      });
    }
  }

  // Open / close
  function activateTab(tab){
    activeTab=tab;
    document.querySelectorAll('.wp-tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  }
  function openPop(tab){if(tab)activateTab(tab);renderMode();renderPop();pop.classList.add('open');panel.focus?.();trap();}
  function closePop(){clearSensitive();pop.classList.remove('open');chip.focus?.();}
  chip.addEventListener('click',()=>{renderPop();openPop();});
  $('wpClose').addEventListener('click',closePop);
  $('walletBackdrop').addEventListener('click',closePop);
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){closePop();}});

  // Drag to dismiss
  let startY,startTrans;
  const drag=$('.wp-drag');
  drag?.addEventListener('pointerdown',e=>{startY=e.clientY;startTrans=0;drag.setPointerCapture(e.pointerId);panel.style.transition='none';});
  drag?.addEventListener('pointermove',e=>{if(startY===undefined)return;const dy=Math.max(0,e.clientY-startY);panel.style.transform=`translateY(${dy}px)`;startTrans=dy;});
  drag?.addEventListener('pointerup',()=>{panel.style.transition='';if(startTrans>80)closePop();else panel.style.transform='';startY=undefined;});

  // Tab switching
  let activeTab='receive';
  document.querySelectorAll('.wp-tab').forEach(btn=>{
    btn.addEventListener('click',()=>{
      activateTab(btn.dataset.tab);
      panel.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==activeTab);
      $('wpStatus').textContent='';
    });
  });

  // Status helper
  function wpStatus(msg){$('wpStatus').textContent=msg;}

  let reviewEpoch=0,freshToken='';
  function invalidatePopReviews(){reviewEpoch++;popQuote=null;popOnchainQuote=null;ecashReview=null;$('wpReview').hidden=true;$('wpOnchainReview').hidden=true;$('wpEcashConfirm').hidden=true;}
  function clearSensitive(){
    invalidatePopReviews();
    for(const id of ['wpPassword','wpPasswordRecover','wpPasswordUnlock','wpRestorePhrase','password','restorePhrase','bip39Passphrase','wpReceiveToken','wpBip39Passphrase']){if($(id))$(id).value='';}
    $('wpPhraseOut').textContent='';$('wpPhrasePanel').hidden=true;$('wpPhraseWarning').checked=false;
    freshToken='';$('wpEcashToken').value='';$('wpEcashResult').hidden=true;
  }
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clearSensitive();});
  $('lock')?.addEventListener('click',()=>{clearSensitive();closePop();});
  // Render balance + mint
  function renderPop(){invalidatePopReviews();renderMode();
    const {state,wallet,total}=getCtx();
    const bal=wallet?.persistenceBlocked?'unsaved':state?total(state.proofs):null;
    $('wpAmount').textContent=bal===null?'—':bal.toLocaleString();
    $('chipSats').textContent=bal===null?'—':bal.toLocaleString();
    $('wpMint').textContent=state?.mint?'Mint: '+state.mint:'Locked';
    $('wpQuoteInfo').textContent='';$('wpReview').hidden=true;
    $('wpOnchainQuoteInfo').textContent='';$('wpOnchainReview').hidden=true;
    $('wpReceiveInfo').textContent='';$('wpReceiveClaim').hidden=true;
    $('wpEcashInfo').textContent='';renderLastSent(state);
    if($('wpRecoveryTools'))$('wpRecoveryTools').hidden=!state?.seedRecovery;
    const invoice=state?.pending?.kind==='mint'?state.pending.quote?.request:'';
    $('wpFunding').hidden=!invoice;$('wpInvoiceOut').value=invoice||'';
    $('wpWalletLink').href=invoice?'lightning:'+invoice:'';
    $('wpFund').disabled=!!state?.pending;
    $('wpPhrasePanel').hidden=true;
    $('wpPhraseWarning').checked=false;$('wpPhraseOut').textContent='';
  }

  // Also update chip balance from outside
  window._updateWalletChip=function(state,total){
    const bal=state?total(state.proofs):null;
    $('chipSats').textContent=bal===null?'—':bal.toLocaleString();
  };

  // Delegate unlock/create/restore to the main wallet form
  function wpSetupStatus(msg,elId='wpSetupStatus'){const el=$(elId);if(el)el.textContent=msg;}
  async function delegateUnlock({pwd,mint,phrase,statusId}){
    if(statusId==='wpRecoverStatus'&&!phrase?.trim()){wpSetupStatus('Enter your original recovery phrase before restoring.',statusId);return;}
    const {state:currentState}=getCtx();
    if(currentState){wpSetupStatus('Already unlocked.',statusId);return;}
    // Create/restore must never fall through to decrypting (or replacing) a wallet already saved here.
    if(statusId!=='wpUnlockStatus'&&storedWallet()){
      wpSetupStatus('A wallet is already saved in this browser. Use “Unlock wallet” with that wallet’s password. Creating or restoring another wallet requires an empty browser profile.',statusId);
      const unlockBtn=$('wpGoUnlock');if(unlockBtn)unlockBtn.hidden=false;
      return;
    }
    const mainPwd=$('password'),mainMint=$('mint'),mainPhrase=$('restorePhrase');
    if(!mainPwd){wpSetupStatus('Use the Wallet section to unlock.',statusId);return;}
    mainPwd.value=pwd||'';
    mainMint.value=mint||'';
    mainPhrase.value=phrase||'';
    $('bip39Passphrase').value=phrase?($('wpBip39Passphrase')?.value||''):'';
    wpSetupStatus('Working…',statusId);
    try{
      if($('unlock').disabled){wpSetupStatus('Another wallet operation is running. Wait for it to finish.',statusId);return;}
      await $('unlock').onclick();
      const {state}=getCtx();
      clearSensitive();
      if(state){
        if(state.seedRecovery)activateTab('backup');
        wpSetupStatus('',statusId);renderMode();renderPop();
        if(state.seedRecovery)wpStatus('Recovery is ready to scan. Save the new wallet backup and phrase, then scan below. The balance is not restored yet.');
      }else wpSetupStatus($('status').textContent||'Could not unlock — check password and mint URL.',statusId);
    }catch(error){clearSensitive();wpSetupStatus(error.message,statusId);}
  }
  $('wpUnlock')?.addEventListener('click',()=>delegateUnlock({
    pwd:$('wpPassword')?.value,
    mint:$('wpMintUrl')?.value,
    statusId:'wpSetupStatus'
  }));
  $('wpRestoreBtn')?.addEventListener('click',()=>delegateUnlock({
    pwd:$('wpPasswordRecover')?.value,
    mint:$('wpMintUrlRecover')?.value,
    phrase:$('wpRestorePhrase')?.value,
    statusId:'wpRecoverStatus'
  }));
  $('wpUnlockExisting')?.addEventListener('click',()=>delegateUnlock({
    pwd:$('wpPasswordUnlock')?.value,
    statusId:'wpUnlockStatus'
  }));

  // Receive Cashu
  let receiveReview=null;
  $('wpReceiveToken').addEventListener('input',()=>{receiveReview=null;$('wpReceiveClaim').hidden=true;$('wpReceiveInfo').textContent='';});
  $('wpReceiveReview').addEventListener('click',async()=>{
    const {state,wallet}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    try{
      const {inspectToken}=await import('./receive.js');
      const result=inspectToken(wallet,$('wpReceiveToken').value);
      receiveReview={raw:$('wpReceiveToken').value,amount:result.amount,fee:result.fee};
      $('wpReceiveInfo').textContent=`Mint: ${state.mint} · ${result.amount} sats · fee ${result.fee} sats · receive ${result.net} sats.`;
      $('wpReceiveClaim').hidden=false;wpStatus('');
    }catch(e){wpStatus('Could not review: '+e.message);}
  });
  $('wpReceiveClaim').addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet||!receiveReview||receiveReview.raw!==$('wpReceiveToken').value){wpStatus('Review the token first.');return;}
    const reviewed=receiveReview;receiveReview=null;$('wpReceiveClaim').hidden=true;
    $('wpReceiveInfo').textContent='Claiming…';
    try{
      const {receiveToken}=await import('./receive.js');
      const msg=await receiveToken(wallet,reviewed.raw,reviewed);
      $('wpReceiveToken').value='';$('wpReceiveInfo').textContent=msg;wpStatus('');renderPop();
    }catch(e){wpStatus('Receive did not complete. '+e.message);}
  });

  // Send / pay invoice
  let popQuote=null,popQuoteRevision,cardRecoveryContext,ecashReview=null;
  $('wpPayInvoice').addEventListener('input',()=>{invalidatePopReviews();popQuoteRevision=undefined;$('wpQuoteInfo').textContent='';});
  $('wpQuote').addEventListener('click',async()=>{
    const {state,wallet,total}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    try{
      popQuote=null;$('wpReview').hidden=true;
      const invoice=$('wpPayInvoice').value,epoch=++reviewEpoch,revision=getCtx().paymentReviewVersion?.();
      const q=await wallet.quote(invoice);
      if(epoch!==reviewEpoch||revision!==getCtx().paymentReviewVersion?.()||wallet!==getCtx().wallet||invoice!==$('wpPayInvoice').value)throw Error('Payment review changed. Request a fresh quote.');
      const selected=wallet.sdk.selectProofsToSend(state.proofs,num(q.amount)+num(q.fee_reserve),true);
      const inputFee=wallet.sdk.getFeesForProofs(selected.send);
      popQuote=q;popQuoteRevision=revision;
      $('wpQuoteInfo').textContent=`Invoice: ${invoice} · Amount: ${q.amount} sats · Lightning fee reserve: ${q.fee_reserve} sats · Mint input fee: ${inputFee} sats. Available: ${total(state.proofs)} sats.`;
      $('wpReview').hidden=false;wpStatus('');
    }catch(e){wpStatus('Could not quote: '+e.message);}
  });
  $('wpPay').addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet||!popQuote){wpStatus('Request a fresh quote first.');return;}
    const epoch=reviewEpoch,invoice=$('wpPayInvoice').value;const q=popQuote,quoteRevision=popQuoteRevision;popQuote=null;popQuoteRevision=undefined;$('wpReview').hidden=true;
    wpStatus('Checking connection before payment…');
    try{
      const purpose=getCtx().paymentPurpose?.()||'donation';
      const authorize=getCtx().authorizePayment;
      if(typeof authorize!=='function')throw Error('Payment authorization is unavailable. Close and reopen the wallet.');
      await authorize({purpose,quoteRevision});
      if(epoch!==reviewEpoch||quoteRevision!==getCtx().paymentReviewVersion?.()||wallet!==getCtx().wallet||invoice!==$('wpPayInvoice').value)throw Error('Payment review changed. Request a fresh quote.');
      wpStatus('Sending payment…');
      const cardRevision=getCtx().cardFlowRevision?.();
      if(purpose==='card')cardRecoveryContext={wallet,cardRevision};
      const result=await wallet.pay(q,purpose);
      getCtx().paymentComplete?.({purpose,result,cardRevision});
      wpStatus(result);renderPop();
    }catch(e){wpStatus('Payment did not complete. '+e.message);}
  });
  let popOnchainQuote=null,onchainRevision;
  function clearOnchainQuote(){reviewEpoch++;popOnchainQuote=null;$('wpOnchainReview').hidden=true;$('wpOnchainQuoteInfo').textContent='';}
  function setSendMethod(method=$('wpSendMethod').value){
    invalidatePopReviews();if(!['lightning','onchain','ecash'].includes(method))method='lightning';
    $('wpSendMethod').value=method;
    $('wpLightningSend').hidden=method!=='lightning';$('wpOnchainSend').hidden=method!=='onchain';$('wpEcashSend').hidden=method!=='ecash';
    if(method!=='lightning'){popQuote=null;popQuoteRevision=undefined;$('wpReview').hidden=true;$('wpQuoteInfo').textContent='';}
    if(method!=='onchain')clearOnchainQuote();
    if(method==='ecash')renderLastSent(getCtx().state);
  }
  $('wpSendMethod').addEventListener('change',()=>setSendMethod());
  $('wpOnchainAddress').addEventListener('input',clearOnchainQuote);
  $('wpOnchainAmount').addEventListener('input',clearOnchainQuote);
  $('wpOnchainQuote').addEventListener('click',async()=>{
    const {state,wallet,total}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    try{
      clearOnchainQuote();
      const address=$('wpOnchainAddress').value,amount=$('wpOnchainAmount').value,epoch=reviewEpoch,revision=getCtx().paymentReviewVersion?.();
      const q=await wallet.quoteOnchain(address,Number(amount));
      if(epoch!==reviewEpoch||revision!==getCtx().paymentReviewVersion?.()||wallet!==getCtx().wallet||address!==$('wpOnchainAddress').value||amount!==$('wpOnchainAmount').value)throw Error('Payment review changed. Request a fresh quote.');
      onchainRevision=revision;
      const fee=$('wpOnchainFee');fee.replaceChildren();
      const options=q.fee_options;
      if(options.length>1){const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Choose fee and confirmation option';fee.append(placeholder);}
      for(const option of options){const choice=document.createElement('option');choice.value=String(option.fee_index);choice.textContent=`${option.fee_reserve} sats · about ${option.estimated_blocks} blocks`;fee.append(choice);}
      const selected=(options.length===1?options[0]:null);
      if(selected)fee.value=String(selected.fee_index);
      popOnchainQuote=q;$('wpOnchainPay').disabled=fee.value==='';
      const available=total(state.proofs);
      $('wpOnchainQuoteInfo').textContent=`Address: ${q.request} · Amount: ${q.amount} sats. Choose the mint’s fee and confirmation option below. Available: ${available} sats.`;
      $('wpOnchainReview').hidden=false;wpStatus('');
    }catch(e){wpStatus('Could not get an on-chain quote: '+e.message);}
  });
  $('wpOnchainFee').addEventListener('change',()=>{$('wpOnchainPay').disabled=$('wpOnchainFee').value==='';});
  $('wpOnchainPay').addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet||!popOnchainQuote){wpStatus('Get a fresh on-chain quote first.');return;}
    const feeIndex=Number($('wpOnchainFee').value);
    if($('wpOnchainFee').value===''||!Number.isInteger(feeIndex)||!popOnchainQuote.fee_options.some(o=>o.fee_index===feeIndex)){wpStatus('Choose a fee and confirmation option.');return;}
    const quote=popOnchainQuote,quoteRevision=onchainRevision;clearOnchainQuote();const epoch=reviewEpoch;
    try{
      const authorize=getCtx().authorizePayment;
      if(typeof authorize!=='function')throw Error('Payment authorization is unavailable.');
      await authorize({purpose:getCtx().paymentPurpose?.()||'donation',quoteRevision});
      if(epoch!==reviewEpoch||quoteRevision!==getCtx().paymentReviewVersion?.()||wallet!==getCtx().wallet)throw Error('Payment review changed. Request a fresh quote.');
      wpStatus('Sending Bitcoin payment…');const result=await wallet.payOnchain(quote,feeIndex);wpStatus(result);renderPop();}
    catch(e){wpStatus('Bitcoin payment did not complete. '+e.message);}
  });

  // Send ecash: review exact cost, then create a bearer token from the balance.
  // The bearer token is shown only right after creation or on explicit request,
  // never re-rendered every time the popover opens. It stays in the encrypted vault.
  // Every created token is kept (newest first); wallets saved before the list existed only have lastSent.
  const createdTokens=state=>Array.isArray(state?.sentTokens)?state.sentTokens:state?.lastSent?.token?[state.lastSent]:[];
  function renderLastSent(state){const token=freshToken;$('wpEcashToken').value=token;$('wpEcashResult').hidden=!token;
    const tokens=createdTokens(state),list=$('wpEcashSentList');
    if(list){list.replaceChildren();list.hidden=!(token&&tokens.length>1);
      if(!list.hidden){tokens.forEach((t,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=`${t.amount} sats · created ${String(t.createdAt??'earlier').slice(0,16).replace('T',' ')}`;list.append(o);});list.value=String(Math.max(0,tokens.findIndex(t=>t.token===token)));}}
    const show=$('wpEcashShowLast');if(show){show.hidden=!!token||!tokens.length;show.textContent=tokens.length>1?`Show created tokens (${tokens.length})`:'Show last created token';}
    const check=$('wpEcashCheckClaimed');if(check)check.hidden=!tokens.length;}
  $('wpEcashShowLast')?.addEventListener('click',()=>{const {state}=getCtx();freshToken=createdTokens(state)[0]?.token||'';renderLastSent(state);});
  $('wpEcashSentList')?.addEventListener('change',()=>{const {state}=getCtx();freshToken=createdTokens(state)[Number($('wpEcashSentList').value)]?.token||'';renderLastSent(state);});
  $('wpEcashCheckClaimed')?.addEventListener('click',async()=>{
    const {wallet}=getCtx();if(!wallet){wpStatus('Unlock your wallet first.');return;}
    wpStatus('Checking created tokens with the mint…');
    try{const {checkSentTokens}=await import('./send-ecash.js');const msg=await checkSentTokens(wallet);freshToken='';renderPop();wpStatus(msg);}
    catch(e){wpStatus('Could not check tokens. '+e.message);}
  });
  $('wpEcashAmount').addEventListener('input',()=>{ecashReview=null;$('wpEcashConfirm').hidden=true;$('wpEcashInfo').textContent='';});
  $('wpEcashReview').addEventListener('click',async()=>{
    const {state,wallet,total}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    try{
      ecashReview=null;$('wpEcashConfirm').hidden=true;
      const raw=$('wpEcashAmount').value,epoch=++reviewEpoch;
      const {reviewEcashSend}=await import('./send-ecash.js');
      const r=await reviewEcashSend(wallet,Number(raw));
      if(epoch!==reviewEpoch||wallet!==getCtx().wallet||raw!==$('wpEcashAmount').value)throw Error('Review changed. Review again.');
      ecashReview=r;
      $('wpEcashInfo').textContent=`Token for ${r.amount} sats · recipient's claim fee covered: ${r.receiverFee} sats · mint swap fee: ${r.swapFee} sats · total from balance: ${r.cost} sats. Available: ${total(state.proofs)} sats.`;
      $('wpEcashConfirm').hidden=false;wpStatus('');
    }catch(e){wpStatus('Could not review: '+e.message);}
  });
  $('wpEcashCreate').addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet||!ecashReview){wpStatus('Review the token first.');return;}
    const reviewed=ecashReview;ecashReview=null;$('wpEcashConfirm').hidden=true;
    wpStatus('Creating ecash token…');
    try{
      const {sendEcash}=await import('./send-ecash.js');
      const msg=await sendEcash(wallet,reviewed.amount,reviewed);
      freshToken=getCtx().state?.lastSent?.token||'';
      $('wpEcashAmount').value='';renderPop();wpStatus(msg);
    }catch(e){wpStatus('Ecash token not created. '+e.message);renderPop();}
  });
  $('wpEcashCopy').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText($('wpEcashToken').value);wpStatus('Token copied. Send it only to the recipient.');}
    catch{$('wpEcashToken').select();wpStatus('Copy blocked by the browser: the token is selected, copy it manually.');}
  });


  // Fund via Lightning
  $('wpFund').addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    try{
      const invoice=await wallet.fund(Number($('wpAmount2').value));
      $('wpInvoiceOut').value=invoice;$('wpWalletLink').href='lightning:'+invoice;
      $('wpFunding').hidden=false;wpStatus('Pay this invoice from another wallet, then select Check payment to collect your funds.');
    }catch(e){wpStatus('Could not create invoice: '+e.message);}
  });
  $('wpCopy').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText($('wpInvoiceOut').value);wpStatus('Invoice copied.');}
    catch{wpStatus('Copy failed — select the text manually.');}
  });
  $('wpCheck').addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    try{const purpose=wallet.state?.pending?.purpose,finishingSend=wallet.state?.pending?.kind==='send';const result=await wallet.recover();if(finishingSend&&!wallet.state?.pending)freshToken=wallet.state?.lastSent?.token||'';getCtx().paymentComplete?.({purpose,result,cardRevision:cardRecoveryContext?.wallet===wallet?cardRecoveryContext.cardRevision:undefined});wpStatus(result);renderPop();}catch(e){wpStatus(e.message);}
  });

  // An unpaid funding invoice must not lock the wallet: cancel it after the mint confirms it is unpaid (if paid, it is collected instead).
  $('wpCancelFunding')?.addEventListener('click',async()=>{
    const {wallet}=getCtx();
    if(!wallet){wpStatus('Unlock your wallet first.');return;}
    if(!globalThis.confirm?.('Cancel this funding invoice? Only cancel if you will NOT pay it: a payment made after cancelling would not reach this wallet.'))return;
    try{const result=await wallet.discardFunding();wpStatus(result);renderPop();}catch(e){wpStatus('Invoice not cancelled. '+e.message);}
  });

  // Keep pending-payment recovery reachable from Send without leaving the wallet.
  $('wpCheckPayment')?.addEventListener('click',()=>$('wpCheck').click());

  // Backup
  $('wpBackup').addEventListener('click',async()=>{
    const {state,save}=getCtx();
    if(!state){wpStatus('Unlock your wallet first.');return;}
    try{
      await save();
      const url=URL.createObjectURL(new Blob([localStorage.getItem('nutnoal')],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='NutNOAL-encrypted-backup.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);wpStatus('Backup downloaded. Keep it and its password safe.');
    }catch(e){wpStatus('Backup failed: '+e.message);}
  });
  $('wpShowPhrase').addEventListener('click',async()=>{
    const {state}=getCtx();
    if(!state?.mnemonic){wpStatus('This wallet has no BIP39 phrase. Use encrypted backup + seed file instead.');return;}
    if(!$('wpPhraseWarning').checked){wpStatus('Confirm you will store these privately first.');return;}
    $('wpPhraseOut').textContent=state.mnemonic;$('wpPhrasePanel').hidden=false;wpStatus('');
  });
  $('wpHidePhrase').addEventListener('click',()=>{$('wpPhraseOut').textContent='';$('wpPhrasePanel').hidden=true;$('wpPhraseWarning').checked=false;});
  $('wpScanRecovery')?.addEventListener('click',async()=>{
    if(!$('wpRecoveryBackedUp').checked){wpStatus('Keep your original recovery phrase and save the new wallet phrase and encrypted backup before scanning.');return;}
    if($('scanSeed').disabled){wpStatus('Wait for the current operation to finish.');return;}
    $('recoveryBackedUp').checked=true;
    await $('scanSeed').onclick();
    renderPop();wpStatus($('status').textContent);
  });
  $('wpPauseRecovery')?.addEventListener('click',()=>{$('stopRecovery').onclick();wpStatus('Pausing after the current batch is saved…');});
  $('wpRestoreWallet')?.addEventListener('click',()=>{
    const {state}=getCtx();
    if(state||storedWallet()){
      wpStatus('Restore needs an empty browser profile so it cannot overwrite this wallet. Open NutNOAL in a fresh profile, then choose Restore.');
      return;
    }
    activateTab('receive');
    renderMode();
    showSlide('wpSlide2Recover');
    $('wpRestorePhrase')?.focus();
  });

  // Focus trap
  function trap(){
    const focusable=panel.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])');
    if(!focusable.length) return;
    const first=focusable[0],last=focusable[focusable.length-1];
    panel.addEventListener('keydown',function trapper(e){
      if(e.key!=='Tab') return;
      if(e.shiftKey){if(document.activeElement===first){e.preventDefault();last.focus();}}
      else{if(document.activeElement===last){e.preventDefault();first.focus();}}
    },{once:false});
  }

  window._selectWalletSendMethod=setSendMethod;
  return {renderPop,closePop,openPop,setSendMethod,clearSensitive};
}
