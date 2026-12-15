import {renderDistributedLoadInputs,bindDistributedLoadInputs,renderStabilityResults,renderLateralDeclaration} from './engineeringEnhancementView.js';
import {editSupportLayout,reconcileSupportChainages,reconcileAutomaticLayout} from './supportLayout.js';
import {renderVariableSectionRegions,bindVariableSectionEvents} from './variableSectionView.js';
import { renderPhysicalBeamSvg } from '../svg/pipeSpanPhysical.js';
import {analyzeSpan} from './spanAnalysis.js';
import {renderDrawingTools} from './drawingTools.js';
import { mapSectionLineToSpanPatch } from './continuousModel.js';
export { mapSectionLineToSpanPatch } from './continuousModel.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

const fmt=(v,d=3)=>Number.isFinite(v)?Number(v.toFixed(d)):'—';
const table=(headers,rows)=>'<div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const tr=cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const kv=(k,v)=>'<div class="span-result-line"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>';
export function renderContinuousSpanRegions(state, basis, analysis=analyzeSpan(state.spanInput,{pipeRows:state.pipeCatalogRows??[],componentRows:state.spanComponentRows??[]},basis)){
  const {model,result:r,stress,supports,thermal}=analysis, {spansCsv,overhangM,pointLoads}=model;
  const selected=state.spanInput?.linkedSectionLineId||'';
  const linkOpts=['<option value="">Standalone</option>',...(state.sectionDesigner?.lines??[]).map(l=>'<option value="'+esc(l.id)+'" '+(selected===l.id?'selected':'')+'>Sync '+esc(l.id)+' ('+esc(l.sizeNps)+'&quot; '+esc(l.service)+')</option>')].join('');
  const varRegions=renderVariableSectionRegions(state,model,basis);
  const supportRows=supports.map((s,i)=>tr(['<button type="button" class="span-support-pick" data-span-support-pick="'+esc(s.siteId)+'">S'+(i+1)+'</button>',fmt(s.chainageMm/1000),s.released?'Lift-off':s.stiffnessNPerMm!=null?'Spring':s.twoWay?'2-way':'Bearing',fmt(s.reactionN==null?null:s.reactionN/1000)]));
  const supportProperties=supports.map((s,i)=>'<section class="span-support-props" data-span-support-properties="'+esc(s.siteId)+'" hidden><h4>S'+(i+1)+' properties</h4><div class="span-fields"><label>Chainage (m)<input type="number" step="any" min="0" data-span-support-position="'+i+'" value="'+fmt(s.chainageMm/1000,6)+'"></label><label>Two-way <input type="checkbox" data-support-id="'+esc(s.siteId)+'" data-support-field="twoWay" '+(s.twoWay?'checked':'')+'></label><label>Fix rotation <input type="checkbox" data-support-id="'+esc(s.siteId)+'" data-support-field="fixedRotation" '+(s.fixedRotation?'checked':'')+'></label><label>Axially fixed <input type="checkbox" data-support-id="'+esc(s.siteId)+'" data-support-field="axialFixed" '+(s.axialFixed?'checked':'')+'></label>'+renderLateralDeclaration(s)+'<label>Gap (mm)'+supportInput(s,'gapMm',s.gapMm??0)+'</label><label>Settlement (mm)'+supportInput(s,'settlementMm',s.settlementMm??0)+'</label><label>Spring (N/mm)'+supportInput(s,'stiffnessNPerMm',s.stiffnessNPerMm??'','Rigid')+'</label><label>Contact length (mm)'+supportInput(s,'bearingLengthMm',s.bearingLengthMm??'','Section reference')+'</label><label>Contact width (mm)'+supportInput(s,'bearingWidthMm',s.bearingWidthMm??'','OD-scaled reference')+'</label><label>Bearing limit (MPa)'+supportInput(s,'bearingAllowableMPa',s.bearingAllowableMPa??'','Section reference')+'</label></div></section>').join('');
  const bayFields=supports.slice(1).map((s,i)=>'<label>Bay '+(i+1)+' (m)<input type="number" min="0.001" step="any" data-span-bay-index="'+i+'" value="'+fmt((s.chainageMm-supports[i].chainageMm)/1000,6)+'"></label>').join('');
  const lastSupport=supports.at(-1),rightOverhang=lastSupport?(model.endMm-lastSupport.chainageMm)/1000:null;
  const supportsEditor='<div class="span-region-head"><h4>Support layout</h4></div><div class="span-fields"><label>Section line<select id="span-section-sync">'+linkOpts+'</select></label>'+(selected?'<div><button type="button" id="span-section-refresh">Refresh linked line geometry</button> <button type="button" id="span-send-rack">Send study to Section Designer</button></div>':'')+'<label>Spans (m)<input id="span-cont-csv" value="'+esc(spansCsv)+'"></label><label>Overhang (m)<input id="span-cont-overhang" type="number" step="any" min="0" value="'+esc(overhangM)+'"></label><label>Layout mode <strong>'+esc(state.spanInput?.supportLayoutMode==='EXPLICIT'||model.supportPositionsCsv.trim()?'Explicit':'Automatic')+'</strong><button type="button" id="span-support-auto">Use automatic bays</button></label><label>Support chainages (m)<input id="span-support-positions" value="'+esc(model.supportPositionsCsv)+'" placeholder="Enter chainages; blank removes supports"></label><label>Actual right OH (m)<input type="number" id="span-actual-right-overhang" step="any" min="0" value="'+fmt(rightOverhang,6)+'"></label>'+bayFields+'</div><div class="span-region-head"><button type="button" id="span-support-undo">Undo layout</button><button type="button" id="span-support-redo">Redo layout</button></div>'+table(['ID','Position m','Type','R kN'],supportRows)+supportProperties+'<p class="span-small">Select a support to edit its properties.</p>';
  const loads='<div class="span-region-head"><h4>Point forces and moments</h4><button type="button" id="span-point-add">+ Load</button></div>'+'<p class="span-small">Force: downward positive. Moment: counterclockwise positive (N·mm). Either or both may be entered.</p>'+table(['Chainage m','Force N','Moment N·mm',''],pointLoads.map((p,i)=>tr(['<input type="number" step="any" data-point-index="'+i+'" data-point-field="chainageM" value="'+esc(p.chainageM)+'">','<input type="number" step="any" data-point-index="'+i+'" data-point-field="forceN" value="'+esc(p.forceN)+'">','<input type="number" step="any" data-point-index="'+i+'" data-point-field="momentNmm" value="'+esc(p.momentNmm)+'">','<button type="button" data-point-delete="'+i+'">Remove</button>'])))+renderDistributedLoadInputs(model.distributedLoads??[])+varRegions.components;
  const stiffness='<label><input type="checkbox" id="span-show-mesh"> Show section mesh</label><h4>Declared stiffness zones (independent of support moves)</h4>'+table(['Span','EI multiplier'],model.bays.map((s,i)=>tr([i+1,'<input type="number" min="0.000001" step="any" data-span-ei="'+i+'" value="'+esc(s.factor)+'">'])));
  const reactions=table(['Support','Chainage m','Vertical kN','Restraint moment kN·m','Axial kN','Displacement mm','Contact'],supports.map((s,i)=>tr(['<span data-span-reaction-index="'+i+'">S'+(i+1)+'</span>',fmt(s.chainageMm/1000),fmt(s.reactionN==null?null:s.reactionN/1000),fmt(s.rotationReactionNmm==null?null:s.rotationReactionNmm/1e6),fmt(s.axialReactionN==null?null:s.axialReactionN/1000),fmt(s.displacementMm),s.released?'Lift-off':s.reactionN==null?'Not calculated':'Active'])));
  const bearing=table(['Support','Estimate MPa','Limit MPa','Utilization %','Length mm','Width mm','Contact basis'],supports.map((s,i)=>tr(['S'+(i+1),fmt(s.bearing?.stressMPa),fmt(s.bearing?.allowableMPa),fmt(s.bearing?.utilization==null?null:100*s.bearing.utilization),fmt(s.bearing?.lengthMm),fmt(s.bearing?.widthMm),esc(s.bearing?.warning??[s.bearing?.lengthBasis,s.bearing?.widthBasis,s.bearing?.transition?'Worst adjacent side':''].filter(Boolean).join(' / '))||'—'])));
  const peak=stress.peakStress,governing=stress.peakUtilization,def=r.maxDisplacement,exceeded=!!thermal?.combinedExceeds||(governing?.utilization??0)>1||(Number.isFinite(def?.displacementMm)&&Math.abs(def.displacementMm)>basis.constants.allowableDeflectionMm);
  const thermalResults=thermal?.status==='CALCULATED'?'<h4>Axial thermal and combined normal stress</h4><div class="span-result-grid">'+kv('Free thermal expansion',fmt(thermal.freeExpansionMm)+' mm')+kv('Axial elastic stress',fmt(thermal.peakAxialStressMPa)+' MPa')+kv('Combined normal stress',fmt(thermal.peakCombined?.absoluteMPa)+' MPa')+kv('End displacement',fmt(thermal.endDisplacementMm)+' mm')+kv('Combined limit',fmt(thermal.combinedLimitMPa)+' MPa')+'</div>'+table(['Axial restraint','Position m','Reaction kN','Displacement mm'],thermal.reactions.map(s=>tr([esc(s.siteId),fmt(s.chainageMm/1000),fmt(s.axialReactionN/1000),fmt(s.displacementMm)]))):thermal?.status==='UNDEFINED'?'<p class="span-warning">Axial thermal response unavailable. See diagnostics.</p>':'';
  const stressResults='<div class="span-result-grid">'+kv('Peak signed moment',fmt(r.maxMoment?.momentNmm==null?null:r.maxMoment.momentNmm/1e6)+' kN·m')+kv('Moment station',fmt(r.maxMoment?.chainageMm==null?null:r.maxMoment.chainageMm/1000)+' m')+kv('Peak section stress',fmt(peak?.stressMPa==null?null:Math.abs(peak.stressMPa))+' MPa')+kv('Governing section',governing?.sectionId??'—')+kv('Stress utilization',fmt(governing?.utilization==null?null:governing.utilization*100,1)+'%')+kv('Peak signed displacement',fmt(def?.displacementMm)+' mm')+kv('Displacement station',fmt(def?.chainageMm==null?null:def.chainageMm/1000)+' m')+'</div>'+thermalResults+renderStabilityResults(analysis.stability);
  const drawing=renderDrawingTools(model,r.status==='CALCULATED')+'<div class="pipe-span-physical-drawing">'+renderPhysicalBeamSvg(model,r,state.settings?.theme??'dark')+'</div>';
  return {supportsEditor,loads,sections:varRegions.sections,stiffness,drawing,reactions,bearing,stressResults,sectionResults:varRegions.sectionResults,componentResults:varRegions.componentResults,exceeded,notes:varRegions.notes,linked:!!selected};
}
export function renderContinuousSpanSection(state,basis,analysis){
  const p=renderContinuousSpanRegions(state,basis,analysis);
  return '<section data-continuous-span="true">'+p.supportsEditor+p.drawing+p.reactions+p.sections+p.loads+p.stiffness+p.stressResults+p.sectionResults+p.bearing+'</section>';
}

