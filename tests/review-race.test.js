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
