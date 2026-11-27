import test from 'node:test';import assert from 'node:assert/strict';
import {checkIP,compareIP} from '../src/ip-check.js';
test('IP lookup omits credentials and referrer and retains only display fields',async()=>{
 const r=await checkIP(async(url,options)=>{assert.equal(url,'https://ipapi.co/json/');assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.redirect,'error');return {ok:true,json:async()=>({ip:'203.0.113.1',country_name:'Example',latitude:42})};});
 assert.equal(r.ip,'203.0.113.1');assert.equal(r.latitude,undefined);
});
test('failed and malformed checks never produce successful readings',async()=>{
 await assert.rejects(checkIP(async()=>({ok:false})),/unverified/);
 await assert.rejects(checkIP(async()=>({ok:true,json:async()=>({error:true})})),/unverified/);
});
test('comparison is descriptive, not VPN verification',()=>{
 const a={ip:'203.0.113.1',country:'A'};assert.match(compareIP(null,a),/First reading/);
 assert.match(compareIP(a,a),/IP unchanged/);
 assert.match(compareIP(a,{ip:'203.0.113.2',country:'B'}),/IP changed.*country changed.*Neither result proves/);
});
