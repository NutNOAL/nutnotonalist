import test from 'node:test';import assert from 'node:assert/strict';
import {requireConnection} from '../src/connection.js';
test('donation and card payments require explicit connection confirmation',()=>{
 for(const purpose of ['donation','card'])for(const vpn of ['', 'off','unsure','none'])assert.throws(()=>requireConnection({purpose,vpn,location:'skip',eligible:true}),/VPN/);
});
test('requested location switch must be completed or explicitly skipped',()=>{
 for(const purpose of ['donation','card']){
 assert.throws(()=>requireConnection({purpose,vpn:'on',location:'change',eligible:true}),/location/);
 for(const location of ['skip','done'])assert.doesNotThrow(()=>requireConnection({purpose,vpn:'on',location,eligible:true}));
 }
});
test('VPN bootstrap purchase remains available; invalid purposes fail closed',()=>{
 assert.doesNotThrow(()=>requireConnection({purpose:'vpn',vpn:'off',location:'change'}));
 assert.throws(()=>requireConnection({purpose:'other',vpn:'on',location:'done'}));
 assert.throws(()=>requireConnection({purpose:'card',vpn:'on',location:'done',eligible:false}),/eligibility/);
});
