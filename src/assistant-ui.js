import {KNOWLEDGE} from './knowledge.js';
import {ask,diagnose} from './ollama.js';
const el=id=>document.getElementById(id);
let pending;
for(const entry of KNOWLEDGE){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.topic+' · '+entry.id.replaceAll('-',' ');el('assistantTopic').append(option);}
const customOption=document.createElement('option');customOption.value='custom';customOption.textContent='Ask my own question';el('assistantTopic').append(customOption);
function clear(){pending?.abort();pending=undefined;el('assistantAnswer').textContent='';el('assistantAsk').disabled=false;}
function showSource(){clear();el('assistantQuestionField').hidden=el('assistantTopic').value!=='custom';el('assistantSource').textContent=KNOWLEDGE.find(x=>x.id===el('assistantTopic').value)?.text||'';}
el('assistantTopic').onchange=showSource;
el('assistantEnabled').onchange=clear;
el('assistantCancel').onclick=clear;
el('assistantTest').onclick=async()=>{
 el('assistantTest').disabled=true;el('assistantTestStatus').textContent='Checking VPS assistant…';
 try{const result=await diagnose();el('assistantTestStatus').textContent=result.message;}
 catch{el('assistantTestStatus').textContent='Local check did not complete. Try again.';}
 finally{el('assistantTest').disabled=false;}
};
el('assistantAsk').onclick=async()=>{
 clear();const controller=new AbortController();pending=controller;el('assistantAsk').disabled=true;
 el('assistantAnswer').textContent='Asking VPS assistant…';
 try{const result=await ask({...(el('assistantTopic').value==='custom'?{question:el('assistantQuestion').value}:{id:el('assistantTopic').value}),enabled:el('assistantEnabled').checked,signal:controller.signal});if(pending===controller)el('assistantAnswer').textContent=result.answer;}
 catch(error){if(pending===controller)el('assistantAnswer').textContent=error.message;}
 finally{if(pending===controller){pending=undefined;el('assistantAsk').disabled=false;}}
};
showSource();
