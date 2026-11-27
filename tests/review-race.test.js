import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
import {requireConnection} from '../src/connection.js';
test('late quote response cannot restore review after visibility invalidation',async()=>{
 const elements=new Map(),listeners={};
 const get=id=>{if(!elements.has(id))elements.set(id,{value:({vpn:'on',location:'skip',purpose:'donation',method:'unknown'})[id]||'',hidden:true,checked:true,textContent:'',addEventListener(){}});return elements.get(id);};
 let resolve;const quote=new Promise(r=>resolve=r);
 const context=vm.createContext({requireConnection,initWalletPopover:()=>{},document:{getElementById:get,querySelectorAll:()=>[],addEventListener:(event,fn)=>listeners[event]=fn,visibilityState:'visible'},window:{addEventListener(){}},navigator:{},location:{hash:'#payment'},MutationObserver:class{observe(){}},total:()=>0});
 vm.runInContext(fs.readFileSync('src/app.js','utf8').replace(/^import .*;\n/gm,''),context);
 context.fakeWallet={quote:()=>quote};vm.runInContext('wallet=fakeWallet;',context);
 get('payInvoice').value='lnbc80test';const pending=get('quote').onclick();
 context.document.visibilityState='hidden';listeners.visibilitychange();
 resolve({quote:'q',amount:80,fee_reserve:1});await pending;
 assert.equal(get('review').hidden,true);assert.match(get('status').textContent,/review changed/);assert.equal(get('vpn').value,'');
 assert.equal(vm.runInContext('paymentQuote',context),null);
});
test('a status message is cleared when the flow moves to another step, not when the same step re-renders',()=>{
 const elements=new Map(),listeners={},winListeners={};
 const get=id=>{if(!elements.has(id))elements.set(id,{value:({vpn:'on',location:'skip',purpose:'donation',method:'card'})[id]||'',hidden:true,checked:true,textContent:'',addEventListener(){}});return elements.get(id);};
 const location={hash:'#connection'};
 const context=vm.createContext({requireConnection,initWalletPopover:()=>{},document:{getElementById:get,querySelectorAll:()=>[],addEventListener:(event,fn)=>listeners[event]=fn,visibilityState:'visible'},window:{addEventListener:(event,fn)=>winListeners[event]=fn},navigator:{},location,MutationObserver:class{observe(){}},total:()=>0});
 vm.runInContext(fs.readFileSync('src/app.js','utf8').replace(/^import .*;\n/gm,''),context);
 vm.runInContext("status('Card marked usable by you.');navigate('recipient');",context);
 assert.equal(get('status').textContent,'');
 // A message set right after navigating survives the browser's later hashchange for the same step.
 vm.runInContext("navigate('payment');status('Card marked usable by you. Confirm VPN, then finish checkout on the donation site.');",context);
 winListeners.hashchange();assert.match(get('status').textContent,/Card marked usable/);
 // Moving on (button or browser back/forward) clears it.
 location.hash='#method';winListeners.hashchange();assert.equal(get('status').textContent,'');
});
