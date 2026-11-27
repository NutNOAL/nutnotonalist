import {KNOWLEDGE} from './knowledge.js';
import {ask,diagnose} from './ollama.js';
const el=id=>document.getElementById(id);
const askButtons=['assistantAsk'];
let pending;
for(const entry of KNOWLEDGE){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.topic+' · '+entry.id.replaceAll('-',' ');el('assistantTopic').append(option);}
function clear(){pending?.abort();pending=undefined;el('assistantAnswer').textContent='';for(const id of askButtons)el(id).disabled=false;}
function showSource(){clear();el('assistantSource').textContent=KNOWLEDGE.find(x=>x.id===el('assistantTopic').value)?.text||'';}
el('assistantTopic').onchange=showSource;
el('assistantEnabled').onchange=clear;
// Cancel / clear also empties the question; asking keeps it.
el('assistantCancel').onclick=()=>{clear();el('assistantQuestion').value='';};
el('assistantTest').onclick=async()=>{
 el('assistantTest').disabled=true;el('assistantTestStatus').textContent='Checking VPS assistant…';
 try{const result=await diagnose();el('assistantTestStatus').textContent=result.message;}
 catch{el('assistantTestStatus').textContent='Local check did not complete. Try again.';}
 finally{el('assistantTest').disabled=false;}
};
async function run(request){
 clear();const controller=new AbortController();pending=controller;for(const id of askButtons)el(id).disabled=true;
 el('assistantAnswer').textContent='Asking VPS assistant…';
 try{const result=await ask({...request,enabled:el('assistantEnabled').checked,signal:controller.signal});if(pending===controller)el('assistantAnswer').textContent=result.answer;}
 catch(error){if(pending===controller)el('assistantAnswer').textContent=error.message;}
 finally{if(pending===controller){pending=undefined;for(const id of askButtons)el(id).disabled=false;}}
}
el('assistantAsk').onclick=()=>run({question:el('assistantQuestion').value});
showSource();
