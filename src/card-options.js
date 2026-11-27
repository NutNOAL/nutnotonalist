const $=id=>document.getElementById(id);
const status=message=>{$('cardOptionsStatus').textContent=message;};
function httpsURL(raw){const url=new URL(raw);if(url.protocol!=='https:')throw Error('Use an HTTPS provider URL.');return url.href;}
function notify(data){
 if(!window.opener||window.opener.closed){status('Return to the original NutNOAL tab to continue.');return false;}
 window.opener.postMessage({type:'nutnoal-card-option',...data},location.origin);return true;
}
for(const button of document.querySelectorAll('.chooseListedProvider'))button.onclick=()=>{
 $('providerUrl').value=button.dataset.provider;$('providerChecks').focus();status('Provider selected. Review its official terms, then confirm the checks below.');
};
$('openProvider').onclick=()=>{
 try{
  if(!$('providerChecks').checked)throw Error('Confirm eligibility, fees, and card acceptance first.');
  const url=httpsURL($('providerUrl').value);sessionStorage.setItem('nutnoal-card-provider',url);
  notify({kind:'provider',url,eligible:true});window.open(url,'_blank','noopener,noreferrer');status('Provider saved in NutNOAL and opened in a new tab.');
 }catch(error){status(error.message);}
};
$('providerInvoice').onclick=()=>{
 const url=sessionStorage.getItem('nutnoal-card-provider');
 if(!url){status('Save a provider first.');return;}
 if(notify({kind:'invoice'}))status('Wallet opened in the original NutNOAL tab. Enter the provider’s invoice there.');
};
$('existingCard').onclick=()=>{
 if(!$('existingChecks').checked){status('Confirm the card is usable, eligible, and accepted first.');return;}
 if(notify({kind:'existing',eligible:true}))status('Donation checkout is ready in the original NutNOAL tab.');
};
