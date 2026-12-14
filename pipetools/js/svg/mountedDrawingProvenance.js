// The mounted drawing owns its description, original source link and profile control.
export function clearMountedDrawingControls(panel){
 if(!panel)return;
 const readout=panel.querySelector('[data-drawing-readout]');if(readout){readout.hidden=true;readout.textContent='';}
 const status=panel.querySelector('[data-drawing-request-status]');if(status){status.hidden=true;status.textContent='';}
 panel.querySelector('[data-drawing-profile-host]')?.replaceChildren();
 const link=panel.querySelector('[data-original-drawing-link]');
 if(link){link.hidden=true;link.removeAttribute('href');link.removeAttribute('title');}
}
export function publishMountedDrawing(container,meta,profileCode){
 const panel=container.closest('#source-svg-panel');
 const picker=meta.querySelector('.source-profile-picker'),source=meta.querySelector('a');
 picker?.remove();
 container.dataset.sourceDrawingDescription=meta.textContent;
 container.dataset.activeDrawingProfile=String(profileCode??'');
 const svg=container.querySelector('.source-svg-viewport > svg');
 if(svg){svg.dataset.activeDrawingProfile=container.dataset.activeDrawingProfile;svg.dataset.sourceDrawingDescription=container.dataset.sourceDrawingDescription;}
 clearMountedDrawingControls(panel);
 const slot=panel?.querySelector('[data-drawing-profile-host]');
 if(picker&&slot)slot.append(picker);
 const link=panel?.querySelector('[data-original-drawing-link]');
 if(link&&source){link.hidden=false;link.href=source.href;link.title=meta.textContent;}
 const kicker=panel?.querySelector('#source-svg-kicker');
 if(kicker)kicker.textContent=container.dataset.sourceDrawingDescription;
}
export function clearMountedDrawing(container){
 delete container.dataset.sourceDrawingDescription;
 delete container.dataset.activeDrawingProfile;
 const panel=container.closest('#source-svg-panel');
 if(panel)delete panel.dataset.currentSourceCode;
 clearMountedDrawingControls(panel);
}
