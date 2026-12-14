// Exact source-path selection shared between drawing and specification surfaces.
import {sourceDrawingLabels,visibleDrawingLabel} from './svg/readableDrawingLabels.js';
export function drawingFactPath(node){
 return node?.getAttribute('data-pipetools-fact-path')||node?.closest('[data-reference-fact-path]')?.getAttribute('data-reference-fact-path')||node?.closest('[data-source-sheet-fact]')?.getAttribute('data-source-sheet-fact')||node?.getAttribute('data-section-fact')||null;
}
export function markDrawingFact(panel,path){
 const pane=panel.ownerDocument.getElementById('callout-panel'),svg=panel.querySelector('[data-dxf-symbol-svg]');
 for(const root of [panel,pane].filter(Boolean))for(const n of root.querySelectorAll('[data-selected-spec]'))delete n.dataset.selectedSpec;
 if(!path)return;
 for(const root of [panel,pane].filter(Boolean))for(const n of root.querySelectorAll('[data-spec-key]'))if(n.dataset.specKey===path)n.dataset.selectedSpec='true';
 const labels=sourceDrawingLabels(svg);
 labels.forEach((n,index)=>{if(drawingFactPath(n)===path){n.dataset.selectedSpec='true';visibleDrawingLabel(svg,n,index).dataset.selectedSpec='true';}});
}
export function bindDrawingFactSelection(panel,{svg,locate,report}){
 if(!panel)return;
 const pane=panel.ownerDocument.getElementById('callout-panel');
 const handle=event=>{
  if(event.target.closest('[data-copy-value]'))return;
  const button=event.target.closest('[data-focus-fact]');
  const row=event.target.closest('[data-spec-key]');
  const labels=sourceDrawingLabels(svg());
  if(button||row&&pane?.contains(row)){
   const path=button?.dataset.focusFact??row.dataset.specKey;
   markDrawingFact(panel,path);
   const index=labels.findIndex(n=>drawingFactPath(n)===path);
   if(button){if(index<0)report('No visible drawing label for this source field');else { locate(index); if(panel.ownerDocument.defaultView?.matchMedia('(max-width:768px)').matches) panel.scrollIntoView({block:'nearest'}); }}
   return;
  }
  const spread=event.target.closest('[data-spread-source-index]');
  const node=spread?labels[Number(spread.dataset.spreadSourceIndex)]:labels.find(n=>n===event.target||n.contains(event.target));
  const path=drawingFactPath(node);
  if(!path)return;
  markDrawingFact(panel,path);
  const matching=[...(pane?.querySelectorAll('[data-spec-key]')??[])].find(n=>n.dataset.specKey===path);
  if(matching){report('Selected '+matching.dataset.specLabel+' · '+matching.dataset.specValue);if(pane.getClientRects().length)matching.scrollIntoView({block:'nearest'});}
 };
 panel.onclick=handle;if(pane)pane.onclick=handle;
}
