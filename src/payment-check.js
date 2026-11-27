// Browser client for the optional local-only page checker. No wallet imports.
export const COMPANION_ENDPOINT='http://127.0.0.1:11435/v1/check-payment-options';
export const COMPANION_STATUS_ENDPOINT='http://127.0.0.1:11435/v1/status';
export const VPS_PAYMENT_CHECK_ENDPOINT='/api/payment-check';

function confirmedHttpsUrl(url,confirmed,message){
  if(!confirmed)throw Error(message);
  let parsed;
  try{parsed=new URL(url);}catch{throw Error('Enter a valid donation URL first.');}
  if(parsed.protocol!=='https:')throw Error('Use an HTTPS donation URL.');
  return parsed;
}

function validResult(data,label){
  if(!data||typeof data!=='object'||typeof data.checkedUrl!=='string'||!data.options||typeof data.options!=='object'||!Array.isArray(data.evidence))throw Error('Invalid '+label+' response.');
  for(const name of ['lightning','bitcoin','card'])if(typeof data.options[name]!=='boolean')throw Error('Invalid payment-option result.');
  return data;
}

// This request deliberately carries no donation URL or user data. A browser cannot
// distinguish a stopped loopback service from a CORS refusal, so the UI gives the
// actionable setup condition for both cases.
export async function checkPaymentCheckerConnection({fetchImpl=globalThis.fetch,signal}={}){
  const timeout=new AbortController();
  const timer=setTimeout(()=>timeout.abort(),5_000);
  const abort=()=>timeout.abort();
  signal?.addEventListener('abort',abort,{once:true});
  try{
    let response;
    try{response=await fetchImpl(COMPANION_STATUS_ENDPOINT,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:timeout.signal});}
    catch{return {status:'unavailable',message:'Local checker unavailable from this browser. Start the companion on this computer with this app’s exact URL.'};}
    if(!response.ok)return {status:'unavailable',message:'Local checker returned HTTP '+response.status+'. Restart it on this computer with this app’s exact URL.'};
    let body;try{body=await response.json();}catch{return {status:'invalid',message:'Local checker returned an invalid status response.'};}
    if(body?.status!=='ready')return {status:'invalid',message:'Local checker returned an invalid status response.'};
    return {status:'ready',message:'Local checker ready on this computer.'};
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

export async function checkPaymentOptions({url,confirmed=false,fetchImpl=globalThis.fetch,signal}){
  const parsed=confirmedHttpsUrl(url,confirmed,'Confirm that the local checker may fetch this public donation URL.');
  let response;
  try{
    response=await fetchImpl(COMPANION_ENDPOINT,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({url:parsed.href})});
  }catch{throw Error('Local checker unavailable. Start the companion on this computer; no cloud fallback was used.');}
  if(!response.ok)throw Error('Local checker returned HTTP '+response.status+'. It did not use a cloud proxy.');
  return validResult(await response.json(),'local checker');
}

// This is intentionally separate from the local companion. It exists only for
// visitors who explicitly accept that the VPS will receive their public URL.
export async function checkPaymentOptionsViaVps({url,confirmed=false,fetchImpl=globalThis.fetch,signal}){
  const parsed=confirmedHttpsUrl(url,confirmed,'Confirm that NutNOAL may send this public donation URL to its VPS.');
  let response;
  try{response=await fetchImpl(VPS_PAYMENT_CHECK_ENDPOINT,{method:'POST',credentials:'same-origin',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({url:parsed.href})});}
  catch{throw Error('VPS payment checker unavailable. Your URL may not have been checked.');}
  let data;
  try{data=await response.json();}catch{throw Error('VPS payment checker returned an invalid response.');}
  if(!response.ok)throw Error(data?.error||'VPS payment checker returned HTTP '+response.status+'.');
  return validResult(data,'VPS payment checker');
}

export function summary(result){
  const found=[];
  if(result.options.lightning)found.push('Lightning');
  if(result.options.bitcoin)found.push('Bitcoin');
  if(result.options.card)found.push('Card');
  return found.length?'Found: '+found.join(' · ')+'.':'No supported payment labels found.';
}
