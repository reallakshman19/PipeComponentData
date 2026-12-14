// Owner-requested UI passcode; static hosting does not provide authorization.
// Keep access in memory only. Never include the entered value in URLs or exports.
let unlocked=false;
export const benchmarkUnlocked=()=>unlocked;
export function requestBenchmarkAccess(root,onOpen){
 if(unlocked){onOpen();return;}
 const doc=root.ownerDocument,existing=doc.querySelector('[data-benchmark-access]');
 if(existing?.open)return;
 existing?.remove();
 const dialog=doc.createElement('dialog');dialog.dataset.benchmarkAccess='true';dialog.className='span-benchmark-library';
 dialog.setAttribute('aria-label','Engineering benchmark access');
 dialog.innerHTML='<form><h3>Engineering benchmark access</h3><label>Password <input type="password" name="password" autocomplete="off" required autofocus></label><p role="status" aria-live="polite" data-benchmark-access-message></p><button type="submit">Open benchmarks</button> <button type="button" data-benchmark-cancel>Cancel</button><p class="span-small">UI access only; published files remain public.</p></form>';
 doc.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 const form=dialog.querySelector('form'),input=form.elements.password;
 dialog.querySelector('[data-benchmark-cancel]').addEventListener('click',()=>dialog.close());
 form.addEventListener('submit',e=>{
  e.preventDefault();const value=input.value;input.value='';
  if(value!=='PSV'){dialog.querySelector('[data-benchmark-access-message]').textContent='Incorrect password.';input.focus();return;}
  unlocked=true;dialog.close();if(root.isConnected)onOpen();
 });dialog.showModal();
}
