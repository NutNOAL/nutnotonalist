import {checkPaymentOptions,checkPaymentOptionsViaVps,checkPaymentCheckerConnection,summary} from './payment-check.js';
const el=id=>document.getElementById(id);
let pending;
function clear(){pending?.abort();pending=undefined;el('paymentCheckResult').textContent='';el('paymentCheckEvidence').replaceChildren();el('paymentCheck').disabled=false;el('paymentCheckVps').disabled=false;}
function apply(result){
 el('paymentCheckResult').textContent=summary(result)+' Evidence only — choose the route yourself and confirm at checkout.';
 const items=result.evidence.map(item=>{const li=document.createElement('li');li.textContent=item.type+': '+item.text;return li;});el('paymentCheckEvidence').replaceChildren(...items);
}
async function runCheck({button,checking,check}){
 clear();const controller=new AbortController();pending=controller;button.disabled=true;el('paymentCheckResult').textContent=checking;
 try{const result=await check({signal:controller.signal});if(pending===controller)apply(result);}
 catch(error){if(pending===controller)el('paymentCheckResult').textContent=error.message;}
 finally{if(pending===controller){pending=undefined;button.disabled=false;}}
}
el('paymentCheck').onclick=()=>runCheck({button:el('paymentCheck'),checking:'Checking the public page from this computer…',check:args=>checkPaymentOptions({url:el('recipient').value,confirmed:el('paymentCheckConsent').checked,...args})});
el('paymentCheckVps').onclick=()=>runCheck({button:el('paymentCheckVps'),checking:'Checking the public page through NutNOAL’s VPS…',check:args=>checkPaymentOptionsViaVps({url:el('recipient').value,confirmed:el('paymentCheckVpsConsent').checked,...args})});
el('paymentCheckCancel').onclick=clear;
el('recipient').addEventListener('input',clear);
el('paymentCheckTest').onclick=async()=>{
 const button=el('paymentCheckTest');button.disabled=true;el('paymentCheckConnection').textContent='Testing local checker…';
 try{const result=await checkPaymentCheckerConnection();el('paymentCheckConnection').textContent=result.message;}
 finally{button.disabled=false;}
};
