// Exact source-path selection shared between drawing and specification surfaces.
import {sourceDrawingLabels} from './svg/readableDrawingLabels.js';
export function drawingFactPath(node){
 return node?.getAttribute('data-pipetools-fact-path')||node?.closest('[data-reference-fact-path]')?.getAttribute('data-reference-fact-path')||node?.closest('[data-source-sheet-fact]')?.getAttribute('data-source-sheet-fact')||node?.getAttribute('data-section-fact')||null;
}
export function markDrawingFact(panel,path){
 const pane=panel.ownerDocument.getElementById('callout-panel');
 for(const root of [panel,pane].filter(Boolean))for(const n of root.querySelectorAll('[data-selected-spec]'))delete n.dataset.selectedSpec;
 if(!path)return;
 for(const root of [panel,pane].filter(Boolean))for(const n of root.querySelectorAll('[data-spec-key]'))if(n.dataset.specKey===path)n.dataset.selectedSpec='true';
 for(const n of sourceDrawingLabels(panel.querySelector('[data-dxf-symbol-svg]')))if(drawingFactPath(n)===path)n.dataset.selectedSpec='true';
}
export function bindDrawingFactSelection(panel,{svg,focus,report}){
 if(!panel)return;
 const pane=panel.ownerDocument.getElementById('callout-panel');
 const handle=event=>{
  const button=event.target.closest('[data-focus-fact]');
  const labels=sourceDrawingLabels(svg());
  if(button){
   const path=button.dataset.focusFact,index=labels.findIndex(n=>drawingFactPath(n)===path);
   if(index<0){report('No visible drawing label for this source field');return;}
   markDrawingFact(panel,path);focus(index);
   panel.querySelector('[data-pipespec-source-svg-host]')?.scrollIntoView({block:'nearest'});return;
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
export function bindCollapsedDiagnostics(panel){
 const details=panel?.querySelector('[data-drawing-diagnostics]'),status=details?.querySelector('[data-detail-status]'),note=details?.querySelector('[data-drawing-action-note]');
 if(!status||!note||details.dataset.bound==='true')return;
 details.dataset.bound='true';
 const update=()=>{const text=status.textContent.trim();note.textContent=/^(Copied|Copy failed|Selected |Drawing not available|No visible drawing label|Selected drawing exported)/.test(text)?text:'';};
 new MutationObserver(update).observe(status,{childList:true,characterData:true,subtree:true});update();
}
