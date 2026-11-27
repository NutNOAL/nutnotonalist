// Read-only client for the VPS-local assistant. Only the selected topic or explicitly submitted question leaves the browser.
import {KNOWLEDGE} from './knowledge.js';
export const ENDPOINT='/api/assistant';
export async function diagnose({fetchImpl=globalThis.fetch,signal}={}){
 const timeout=AbortSignal.timeout(10000);const requestSignal=signal?AbortSignal.any([signal,timeout]):timeout;let response;
 try{response=await fetchImpl(ENDPOINT+'/status',{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},signal:requestSignal,body:'{}'});}catch{return {status:'unavailable',message:'VPS assistant unavailable. Try again later.'};}
 let data;try{data=await response.json();}catch{return {status:'invalid',message:'VPS assistant returned an invalid response.'};}
 return {status:typeof data?.status==='string'?data.status:'invalid',message:typeof data?.message==='string'?data.message:'VPS assistant returned an invalid response.'};
}
export async function ask({id,question,enabled=false,fetchImpl=globalThis.fetch,signal}){
 if(!enabled)throw Error('Enable the VPS assistant for this tab first.');
 const custom=question!==undefined;
 if(custom&&(typeof question!=='string'||!question.trim()||question.length>1000))throw Error('Enter a question of 1–1,000 characters.');
 if(!custom&&!KNOWLEDGE.some(entry=>entry.id===id))throw Error('Choose a question from the list.');
 const timeout=AbortSignal.timeout(180000);const requestSignal=signal?AbortSignal.any([signal,timeout]):timeout;let response;
 try{response=await fetchImpl(ENDPOINT+'/answer',{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},signal:requestSignal,body:JSON.stringify(custom?{question:question.trim()}:{id})});}catch{throw Error('VPS assistant unavailable. Read the reference note below.');}
 let data;try{data=await response.json();}catch{throw Error('Invalid VPS assistant response.');}
 if(!response.ok||typeof data?.error==='string')throw Error(data?.error||'VPS assistant unavailable.');
 if(typeof data?.answer!=='string'||!data.answer.trim())throw Error('Incomplete VPS assistant response.');
 return {answer:data.answer.slice(0,2000),source:KNOWLEDGE.find(entry=>entry.id===id)};
}
