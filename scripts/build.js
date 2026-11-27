// Static native-ESM build: no bundler, CDN, downloads, or dependency scripts.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const sdk=require.resolve('@cashu/cashu-ts');
const sdkRequire=createRequire(sdk);
const names=['@cashu/cashu-ts','@noble/curves','@noble/hashes','@scure/base','@scure/bip32','@scure/bip39'];
const imports={};
await fs.rm('dist',{recursive:true,force:true});
await fs.mkdir('dist',{recursive:true});
await fs.cp('public','dist',{recursive:true});
// Server-only modules must never become browser-served assets.
const serverOnly=new Set(['assistant-server.js','http-server.js','server-security.js','ollama-transport.js','ollama-bridge.js']);
await fs.cp('src','dist/src',{recursive:true,filter:source=>!serverOnly.has(path.basename(source))});
for(const name of names){
 const entry=name==='@cashu/cashu-ts'?sdk:(name==='@scure/bip39'?require:sdkRequire).resolve(name+({'@noble/curves':'/secp256k1.js','@noble/hashes':'/sha2.js'}[name]||''));
 let root=path.dirname(entry);
 while(true){try{if(JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')).name===name)break;}catch{}
 const parent=path.dirname(root);if(parent===root)throw Error('Package root missing: '+name);root=parent;}
 const target='/vendor/'+name+'/';
 await fs.cp(root,'dist'+target,{recursive:true,filter:source=>!source.split(path.sep).includes('node_modules',root.split(path.sep).length)&&(!path.extname(source)||/\.(js|json|md|txt)$/.test(source))});
 imports[name]=target+path.relative(root,entry).split(path.sep).join('/');
 imports[name+'/']=target;
}
const map=JSON.stringify({imports});
const hash=createHash('sha256').update(map).digest('base64');
let html=await fs.readFile('index.html','utf8');
html=html.replace("script-src 'self'",`script-src 'self' 'sha256-${hash}'`).replace('</head>',`<link rel="stylesheet" href="/src/style.css"><script type="importmap">${map}</script></head>`);
await fs.writeFile('dist/index.html',html);
const app=await fs.readFile('src/app.js','utf8');
await fs.writeFile('dist/src/app.js',app.replace("import './style.css';",''));
console.log('Built dist/: native ES modules, six local packages, no CDN.');
