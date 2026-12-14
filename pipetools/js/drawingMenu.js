// One drawing menu lifecycle, independent of selected component and SVG mounts.
const bound=new WeakSet();
export function bindDrawingMenu(panel) {
 if(!panel||bound.has(panel))return;
 const menu=panel.querySelector('[data-drawing-more]'),summary=menu?.querySelector('summary');if(!menu||!summary)return;
 bound.add(panel);
 const close=restore=>{if(!menu.open)return;menu.open=false;if(restore)summary.focus({preventScroll:true});};
 menu.addEventListener('toggle',()=>summary.setAttribute('aria-expanded',String(menu.open)));
 summary.setAttribute('aria-expanded',String(menu.open));
 panel.ownerDocument.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))close(false);});
 menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close(true);}});
 menu.addEventListener('click',e=>{if(e.target.closest('[data-detail-action="open-drawing-specs"],[data-detail-action="open-svg-preview"],[data-detail-action="download-svg"],[data-detail-action="svg-read-drawing"]'))close(false);});
}
