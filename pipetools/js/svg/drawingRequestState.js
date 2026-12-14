// A request owns only its own publication. The mounted view remains usable while a new view resolves.
const requests=new WeakMap();
export function beginDrawingRequest(container){
 const token={};requests.set(container,token);
 return ()=>container.isConnected&&requests.get(container)===token&&isActiveWorkspace(container);
}
function isActiveWorkspace(container){
 const shell=container.closest('.app-shell');
 return !shell?.dataset.activeModule||shell.dataset.activeModule==='PipeSpec DB';
}
export function invalidateDrawingRequest(container){
 if(container)requests.delete(container);
}
export function showDrawingRequest(container,message='',retry){
 const status=container.closest('#source-svg-panel')?.querySelector('[data-drawing-request-status]');
 if(!status)return;
 status.textContent=message;status.hidden=!message;
 if(typeof retry==='function'){
  const button=status.ownerDocument.createElement('button');
  button.type='button';button.className='detail-icon-btn';button.dataset.drawingRetry='true';button.textContent='Retry drawing';
  button.addEventListener('click',()=>{
   if(!button.isConnected||!container.isConnected)return;
   retry();
  });
  status.append(' ',button);
 }
}
export function previousDrawing(container,row,profileCode){
 const viewport=container.querySelector('.source-svg-viewport');
 const svg=viewport?.querySelector('svg[data-selected-row-id]');
 const profile=container.dataset.activeDrawingProfile;
 if(!profileCode||!profile||!viewport||svg?.dataset.selectedRowId!==String(row?.id??''))return null;
 const panel=container.closest('#source-svg-panel');
 const slot=panel?.querySelector('[data-drawing-profile-host]');
 const link=panel?.querySelector('[data-original-drawing-link]');
 return {viewport,profile,description:container.dataset.sourceDrawingDescription,aspect:container.style.getPropertyValue('--native-drawing-aspect'),
  picker:slot?.firstElementChild,href:link?.getAttribute('href'),linkTitle:link?.getAttribute('title'),
  heading:panel?.querySelector('#source-svg-kicker')?.textContent,sourceCode:panel?.dataset.currentSourceCode};
}
export function restoreDrawing(container,previous){
 if(!container.contains(previous.viewport))container.replaceChildren(previous.viewport);
 if(previous.aspect)container.style.setProperty('--native-drawing-aspect',previous.aspect);else container.style.removeProperty('--native-drawing-aspect');
 container.dataset.activeDrawingProfile=previous.profile;
 container.dataset.sourceDrawingDescription=previous.description??'';
 const panel=container.closest('#source-svg-panel');
 if(panel){if(previous.sourceCode)panel.dataset.currentSourceCode=previous.sourceCode;else delete panel.dataset.currentSourceCode;}
 const slot=panel?.querySelector('[data-drawing-profile-host]');
 if(slot&&previous.picker&&!slot.contains(previous.picker))slot.replaceChildren(previous.picker);
 const select=slot?.querySelector('select');if(select)select.value=previous.profile;
 const link=panel?.querySelector('[data-original-drawing-link]');
 if(link){link.hidden=!previous.href;if(previous.href)link.setAttribute('href',previous.href);else link.removeAttribute('href');if(previous.linkTitle)link.setAttribute('title',previous.linkTitle);else link.removeAttribute('title');}
 const kicker=panel?.querySelector('#source-svg-kicker');if(kicker)kicker.textContent=previous.heading??previous.description??'';
}
