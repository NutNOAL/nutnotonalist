import test from 'node:test';import assert from 'node:assert/strict';
import {ask,diagnose,ENDPOINT} from '../src/ollama.js';
test('assistant never contacts endpoint without opt-in or for arbitrary text',async()=>{
 let calls=0;const fetchImpl=()=>{calls++;};
 await assert.rejects(ask({id:'cashu-basics',fetchImpl}),/Enable/);
 await assert.rejects(ask({id:'secret pasted question',enabled:true,fetchImpl}),/Choose/);assert.equal(calls,0);
});
test('assistant sends only a fixed topic id to the same-origin bridge',async()=>{
 const result=await ask({id:'cashu-basics',enabled:true,wallet:{seed:'PRIVATE'},fetchImpl:async(url,opts)=>{
  assert.equal(url,ENDPOINT+'/answer');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');assert.ok(!opts.body.includes('PRIVATE'));assert.deepEqual(JSON.parse(opts.body),{id:'cashu-basics'});
  return {ok:true,json:async()=>({answer:'A VPS explanation.'})};
 }});assert.equal(result.answer,'A VPS explanation.');
});
test('diagnostic uses the same-origin status endpoint without model prompts',async()=>{
 const result=await diagnose({fetchImpl:async(url,opts)=>{assert.equal(url,ENDPOINT+'/status');assert.equal(opts.method,'POST');assert.equal(opts.body,'{}');return {json:async()=>({status:'ready',message:'VPS assistant ready.'})};}});
 assert.equal(result.status,'ready');
});
test('assistant fails closed without fallback',async()=>{await assert.rejects(ask({id:'cashu-basics',enabled:true,fetchImpl:async()=>{throw Error('offline');}}),/unavailable/);});
