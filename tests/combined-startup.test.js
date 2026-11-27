import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

for(const failure of [false,true])test(`combined supervisor ${failure?'fails when a service exits':'terminates both services on shutdown'}`,async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'nutnoal-supervisor-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 await fs.mkdir(path.join(dir,'scripts'));
 await fs.copyFile('scripts/start-combined.js',path.join(dir,'scripts/start-combined.js'));
 await fs.writeFile(path.join(dir,'package.json'),'{"type":"module"}');
 const service=`import fs from 'node:fs';fs.writeFileSync(process.argv[1]+'.ready','yes');process.on('SIGTERM',()=>{fs.writeFileSync(process.argv[1]+'.stopped','yes');process.exit(0)});setInterval(()=>{},1000);`;
 await fs.writeFile(path.join(dir,'ollama'),'#!'+process.execPath+'\n'+service,{mode:0o700});
 await fs.writeFile(path.join(dir,'scripts/serve.js'),service+(failure?'setTimeout(()=>process.exit(2),300);':''));
 const child=spawn(process.execPath,['scripts/start-combined.js'],{cwd:dir,env:{...process.env,PATH:dir+':'+process.env.PATH},stdio:'ignore'});
 t.after(()=>child.kill('SIGKILL'));
 const result=new Promise(resolve=>child.once('exit',resolve));
 for(let i=0;i<100;i++){
  try{await fs.access(path.join(dir,'ollama.ready'));await fs.access(path.join(dir,'scripts/serve.js.ready'));break;}catch{await delay(20);}
 }
 await fs.access(path.join(dir,'ollama.ready'));
 if(!failure)child.kill('SIGTERM');
 let timer;
 const code=await Promise.race([result,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Shutdown timed out')),10000);})]).finally(()=>clearTimeout(timer));
 assert.equal(code,failure?1:0);
 assert.equal(await fs.readFile(path.join(dir,'ollama.stopped'),'utf8'),'yes');
 if(!failure)assert.equal(await fs.readFile(path.join(dir,'scripts/serve.js.stopped'),'utf8'),'yes');
});
