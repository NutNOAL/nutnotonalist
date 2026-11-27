import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const env={...process.env,OLLAMA_HOST:'127.0.0.1:11434',NUTNOAL_OLLAMA_URL:'http://127.0.0.1:11434'};
// Same-machine mode never uses remote bridge credentials.
delete env.NUTNOAL_OLLAMA_TOKEN;delete env.NUTNOAL_OLLAMA_TOKEN_FILE;
const children=new Set();let stopping=false;
function stop(code){
 if(stopping)return;stopping=true;
 for(const child of children)child.kill('SIGTERM');
 const deadline=setTimeout(()=>{for(const child of children)child.kill('SIGKILL');process.exit(code);},8000);
 if(!children.size){clearTimeout(deadline);process.exit(code);}
 const finish=()=>{if(!children.size){clearTimeout(deadline);process.exit(code);}};
 for(const child of children)child.once('exit',finish);
}
function launch(command,args,essential=true){
 const child=spawn(command,args,{env,stdio:'inherit'});children.add(child);
 child.once('error',()=>{children.delete(child);console.error('Service could not start.');stop(1);});
 child.once('exit',()=>{children.delete(child);if(essential&&!stopping){console.error('Service exited; restarting the machine is required.');stop(1);}});
 return child;
}
process.on('SIGTERM',()=>stop(0));process.on('SIGINT',()=>stop(0));
launch('ollama',['serve']);
launch(process.execPath,['scripts/serve.js']);
// Keep the web app available while the first model download completes.
async function ensureModel(){
 while(!stopping){
  try{
   const response=await fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('Not ready');
   const data=await response.json();
   if(data.models?.some(x=>x.name==='llama3.2:3b')){console.log('Assistant model ready.');return;}
   console.log('Preparing assistant model on persistent storage.');
   const child=launch('ollama',['pull','llama3.2:3b'],false);
   const code=await new Promise(resolve=>{child.once('exit',resolve);child.once('error',()=>resolve(1));});
   if(code===0)continue;
   console.error('Model download failed; retrying in 30 seconds.');
  }catch{ /* Ollama may still be starting. */ }
  await delay(30000);
 }
}
void ensureModel();
