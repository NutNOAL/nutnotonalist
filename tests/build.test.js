import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
test('static build links the complete native module graph and pins import-map CSP',async()=>{
 execFileSync(process.execPath,['scripts/build.js']);
 const html=await fs.readFile('dist/index.html','utf8');
 for(const name of ['assistant-server.js','ollama-transport.js','http-server.js','server-security.js','ollama-bridge.js'])await assert.rejects(fs.access('dist/src/'+name));
 const raw=html.match(/<script type="importmap">(.*?)<\/script>/)[1];
 assert(html.includes("'sha256-"+createHash('sha256').update(raw).digest('base64')+"'"));
 const {imports}=JSON.parse(raw);assert.equal(Object.keys(imports).length,12);
 // Node's native ESM parser/linker verifies imports and export names without executing wallet code.
 const checker=`import vm from 'node:vm';import fs from 'node:fs/promises';
 const imports=${JSON.stringify(imports)};const cache=new Map();
 async function load(url){if(cache.has(url))return cache.get(url);const m=new vm.SourceTextModule(await fs.readFile('dist'+url,'utf8'),{identifier:url});cache.set(url,m);return m;}
 const root=await load('/src/app.js');await root.link(async(spec,parent)=>{let resolved;if(spec.startsWith('.'))resolved=new URL(spec,'https://local'+parent.identifier).pathname;else if(imports[spec])resolved=imports[spec];else {const prefix=Object.keys(imports).find(k=>k.endsWith('/')&&spec.startsWith(k));if(!prefix)throw Error('Unmapped '+spec);resolved=imports[prefix]+spec.slice(prefix.length);}return load(resolved);});console.log(cache.size);`;
 const count=Number(execFileSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',checker],{encoding:'utf8'}));assert(count>10);
});
