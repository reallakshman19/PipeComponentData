import {renderGoverningControls} from './governingLocation.js';
import {renderSupportMovePreview,clearSupportMovePreview} from './supportMovePreview.js';
import {escapeSvgText as esc} from '../svg/safe.js';
import {inspectSpanStation} from './spanAnalysis.js';
import {editSupportLayout} from './supportLayout.js';
const num=(v,d=3)=>Number.isFinite(v)?Number(v.toFixed(d)):'—';
const tool=(id,label,title,pressed)=>'<button type="button" id="'+id+'" title="'+esc(title)+'" aria-label="'+esc(title)+'"'+(pressed==null?'':' aria-pressed="'+pressed+'"')+'>'+label+'</button>';
export function renderDrawingTools(model,calculated=false){
  return '<div class="span-drawing-tools" role="toolbar" aria-label="Engineering drawing controls" tabindex="0"><strong class="span-drawing-title" title="Engineering drawing">Drawing</strong>'+
    renderGoverningControls()+'<div class="span-tool-row" role="group" aria-label="View controls">'+tool('span-fit','Fit','Fit drawing')+tool('span-zoom-in','+','Zoom in')+tool('span-zoom-out','−','Zoom out')+
    '<select id="span-drawing-zoom" title="Drawing zoom" aria-label="Drawing zoom"><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select>'+
    tool('span-pan','Pan','Pan drawing',false)+tool('span-select-mode','Select','Select drawing support',true)+'</div>'+
    '<div class="span-tool-row" role="group" aria-label="Station and support controls"><label title="Station chainage in metres">m <input type="number" step="0.001" id="span-inspect-chainage" aria-label="Station (m)" value="0"></label>'+
    '<select id="span-support-select" title="Select support" aria-label="Select support"><option value="">Select support</option>'+model.supports.map(s=>'<option value="'+esc(s.siteId)+'">'+esc(s.siteId)+' @ '+num(s.chainageMm/1000)+' m</option>').join('')+'</select>'+
    tool('span-support-add','+ S','Add support')+tool('span-support-move','Move','Move selected support to station')+'<button type="button" id="span-support-cancel" hidden title="Cancel support move">Cancel</button>'+tool('span-support-remove','− S','Remove selected support')+'</div>'+
    '<div class="span-diagram-tabs" role="group" aria-label="Drawing diagrams">'+[['all','All','All diagrams'],['shearN','SFD','Shear force diagram'],['momentNmm','BMD','Bending moment diagram'],['displacementMm','Defl.','Deflection'],['stressMPa','Stress','Bending stress']].map(([id,label,title])=>'<button type="button" data-span-diagram="'+id+'" title="'+title+'" aria-label="'+title+'" aria-pressed="false">'+label+'</button>').join('')+'</div>'+
    tool('span-export-svg','↓ SVG',calculated?'Download complete engineering SVG':'Download declared geometry SVG')+
    '<output id="span-inspect-result" aria-live="polite" tabindex="0" aria-label="Engineering station result"></output><p id="span-drawing-message" role="status"></p></div>';
}
export function bindDrawingTools(host,state,actions,a){
  const svg=host.querySelector('.pipe-span-physical-drawing svg'),chain=host.querySelector('#span-inspect-chainage'),select=host.querySelector('#span-support-select'),msg=host.querySelector('#span-drawing-message'),output=host.querySelector('#span-inspect-result');
  if(!chain||!select)return;
  const write=x=>{
    const pts=inspectSpanStation(a,x);
    output.textContent=pts.length?pts.map(p=>p.side+' '+(p.sectionId??'')+' · x '+num(x/1000)+' m · V '+num(p.shearN/1000)+' kN · M '+num(p.momentNmm/1e6)+' kN·m · δ '+num(p.displacementMm)+' mm · σ '+num(p.stressMPa)+' MPa').join(' | '):'No calculated result at this chainage.';
    output.title=output.textContent;
  };
  let moving=false;
  const moveButton=host.querySelector('#span-support-move'),cancelButton=host.querySelector('#span-support-cancel');
  const setChain=x=>{chain.value=num(x/1000,6);chain.dispatchEvent(new Event('input'));};
  const setMoving=v=>{moving=v;moveButton?.setAttribute('aria-pressed',String(v));if(moveButton){moveButton.textContent=v?'Apply':'Move';moveButton.setAttribute('aria-label',v?'Apply support move':'Move selected support to station');}if(cancelButton)cancelButton.hidden=!v;if(!v)clearSupportMovePreview(svg);msg.textContent=v?'Move: choose target on drawing or enter chainage; Apply / Enter, Esc cancels.':'';msg.title=msg.textContent;};
  const change=(type,x=chain.value===''?NaN:Number(chain.value)*1000,siteId=select.value)=>{
    try{const patch=editSupportLayout(a.model,state.spanInput,{type,chainageMm:x,siteId});if(type!=='REMOVE'){const positions=patch.supportPositionsCsv.split(',').map(Number),i=positions.findIndex(p=>Math.abs(p-x/1000)<1e-9);host.querySelector('[data-span-workstation]')?.dispatchEvent(new CustomEvent('span-support-target',{bubbles:true,detail:{siteId:i===0?'S1 (Anchor)':'S'+(i+1),chainageMm:x}}));}setMoving(false);(actions.commitSpanSupportEdit??actions.updateSpanInput)(patch);}
    catch(e){msg.textContent=e.message;msg.title=e.message;msg.scrollIntoView?.({block:'nearest',inline:'nearest'});}
  };
  chain.addEventListener('input',()=>{const x=chain.value===''?NaN:Number(chain.value)*1000;write(x);if(moving&&svg)renderSupportMovePreview(svg,a.model,select.value,x);});
  select.addEventListener('change',()=>{if(moving)setMoving(false);const s=a.model.supports.find(s=>s.siteId===select.value);if(s)setChain(s.chainageMm);});
  moveButton?.addEventListener('click',()=>{if(moving){change('MOVE');return;}if(!select.value){msg.textContent='Select a support first.';return;}setMoving(true);if(svg)renderSupportMovePreview(svg,a.model,select.value,Number(chain.value)*1000);});
  cancelButton?.addEventListener('click',()=>setMoving(false));
  host.querySelector('[data-span-workstation]')?.addEventListener('keydown',e=>{if(!moving)return;if(e.key==='Escape'){setMoving(false);e.preventDefault();}else if(e.key==='Enter'&&e.target===chain){change('MOVE');e.preventDefault();}});
  host.querySelector('#span-support-add')?.addEventListener('click',()=>change('ADD'));
  host.querySelector('#span-support-remove')?.addEventListener('click',()=>change('REMOVE'));
  const zoom=host.querySelector('#span-drawing-zoom');
  zoom?.addEventListener('change',()=>{const card=svg?.closest('.svg-card');if(card){card.style.width=(Number(zoom.value)*100)+'%';card.style.minWidth=(760*Number(zoom.value))+'px';}});
  if(!svg)return;
  const fromPointer=e=>{
    if(svg.dataset.geometryScaled==='false')return null;
    const matrix=svg.getScreenCTM();if(!matrix)return null;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const left=Number(svg.dataset.beamLeft),right=Number(svg.dataset.beamRight);
    return Math.max(0,Math.min(a.model.endMm,Math.round((p.x-left)/(right-left)*a.model.endMm)));
  };
  let drag=null;
  svg.addEventListener('pointerdown',e=>{
    if(svg.dataset.geometryScaled==='false'||moving||e.target.closest?.('[data-span-target="reaction"]'))return;
    const g=e.target.closest?.('[data-support-id]');
    if(!g||e.button!==0)return;
    const s=a.model.supports.find(s=>s.siteId===g.dataset.supportId);if(!s)return;
    select.value=s.siteId;select.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{drag:true}}));setChain(s.chainageMm);
    drag={siteId:s.siteId,start:e.clientX,pointer:e.pointerId};svg.setPointerCapture(e.pointerId);e.preventDefault();
  });
  svg.addEventListener('pointermove',e=>{if(drag?.pointer!==e.pointerId)return;if(Math.abs(e.clientX-drag.start)>4){const x=fromPointer(e);if(x!==null){setChain(x);renderSupportMovePreview(svg,a.model,drag.siteId,x);}}});
  svg.addEventListener('pointerup',e=>{
    if(drag?.pointer===e.pointerId){const d=drag;drag=null;clearSupportMovePreview(svg);if(Math.abs(e.clientX-d.start)>4){const x=fromPointer(e);if(x!==null)change('MOVE',x,d.siteId);}else{const entity=[...svg.querySelectorAll('[data-support-id]')].find(g=>g.dataset.supportId===d.siteId);if(entity)svg.dispatchEvent(new CustomEvent('span-entity-focus',{detail:{entity}}));}svg.dispatchEvent(new CustomEvent('span-support-selected',{bubbles:true}));return;}
    const x=fromPointer(e);if(x!==null)setChain(x);
    if(!moving){const entity=e.target.closest?.('[data-span-target]');if(entity)svg.dispatchEvent(new CustomEvent('span-entity-focus',{detail:{entity}}));}
  });
  svg.addEventListener('pointercancel',()=>{drag=null;setMoving(false);});
  write(chain.value===''?NaN:Number(chain.value)*1000);
}
