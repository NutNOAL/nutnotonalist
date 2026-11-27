import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmCardConnection} from '../src/connection.js';
test('card purchase and donation require separate fresh answers, cancellation stops action',()=>{
 const prompts=[];
 confirmCardConnection('purchase',text=>{prompts.push(text);return true;});
 assert.throws(()=>confirmCardConnection('donation',text=>{prompts.push(text);return false;}),/Paused/);
 assert.equal(prompts.length,2);
 assert.match(prompts[0],/Before buying/);assert.match(prompts[1],/Before paying the donation/);
 assert.match(prompts[1],/not automatic detection/);
});
