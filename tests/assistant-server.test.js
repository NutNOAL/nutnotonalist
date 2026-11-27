import test from 'node:test';import assert from 'node:assert/strict';
import {answerAssistant,assistantStatus,MODEL} from '../src/assistant-server.js';
test('VPS bridge accepts only a known topic and sends no caller data to Ollama',async()=>{
 const result=await answerAssistant({id:'cashu-basics',wallet:{seed:'PRIVATE'},fetchImpl:async(url,opts)=>{
  assert.equal(url,'http://127.0.0.1:11434/api/generate');assert.equal(JSON.parse(opts.body).model,MODEL);assert.ok(!opts.body.includes('PRIVATE'));
  return {ok:true,json:async()=>({done:true,response:'Grounded explanation.'})};
 }});assert.equal(result.answer,'Grounded explanation.');
});
test('VPS bridge rejects unknown topics and reports local model readiness',async()=>{
 await assert.rejects(answerAssistant({id:'PRIVATE'}),error=>error.status===400);
 const status=await assistantStatus({fetchImpl:async()=>({ok:true,json:async()=>({models:[{name:MODEL}]})})});assert.equal(status.status,'ready');
});
test('custom questions reach local model without attached wallet context',async()=>{
 const result=await answerAssistant({question:'What is a mint?',wallet:{seed:'PRIVATE'},fetchImpl:async(url,opts)=>{
  const body=JSON.parse(opts.body);assert.ok(body.prompt.endsWith('User question:\nWhat is a mint?'));assert.ok(body.prompt.includes('Reference notes:'));assert.ok(!opts.body.includes('PRIVATE'));
  return {ok:true,json:async()=>({done:true,response:'A mint issues ecash.'})};
 }});assert.equal(result.answer,'A mint issues ecash.');
 await assert.rejects(answerAssistant({question:' '}),error=>error.status===400);
 await assert.rejects(answerAssistant({question:'a'.repeat(1001)}),error=>error.status===400);
});
