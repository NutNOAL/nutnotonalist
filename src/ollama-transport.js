import fs from 'node:fs';

export function loadToken(file){
 if(!file)throw Error('A protected token file is required for the remote assistant.');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const stat=fs.fstatSync(fd);
  if(!stat.isFile()||(stat.mode&0o077)||stat.size>4096)throw Error('Token file must be a private regular file (0600 or 0400), at most 4096 bytes.');
  const token=fs.readFileSync(fd,'utf8').trim();
  if(!/^[A-Za-z0-9_-]{43,256}$/.test(token))throw Error('Token must be 43–256 base64url characters.');
  return token;
 }finally{fs.closeSync(fd);}
}

export function createTransport(env=process.env){
 const base=new URL(env.NUTNOAL_OLLAMA_URL||'http://127.0.0.1:11434');
 if(base.username||base.password||base.hash||base.search||base.pathname!=='/')throw Error('Assistant URL must be an origin without credentials or a path.');
 const local=base.origin==='http://127.0.0.1:11434';
 if(!local&&base.protocol!=='https:')throw Error('Remote assistant connections require HTTPS.');
 const token=local?null:(env.NUTNOAL_OLLAMA_TOKEN_FILE?loadToken(env.NUTNOAL_OLLAMA_TOKEN_FILE):env.NUTNOAL_OLLAMA_TOKEN);
 if(!local&&!/^[A-Za-z0-9_-]{43,256}$/.test(token||''))throw Error('A protected token file or platform-managed token secret is required.');
 return (endpoint,options={},fetchImpl=globalThis.fetch)=>{
  if(!['/api/tags','/api/generate'].includes(endpoint))throw Error('Unsupported model operation.');
  return fetchImpl(base.origin+endpoint,{...options,redirect:'error',headers:{...options.headers,...(token?{Authorization:'Bearer '+token}:{})}});
 };
}

// A single validated server-side configuration; never exported into dist/.
let transport;
export function ollamaFetch(endpoint,options,fetchImpl){
 transport??=createTransport();
 return transport(endpoint,options,fetchImpl);
}
