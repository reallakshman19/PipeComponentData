import {escapeSvgText as esc} from '../svg/safe.js';
import {inspectSpanStation} from './spanAnalysis.js';
import {editSupportLayout} from './supportLayout.js';
const num=(v,d=3)=>Number.isFinite(v)?Number(v.toFixed(d)):'—';
export function renderDrawingTools(model){
  return '<div class="span-drawing-tools"><div class="span-tool-row"><button type="button" id="span-fit">Fit</button><button type="button" id="span-zoom-in" aria-label="Zoom in">+</button><button type="button" id="span-zoom-out" aria-label="Zoom out">−</button><label class="span-zoom-label">Zoom <select id="span-drawing-zoom"><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select></label><button type="button" id="span-pan" aria-pressed="false">Pan</button><button type="button" id="span-select-mode" aria-pressed="true">Select</button><button type="button" id="span-support-add">+ Support</button></div>'+
    '<div class="span-tool-row"><label>Station (m) <input type="number" step="0.001" id="span-inspect-chainage" value="0"></label><label>Support <select id="span-support-select"><option value="">Select support</option>'+model.supports.map(s=>'<option value="'+esc(s.siteId)+'">'+esc(s.siteId)+' @ '+num(s.chainageMm/1000)+' m</option>').join('')+'</select></label><button type="button" id="span-support-move">Move</button><button type="button" id="span-support-remove">Remove</button></div>'+
    '<div class="span-diagram-tabs" role="group" aria-label="Drawing diagrams">'+[['all','All'],['shearN','SFD'],['momentNmm','BMD'],['displacementMm','Deflection'],['stressMPa','Stress']].map(([id,label])=>'<button type="button" data-span-diagram="'+id+'" aria-pressed="false">'+label+'</button>').join('')+'</div><output id="span-inspect-result" aria-live="polite"></output><p id="span-drawing-message" role="status"></p></div>';

}
export function bindDrawingTools(host,state,actions,a){
  const svg=host.querySelector('.pipe-span-physical-drawing svg'),chain=host.querySelector('#span-inspect-chainage'),select=host.querySelector('#span-support-select'),msg=host.querySelector('#span-drawing-message'),output=host.querySelector('#span-inspect-result');
  if(!chain||!select)return;
  const write=x=>{
    const pts=inspectSpanStation(a,x);
    output.textContent=pts.length?pts.map(p=>p.side+' '+(p.sectionId??'')+' · x '+num(x/1000)+' m · V '+num(p.shearN/1000)+' kN · M '+num(p.momentNmm/1e6)+' kN·m · δ '+num(p.displacementMm)+' mm · σ '+num(p.stressMPa)+' MPa').join(' | '):'No calculated result at this chainage.';
  };
  const setChain=x=>{chain.value=num(x/1000,6);write(x);};
  const change=(type,x=chain.value===''?NaN:Number(chain.value)*1000,siteId=select.value)=>{
    try{actions.updateSpanInput(editSupportLayout(a.model,state.spanInput,{type,chainageMm:x,siteId}));}
    catch(e){msg.textContent=e.message;}
  };
  chain.addEventListener('input',()=>write(chain.value===''?NaN:Number(chain.value)*1000));
  select.addEventListener('change',()=>{const s=a.model.supports.find(s=>s.siteId===select.value);if(s)setChain(s.chainageMm);});
  host.querySelector('#span-support-move')?.addEventListener('click',()=>change('MOVE'));
  host.querySelector('#span-support-add')?.addEventListener('click',()=>change('ADD'));
  host.querySelector('#span-support-remove')?.addEventListener('click',()=>change('REMOVE'));
  const zoom=host.querySelector('#span-drawing-zoom');
  zoom?.addEventListener('change',()=>{const card=svg?.closest('.svg-card');if(card){card.style.width=(Number(zoom.value)*100)+'%';card.style.minWidth=(760*Number(zoom.value))+'px';}});
  if(!svg)return;
  const fromPointer=e=>{
    const matrix=svg.getScreenCTM();if(!matrix)return null;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const left=Number(svg.dataset.beamLeft),right=Number(svg.dataset.beamRight);
    return Math.max(0,Math.min(a.model.endMm,Math.round((p.x-left)/(right-left)*a.model.endMm)));
  };
  let drag=null;
  svg.addEventListener('pointerdown',e=>{
    const g=e.target.closest?.('[data-support-id]');
    if(!g||e.button!==0)return;
    const s=a.model.supports.find(s=>s.siteId===g.dataset.supportId);if(!s)return;
    select.value=s.siteId;select.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{drag:true}}));setChain(s.chainageMm);
    drag={siteId:s.siteId,start:e.clientX,pointer:e.pointerId};svg.setPointerCapture(e.pointerId);e.preventDefault();
  });
  svg.addEventListener('pointermove',e=>{if(drag?.pointer!==e.pointerId)return;if(Math.abs(e.clientX-drag.start)>4){const x=fromPointer(e);if(x!==null)setChain(x);}});
  svg.addEventListener('pointerup',e=>{
    if(drag?.pointer===e.pointerId){const d=drag;drag=null;if(Math.abs(e.clientX-d.start)>4){const x=fromPointer(e);if(x!==null)change('MOVE',x,d.siteId);}svg.dispatchEvent(new CustomEvent('span-support-selected',{bubbles:true}));return;}
    const x=fromPointer(e);if(x!==null)setChain(x);
  });
  svg.addEventListener('pointercancel',()=>{drag=null;});
  write(chain.value===''?NaN:Number(chain.value)*1000);
}
