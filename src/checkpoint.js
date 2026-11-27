// Native dialog supplies focus trapping and Escape support; no UI dependency.
export function checkpoint(dialog,title,body,confirmLabel="VPN on · location ready"){
 return new Promise((resolve,reject)=>{
 if(typeof dialog.showModal!=='function'){reject(Error('This browser cannot show the connection checkpoint.'));return;}
 const opener=document.activeElement;
 dialog.querySelector('h2').textContent=title;
 dialog.querySelector('[data-copy]').textContent=body;
 const yes=dialog.querySelector('[data-continue]'),no=dialog.querySelector('[data-cancel]');
 yes.textContent=confirmLabel;yes.disabled=false;no.disabled=false;
 const done=accepted=>{dialog.close();yes.onclick=null;no.onclick=null;dialog.removeEventListener('cancel',cancel);opener?.focus();accepted?resolve():reject(Error('Paused. Nothing was sent.'));};
 const cancel=e=>{e.preventDefault();done(false);};
 yes.onclick=()=>done(true);no.onclick=()=>done(false);dialog.addEventListener('cancel',cancel);dialog.showModal();no.focus();
 });
}