function supportInput(s,field,value,placeholder='') {
  return `<input type="number" step="any" data-support-id="${esc(s.siteId)}" data-support-field="${field}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
}

export function bindContinuousSpanEvents(host, state, actions, analysis=null) {
  bindDistributedLoadInputs(host,state.spanInput,actions);
  if (typeof host?.querySelector !== 'function') return;
  bindVariableSectionEvents(host,state,actions,analysis?.model);
  host.querySelector('#span-support-undo')?.addEventListener('click',()=>actions.undoSpanSupportEdit?.());
  host.querySelector('#span-support-redo')?.addEventListener('click',()=>actions.redoSpanSupportEdit?.());
  host.querySelectorAll('[data-span-support-position]').forEach(el=>el.addEventListener('change',()=>{const m=analysis?.model,s=m?.supports[Number(el.dataset.spanSupportPosition)],x=el.value===''?NaN:Number(el.value)*1000;if(!s)return;try{const patch=editSupportLayout(m,state.spanInput,{type:'MOVE',siteId:s.siteId,chainageMm:x});const i=patch.supportPositionsCsv.split(',').map(Number).findIndex(p=>Math.abs(p-x/1000)<1e-9);host.querySelector('[data-span-workstation]')?.dispatchEvent(new CustomEvent('span-support-target',{bubbles:true,detail:{siteId:i===0?'S1 (Anchor)':'S'+(i+1),chainageMm:x}}));(actions.commitSpanSupportEdit??actions.updateSpanInput)(patch);}catch(e){el.value=String(s.chainageMm/1000);const msg=host.querySelector('#span-drawing-message');if(msg)msg.textContent=e.message;}}));
  host.querySelectorAll('[data-span-bay-index]').forEach(el=>el.addEventListener('change',()=>{
    const m=analysis?.model,i=Number(el.dataset.spanBayIndex),length=Number(el.value);if(!m||!m.supports[i+1])return;
    try{if(!(length>0))throw Error('Enter a positive bay length.');const explicit=state.spanInput?.supportLayoutMode==='EXPLICIT'||m.supportPositionsCsv.trim();
      if(explicit){const patch=editSupportLayout(m,state.spanInput,{type:'MOVE',siteId:m.supports[i+1].siteId,chainageMm:m.supports[i].chainageMm+length*1000});(actions.commitSpanSupportEdit??actions.updateSpanInput)(patch);}
      else {const lengths=m.spansCsv.trim().split(/[,\s]+/);lengths[i]=String(length);(actions.commitSpanSupportEdit??actions.updateSpanInput)(reconcileAutomaticLayout(m,state.spanInput,lengths.join(',')));}
    }catch(e){const msg=host.querySelector('#span-drawing-message');if(msg)msg.textContent=e.message;}
  }));
  host.querySelector('#span-actual-right-overhang')?.addEventListener('change',e=>{const m=analysis?.model,last=m?.supports.at(-1),v=e.target.value===''?null:Number(e.target.value);if(!last)return;const next=v==null?null:m.overhangM+v-(m.endMm-last.chainageMm)/1000;(actions.commitSpanSupportEdit??actions.updateSpanInput)({overhangM:next});});
  host.querySelector('#span-support-auto')?.addEventListener('click',()=>{const m=analysis?.model;if(m)(actions.commitSpanSupportEdit??actions.updateSpanInput)(reconcileAutomaticLayout(m,state.spanInput,m.spansCsv,true));});
  host.querySelector('#span-support-positions')?.addEventListener('change',e=>{const m=analysis?.model;if(!m)return;const patch=reconcileSupportChainages(m,state.spanInput,e.target.value);(actions.commitSpanSupportEdit??actions.updateSpanInput)(patch);});
  host.querySelector('#span-export-svg')?.addEventListener('click',()=>{
    const source=host.querySelector('.pipe-span-physical-drawing svg'),message=host.querySelector('#span-drawing-message');if(!source){if(message)message.textContent='No current drawing is available to export.';return;}
    const copy=source.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
    const fullHeight=copy.dataset.fullHeight;
    if(fullHeight){copy.setAttribute('viewBox','0 0 960 '+fullHeight);copy.querySelector('[data-beam-background]')?.setAttribute('height',fullHeight);copy.querySelectorAll('[data-diagram-panel],[data-beam-footer]').forEach(g=>{g.removeAttribute('transform');g.removeAttribute('style');});copy.querySelectorAll('.span-selected-support,.span-entity-selected').forEach(g=>g.classList.remove('span-selected-support','span-entity-selected'));copy.querySelectorAll('[data-span-move-preview]').forEach(g=>g.remove());}
    copy.querySelectorAll('[data-span-move-preview]').forEach(g=>g.remove());
    const href=URL.createObjectURL(new Blob([copy.outerHTML],{type:'image/svg+xml'}));
    const a=document.createElement('a');a.href=href;a.download='pipe-span-engineering.svg';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);if(message)message.textContent='Exported complete engineering drawing (all diagrams).';
  });
  host.querySelectorAll?.('[data-support-field]').forEach(el=>el.addEventListener('change',()=>{
    const id=el.dataset.supportId,field=el.dataset.supportField;
    const value=el.type==='checkbox'?el.checked:field==='lateralRestraint'?el.value:el.value===''&&field==='stiffnessNPerMm'?null:el.value===''?null:Number(el.value);
    const old=state.spanInput?.supportOverrides||{};
    actions.updateSpanInput({supportOverrides:{...old,[id]:{...old[id],[field]:value}}});
  }));
  host.querySelectorAll?.('[data-span-ei]').forEach(el=>el.addEventListener('change',()=>{
    actions.updateSpanInput({spanEIOverrides:{...state.spanInput?.spanEIOverrides,[el.dataset.spanEi]:el.value===''?null:Number(el.value)}});
  }));
  host.querySelector('#span-point-add')?.addEventListener('click',()=>actions.updateSpanInput({pointLoads:[...(state.spanInput?.pointLoads||[]),{chainageM:null,forceN:null,momentNmm:null}]}));
  host.querySelectorAll?.('[data-point-delete]').forEach(el=>el.addEventListener('click',()=>actions.updateSpanInput({pointLoads:(state.spanInput?.pointLoads||[]).filter((_,i)=>i!==Number(el.dataset.pointDelete))})));
  host.querySelectorAll?.('[data-point-field]').forEach(el=>el.addEventListener('change',()=>actions.updateSpanInput({pointLoads:(state.spanInput?.pointLoads||[]).map((p,i)=>i===Number(el.dataset.pointIndex)?{...p,[el.dataset.pointField]:el.value===''?null:Number(el.value)}:p)})));
  host.querySelector('#span-section-sync')?.addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) { actions.updateSpanInput({ linkedSectionLineId: '',rackLineSource:null }); return; }
    const line = (state.sectionDesigner?.lines || []).find((l) => l.id === id);
    if (!line) return;
    actions.updateSpanInput(mapSectionLineToSpanPatch(line,state.sectionDesigner?.globalSettings,{pipeRows:state.livePipeCatalogRows??state.pipeCatalogRows??[]}));
  });
  host.querySelector('#span-section-refresh')?.addEventListener('click',()=>{const line=(state.sectionDesigner?.lines??[]).find(l=>l.id===state.spanInput.linkedSectionLineId);if(line)actions.updateSpanInput(mapSectionLineToSpanPatch(line,state.sectionDesigner.globalSettings,{pipeRows:state.livePipeCatalogRows??state.pipeCatalogRows??[]}));});
  host.querySelector('#span-cont-csv')?.addEventListener('change', (e) => {
    const m=analysis?.model,inp=state.spanInput;if(!m)return;
    const explicit=inp.supportLayoutMode==='EXPLICIT'||m.supportPositionsCsv.trim();
    (actions.commitSpanSupportEdit??actions.updateSpanInput)(explicit?{continuousSpansCsv:e.target.value}:reconcileAutomaticLayout(m,inp,e.target.value));
  });
  host.querySelector('#span-cont-overhang')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ overhangM: e.target.value===''?null:Number(e.target.value) });
  });
}
