import {bindDrawingSelection} from './drawingSelection.js';
import {escapeSvgText as esc} from '../svg/safe.js';
const views=new WeakMap();
const modes=[['sizing','Pipe Support Span'],['analysis','Beam analysis'],['vibration','Vibration / FIT'],['compare','Case comparison'],['optimize','Optimize'],['report','Calculation report']];
const editors=[['pipe','Pipe'],['supports','Supports'],['loads','Loads'],['advanced','Advanced']];
const results=[['reactions','Reactions'],['sections','Sections'],['stress','Stress'],['bearing','Bearing'],['formula','Formula trace'],['diagnostics','Diagnostics']];
const legacy=/^Legacy span coefficients and reference tables have not been independently verified/;
const basisNote=/^Repository SPL2 modulus curve:/;
const fmt=(n,d=3)=>Number.isFinite(n)?n.toFixed(d):'—';
export function spanViewState(state){
  if(!views.has(state))views.set(state,{mode:'analysis',editor:'pipe',result:'reactions',inputCollapsed:false,mobileInputs:false,mobileResults:false,diagram:null,diagramExplicit:false,zoom:'1',fit:false,pan:false,support:'',station:0,details:new Set(),scroll:{}});
  return views.get(state);
}
const tabs=(name,items)=>'<div class="span-tabs span-'+name+'-tabs" role="tablist" aria-label="'+name+'">'+items.map(([id,label])=>'<button type="button" role="tab" data-span-'+name+'="'+id+'" '+(id==='compare'&&name==='mode'?'id="span-case-compare" ':'')+'aria-selected="false" aria-controls="span-'+name+'-'+id+'">'+label+'</button>').join('')+'</div>';
const panel=(name,id,body)=>'<section id="span-'+name+'-'+id+'" data-span-'+name+'-panel="'+id+'" role="tabpanel" hidden>'+body+'</section>';
const metric=(label,value,unit,sub='')=>'<div class="span-metric" title="'+esc([label,value+' '+unit,sub].filter(Boolean).join(' · '))+'"><span>'+esc(label)+'</span><div class="span-metric-value"><strong>'+esc(value)+' <small>'+esc(unit)+'</small></strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div></div>';
const kv=(label,value)=>'<div class="span-result-line"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
export function spanSummary(a){
  const {basis,model,result:r,stress,supports}=a;
  const bays=supports.slice(1).map((s,i)=>(s.chainageMm-supports[i].chainageMm)/1000);
  const peakStress=stress.peakStress?.stressMPa,def=r.maxDisplacement?.displacementMm,util=stress.peakUtilization?.utilization;
  const exceed=r.status==='CALCULATED'&&(!!a.thermal?.combinedExceeds||(util??0)>1||(Number.isFinite(def)&&Math.abs(def)>basis.constants.allowableDeflectionMm));
  const bearing=supports.some(s=>s.bearing&&s.bearing.stressMPa>s.bearing.allowableMPa);
  const lifted=r.releasedSiteIds?.length??0;
  const alerts=[...new Set(a.warnings??[])].filter(w=>!legacy.test(w)&&!basisNote.test(w));
  return {longest:bays.length?Math.max(...bays):null,stress:Number.isFinite(peakStress)?Math.abs(peakStress):null,deflection:Number.isFinite(def)?Math.abs(def):null,exceed,bearing,lifted,alerts,calculated:r.status==='CALCULATED',status:r.status,loadPartial:a.loadCoverage?.status==='PARTIAL',util};
}
function renderDiagnostics(a,s,regions){
  const {basis,model,result:r}=a;
  const notices=[...new Set([...(a.warnings??[]).filter(w=>!legacy.test(w)),...(model.notices??[]),...(r.releasedSiteIds??[]).map(id=>id+': lift-off'),...a.supports.filter(x=>x.bearing&&x.bearing.stressMPa>x.bearing.allowableMPa).map(x=>x.siteId+': bearing estimate exceeds selected limit')])];
  return '<div class="span-result-grid">'+kv('Solution',r.status)+kv('Contact iterations',r.iterations??'—')+kv('Force residual (N)',Number.isFinite(r.forceResidualN)?r.forceResidualN.toExponential(3):'—')+kv('Moment residual (N·mm)',Number.isFinite(r.unresolvedMomentNmm)?r.unresolvedMomentNmm.toExponential(3):'—')+kv('Geometry basis',basis.engineering?.geometryBasis??'—')+kv('Modulus basis',basis.engineering?.modulusSource??'—')+'</div>'+
    (s.exceed?'<p class="span-warning">One or more selected bending / deflection / combined stress limits exceeded.</p>':'')+
    (notices.length?'<ul class="span-diagnostics">'+notices.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>':'')+
    '<details class="span-optional"><summary>Calculation basis and sign conventions</summary><dl class="span-basis"><dt>Spacing basis</dt><dd>Legacy reference coefficients; original workbook and standard reconciliation pending.</dd><dt>Material / design basis</dt><dd>User-editable density, modulus and limits.</dd><dt>Local bearing</dt><dd>Legacy indentation estimate, not a shell-code check.</dd><dt>Sign</dt><dd>Force downward; applied moment counterclockwise; displacement and settlement upward. Blank spring = rigid.</dd><dt>Sections / components</dt><dd>'+esc(regions.notes)+'</dd>'+(regions.linked?'<dt>Linked line</dt><dd>Geometry snapshot; actual supports must be entered.</dd>':'')+'</dl></details>';
}
export function renderSpanLayout(o){
  const {state,input,result,analysis,regions:r,vibrationInputs='',toolbar,pipe,advanced,sizingCards,sizingResults,sketch,detail,trace,physicalTrace='',handoff,designPanel='',batchPanel='',revisionPanel='',governingPanel=''}=o,s=spanSummary(analysis);
  const status=!s.calculated?'Review input':s.exceed||s.bearing?'Limits exceeded':s.lifted?'Lift-off':s.loadPartial?'Partial loads':s.alerts.length?'Review':'Calculated';
  const diagCount=s.alerts.length+(s.exceed?1:0)+(s.bearing?1:0)+(s.lifted?1:0);
  const diagnostics=renderDiagnostics(analysis,s,r);
  const sizingDiagnostics='<div class="span-result-grid">'+kv('Sizing status',result.status)+kv('Geometry basis',result.engineering?.geometryBasis??'—')+kv('Modulus basis',result.engineering?.modulusSource??'—')+'</div>'+((result.warnings??[]).filter(w=>!legacy.test(w)).map(w=>'<p class="span-warning">'+esc(w)+'</p>').join(''));
  const sizingKpis='<div class="span-kpis" data-span-scope="sizing" hidden>'+metric('Allowable spacing',fmt(result.governingSpanM),'m',input.beamMethod)+metric('Minimum across methods',fmt(result.leastAllowableSpanM),'m')+metric('Reference spacing',fmt(result.qmsReferenceM),'m')+metric('Active weight',fmt(result.totalWeightNPerM),'N/m')+'<button type="button" class="span-status" data-span-open-diagnostics><span>Sizing status</span><strong>'+esc(result.status==='CALCULATED'?'Calculated':'Review input')+'</strong></button></div>';
  return '<div class="pipe-span-shell span-workstation no-calculator-rail" data-span-workstation><section class="pipe-span-main">'+toolbar+'<div class="span-overview-row" data-span-overview-row>'+tabs('mode',modes)+'<div class="span-kpis" data-span-scope="physical">'+metric('Allowable base span',fmt(result.governingSpanM),'m',input.beamMethod)+metric('Longest support bay',fmt(s.longest),'m')+metric('Peak bending stress',fmt(s.stress,2),'MPa',Number.isFinite(s.util)?fmt(s.util*100,1)+'% utilization':'')+metric('Peak deflection',fmt(s.deflection),'mm', 'Limit '+fmt(result.constants.allowableDeflectionMm,1)+' mm')+
    '<button type="button" id="span-diagnostic-shortcut" class="span-status '+(!s.calculated||s.exceed||s.bearing||s.lifted||s.alerts.length?'span-attention':'')+'" data-span-solution="'+esc(s.status)+'" data-limits-exceeded="'+s.exceed+'"><span>Beam status</span><strong>'+esc(status)+'</strong><small>'+diagCount+' diagnostics</small></button></div>'+sizingKpis+'</div><div class="pipe-span-scroll span-scroll">'+
    (s.exceed?'<div class="span-limit-strip" data-span-scope="physical" role="status">⚠ Selected bending / deflection / combined stress limit exceeded <button type="button" data-span-open-diagnostics>Details</button></div>':'')+
    '<div class="span-work-area" data-span-work-area><aside class="span-input-rail"><div class="span-region-head span-drawer-head"><h4>Inputs</h4><button type="button" id="span-input-toggle" aria-expanded="true">Collapse</button></div><div class="span-input-body">'+tabs('editor',editors)+handoff+
      panel('editor','pipe',pipe+'<div data-span-scope="physical">'+r.sections+'</div>')+panel('editor','supports',r.supportsEditor)+panel('editor','loads',r.loads)+panel('editor','advanced',advanced+'<div data-span-scope="physical">'+r.stiffness+'</div>')+
    '</div></aside><main class="span-canvas" data-continuous-span="true">'+panel('mode','sizing','<div class="span-region-head"><h4>Pipe Support Span</h4><button type="button" id="span-detail-toggle" aria-pressed="'+input.showDetailed+'">Schedule comparison</button></div>'+sizingCards+'<div class="span-sizing-sketch" data-span-sizing-drawing>'+sketch+'</div>'+sizingResults+detail+batchPanel)+panel('mode','analysis',governingPanel+'<div data-span-drawing-slot="analysis"><div data-span-live-drawing>'+r.drawing+'</div></div>')+panel('mode','vibration',vibrationInputs+'<div id="span-vibration-results"></div>')+panel('mode','compare','<h4>Gravity cases</h4><div id="span-compare-content"></div>')+panel('mode','optimize',designPanel)+panel('mode','report','<h4>Calculation report</h4>'+revisionPanel+'<div class="span-report-tools"><button type="button" data-span-report-action="span-export-report">↓ HTML</button><button type="button" data-span-report-action="span-export-csv">↓ CSV</button><button type="button" data-span-report-action="span-export-results">↓ JSON</button></div>'+sizingResults+'<h4>Physical engineering results</h4>'+r.reactions.replace(/data-span-reaction-index=/g,'data-report-reaction-index=')+r.sectionResults+r.stressResults+r.bearing+'<h4>Formula trace — sizing</h4><div class="formula-trace-frame" data-formula-trace-frame><div class="span-table-scroll">'+trace+'</div><div class="formula-trace-watermark" aria-hidden="true">Preview only</div></div><h4>Formula trace — physical beam</h4><div class="formula-trace-frame" data-formula-trace-frame><div class="span-table-scroll">'+physicalTrace+'</div><div class="formula-trace-watermark" aria-hidden="true">Preview only</div></div><h4>Vibration and FIT — three cases</h4><div class="formula-trace-frame" data-formula-trace-frame><div class="span-table-scroll" id="span-report-vibration-trace"></div><div class="formula-trace-watermark" aria-hidden="true">Preview only</div></div>'+diagnostics)+'</main></div>'+
    '<section class="span-result-rail"><div class="span-region-head span-drawer-head"><h4>Results</h4><button type="button" id="span-results-toggle" aria-expanded="true">Collapse</button></div><div class="span-result-body">'+tabs('result',results)+panel('result','reactions',r.reactions)+panel('result','sections',r.sectionResults+r.componentResults)+panel('result','stress',r.stressResults)+panel('result','bearing',r.bearing)+panel('result','formula','<div class="formula-trace-frame" data-formula-trace-frame><div class="span-table-scroll" data-span-scope="sizing" hidden>'+trace+'</div><div class="span-table-scroll" data-span-scope="physical">'+physicalTrace+'</div><div class="formula-trace-watermark" aria-hidden="true">Preview only</div></div>')+panel('result','diagnostics','<div data-span-scope="physical">'+diagnostics+'</div><div data-span-scope="sizing" hidden>'+sizingDiagnostics+'</div>')+'</div></section></div></section></div>';
}
const valid=(items,id)=>items.some(x=>x[0]===id);
function controlKey(el){
  if(el.id)return 'id:'+el.id;
  for(const kind of ['section','component','point','distributed'])if(el.dataset[kind+'Field']!=null)return [kind,el.dataset[kind+'Index'],el.dataset[kind+'Field']].join(':');
  if(el.dataset.supportField)return ['support',el.dataset.supportId,el.dataset.supportField].join(':');
  if(el.dataset.spanEi!=null)return 'ei:'+el.dataset.spanEi;
  if(el.dataset.fitField)return 'fit:'+el.dataset.fitField;
  return '';
}
export function captureSpanFocus(host,view){
  const root=host.querySelector?.('[data-span-workstation]'),active=host.ownerDocument?.activeElement;
  if(!root||!active||!root.contains(active)){view.focus=null;return;}
  const key=controlKey(active);
  view.focus=key?{key,draft:active.dataset.spanDirty==='true'?active.value:undefined,start:active.selectionStart,end:active.selectionEnd}:null;
}
export function bindSpanLayout(host,view,analysis,renderCases,renderVibration=()=> '',renderReportTrace=()=> ''){
  const root=host.querySelector?.('[data-span-workstation]');if(!root)return;
  const $=sel=>root.querySelector(sel),all=sel=>[...root.querySelectorAll(sel)],on=(sel,event,fn)=>$(sel)?.addEventListener(event,fn);
  const mobile=()=>typeof matchMedia==='function'&&matchMedia('(max-width: 760px)').matches;
  const allowed=(kind,id)=>view.mode!=='sizing'||kind==='mode'||(kind==='editor'?['pipe','advanced']:['formula','diagnostics']).includes(id);
  const toggle=(kind,id,items)=>{
    if(!valid(items,id)||!allowed(kind,id))return;
    view[kind]=id;
    for(const b of all('[data-span-'+kind+']')){const active=b.dataset['span'+kind[0].toUpperCase()+kind.slice(1)]===id;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;}
    for(const p of all('[data-span-'+kind+'-panel]'))p.hidden=p.getAttribute('data-span-'+kind+'-panel')!==id;
    if(kind==='mode'){
      root.dataset.activeMode=id;
      for(const el of all('[data-span-scope]'))el.hidden=el.dataset.spanScope==='sizing'?id!=='sizing':id==='sizing';
      for(const [group,entries] of [['editor',editors],['result',results]]){
        for(const b of all('[data-span-'+group+']'))b.hidden=!allowed(group,b.getAttribute('data-span-'+group));
        if(!allowed(group,view[group]))view[group]=group==='editor'?'pipe':'formula';
        toggle(group,view[group],entries);
      }
    }
    if(kind==='mode'&&id==='vibration'){const p=$('#span-vibration-results');if(p&&!p.dataset.loaded){p.innerHTML=renderVibration();p.dataset.loaded='true';}}
    if(kind==='mode'&&id==='report'){const p=$('#span-report-vibration-trace');if(p&&!p.dataset.loaded){p.innerHTML=renderReportTrace();p.dataset.loaded='true';}}
    if(kind==='mode'&&id==='compare'){const p=$('#span-compare-content');if(p&&!p.dataset.loaded){p.innerHTML=renderCases();p.dataset.loaded='true';}}
  };
  for(const [kind,items] of [['mode',modes],['editor',editors],['result',results]]){
    for(const b of all('[data-span-'+kind+']')){
      const id=b.getAttribute('data-span-'+kind);
      b.addEventListener('click',()=>toggle(kind,id,items));
      b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const active=items.filter(x=>allowed(kind,x[0])),i=active.findIndex(x=>x[0]===id),n=e.key==='Home'?0:e.key==='End'?active.length-1:(i+(e.key==='ArrowRight'?1:active.length-1))%active.length;toggle(kind,active[n][0],items);$('[data-span-'+kind+'="'+active[n][0]+'"]')?.focus();});
    }
    toggle(kind,view[kind],items);
  }
  const syncDrawers=()=>{
    root.dataset.inputCollapsed=String(view.inputCollapsed);
    root.dataset.mobileInputs=String(view.mobileInputs);root.dataset.mobileResults=String(view.mobileResults);root.dataset.resultsCollapsed=String(!!view.resultsCollapsed);
    for(const [id,open] of [['input',mobile()?view.mobileInputs:!view.inputCollapsed],['results',mobile()?view.mobileResults:!view.resultsCollapsed]]){
      const b=$('#span-'+id+'-toggle');b.setAttribute('aria-expanded',String(open));b.textContent=open?'Collapse':'Expand';
    }
  };
  syncDrawers();on('#span-input-toggle','click',()=>{if(mobile())view.mobileInputs=!view.mobileInputs;else view.inputCollapsed=!view.inputCollapsed;syncDrawers();});
  on('#span-results-toggle','click',()=>{if(mobile())view.mobileResults=!view.mobileResults;else view.resultsCollapsed=!view.resultsCollapsed;syncDrawers();});
  const reveal=(kind,id,items)=>{if(kind==='editor'){view.inputCollapsed=false;view.mobileInputs=true;}else{view.resultsCollapsed=false;view.mobileResults=true;}syncDrawers();toggle(kind,id,items);};
  const diagnostic=()=>{reveal('result','diagnostics',results);$('#span-result-diagnostics')?.scrollIntoView({block:'nearest'});};
  on('#span-diagnostic-shortcut','click',diagnostic);all('[data-span-open-diagnostics]').forEach(b=>b.addEventListener('click',diagnostic));
  on('#span-view-settings','click',()=>{reveal('editor','advanced',editors);$('#span-view-settings')?.setAttribute('aria-pressed','true');});
  on('#span-fullscreen','click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen?.();else if(root.requestFullscreen)await root.requestFullscreen();else throw Error('Fullscreen unavailable');}catch(error){const msg=$('#span-drawing-message');if(msg)msg.textContent=error.message;}finally{$('#span-fullscreen')?.setAttribute('aria-pressed',String(document.fullscreenElement===root));}});
  all('[data-span-report-action]').forEach(b=>b.addEventListener('click',()=>$('#'+b.dataset.spanReportAction)?.click()));
  const select=$('#span-support-select'),chain=$('#span-inspect-chainage');
  const syncSupport=(id,revealEditor=false)=>{
    const validId=analysis.model.supports.some(s=>s.siteId===id);
    view.support=validId?id:'';
    if(select)select.value=view.support;
    for(const p of all('[data-span-support-properties]'))p.hidden=p.dataset.spanSupportProperties!==view.support;
    for(const b of all('[data-span-support-pick]'))b.setAttribute('aria-pressed',String(b.dataset.spanSupportPick===view.support));
    for(const g of all('.pipe-span-physical-drawing svg [data-support-id]'))g.classList.toggle('span-selected-support',g.dataset.supportId===view.support);
    if(revealEditor&&validId)reveal('editor','supports',editors);
  };
  syncSupport(analysis.model.supports.some(s=>s.siteId===view.support)?view.support:analysis.model.supports[0]?.siteId);
  on('#span-support-select','change',e=>{syncSupport(select.value,!e.detail?.drag);view.station=Number(chain.value);});
  root.addEventListener('span-support-selected',()=>{if(view.support)reveal('editor','supports',editors);});
  all('[data-span-support-pick]').forEach(b=>b.addEventListener('click',()=>{select.value=b.dataset.spanSupportPick;select.dispatchEvent(new Event('change',{bubbles:true}));}));
  if(chain){chain.value=Number.isFinite(view.station)?view.station:'';chain.dispatchEvent(new Event('input'));chain.addEventListener('input',()=>{view.station=chain.value===''?null:Number(chain.value);});}
  const svg=$('.pipe-span-physical-drawing svg'),viewport=$('.pipe-span-physical-drawing');
  bindDrawingSelection(svg,analysis.model,{root,view,revealEditor:id=>reveal('editor',id,editors),revealResult:id=>reveal('result',id,results),syncSupport,inspect:x=>{chain.value=x/1000;chain.dispatchEvent(new Event('input'));}});
  root.addEventListener('span-support-target',e=>{view.support=e.detail.siteId;view.station=e.detail.chainageMm/1000;});
  on('#span-show-mesh','change',e=>{view.mesh=e.target.checked;svg?.querySelectorAll('[data-span-mesh-line]').forEach(x=>x.setAttribute('visibility',view.mesh?'visible':'hidden'));});
  if($('#span-show-mesh'))$('#span-show-mesh').checked=!!view.mesh;
  if(view.mesh)svg?.querySelectorAll('[data-span-mesh-line]').forEach(x=>x.setAttribute('visibility','visible'));
  let applyFit=()=>{};
  const chooseDiagram=id=>{
    if(!['all','shearN','momentNmm','displacementMm','stressMPa'].includes(id))return;
    view.diagram=id;all('[data-span-diagram]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.spanDiagram===id)));
    if(!svg)return;const full=Number(svg.dataset.fullHeight);if(!(full>0))return;
    const groups=[...svg.querySelectorAll('[data-diagram-panel]')],visible=groups.filter(g=>id==='all'||g.dataset.diagramPanel===id),height=!groups.length||id==='all'?full:400;
    for(const g of groups){g.style.display=visible.includes(g)?'':'none';if(id==='all')g.removeAttribute('transform');else g.setAttribute('transform','translate(0 '+(290-Number(g.dataset.panelY))+')');}
    svg.setAttribute('viewBox','0 0 960 '+height);svg.querySelector('[data-beam-background]')?.setAttribute('height',height);
    const foot=svg.querySelector('[data-beam-footer]');if(foot)id==='all'?foot.removeAttribute('transform'):foot.setAttribute('transform','translate(0 '+(height-full)+')');
    applyFit();
  };
  chooseDiagram(view.diagram??'momentNmm');
  all('[data-span-diagram]').forEach(b=>b.addEventListener('click',()=>{view.diagramExplicit=true;chooseDiagram(b.dataset.spanDiagram);}));
  const zoom=$('#span-drawing-zoom'),card=svg?.closest('.svg-card'),levels=['1','1.5','2','3'];
  applyFit=()=>{if(!view.fit||!card||!viewport)return;card.style.minWidth='0';card.style.width='100%';};
  const setZoom=(v,fit=false)=>{view.zoom=v;view.fit=fit;if(zoom)zoom.value=v;if($('#span-zoom-out'))$('#span-zoom-out').disabled=v===levels[0];if($('#span-zoom-in'))$('#span-zoom-in').disabled=v===levels.at(-1);if(card){card.style.width=Number(v)*100+'%';card.style.minWidth='0';}if(fit){view.scroll.drawing=0;view.scroll.drawingY=0;if(viewport){viewport.scrollLeft=0;viewport.scrollTop=0;}applyFit();}};
  setZoom(view.zoom,view.fit);on('#span-drawing-zoom','change',()=>setZoom(zoom.value));on('#span-fit','click',()=>setZoom('1',true));on('#span-zoom-in','click',()=>setZoom(levels[Math.min(3,levels.indexOf(view.zoom)+1)]));on('#span-zoom-out','click',()=>setZoom(levels[Math.max(0,levels.indexOf(view.zoom)-1)]));
  const setPan=v=>{view.pan=v;$('#span-pan')?.setAttribute('aria-pressed',String(v));$('#span-select-mode')?.setAttribute('aria-pressed',String(!v));if(viewport)viewport.dataset.pan=String(v);};
  setPan(view.pan);on('#span-pan','click',()=>setPan(true));on('#span-select-mode','click',()=>setPan(false));
  let drag=null;
  if(viewport){
    viewport.addEventListener('pointerdown',e=>{if(!view.pan||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:viewport.scrollLeft,t:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);e.stopPropagation();e.preventDefault();},true);
    viewport.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;viewport.scrollLeft=drag.l+drag.x-e.clientX;viewport.scrollTop=drag.t+drag.y-e.clientY;e.stopPropagation();},true);
    for(const evt of ['pointerup','pointercancel'])viewport.addEventListener(evt,e=>{if(drag?.id===e.pointerId){drag=null;e.stopPropagation();}},true);
    viewport.scrollLeft=view.fit?0:view.scroll.drawing??0;viewport.scrollTop=view.fit?0:view.scroll.drawingY??0;viewport.addEventListener('scroll',()=>{view.scroll.drawing=viewport.scrollLeft;view.scroll.drawingY=viewport.scrollTop;},{passive:true});
    svg?.addEventListener('pointerup',()=>{view.station=chain.value===''?null:Number(chain.value);});
  }
  // Preserve expanded input sections and scroll on engineering rerenders; no solver invocation for UI-only navigation.
  all('.span-optional').forEach((el,i)=>{const key=el.closest('[data-span-editor-panel]')?.dataset.spanEditorPanel+':'+i;el.open=view.details.has(key);el.addEventListener('toggle',()=>{el.open?view.details.add(key):view.details.delete(key);});});
  let wasMobile=mobile();const responsive=()=>{const next=mobile();if(next===wasMobile)return;wasMobile=next;syncDrawers();if(!view.diagramExplicit)chooseDiagram('momentNmm');};
  if(typeof ResizeObserver==='function'){view.resizeObserver?.disconnect();const observer=new ResizeObserver(()=>{if(!root.isConnected){observer.disconnect();return;}responsive();applyFit();});view.resizeObserver=observer;observer.observe(root);if(viewport)observer.observe(viewport);}
  for(const [key,sel] of [['main','.span-scroll'],['input','.span-input-body'],['results','.span-result-body']]){const sc=$(sel);if(sc){sc.scrollTop=view.scroll[key]??0;sc.addEventListener('scroll',()=>{view.scroll[key]=sc.scrollTop;},{passive:true});}}
  for(const frame of all('[data-formula-trace-frame]')){for(const evt of ['selectstart','copy','cut'])frame.addEventListener(evt,e=>e.preventDefault());}
  for(const control of all('input:not([type=file]),select')){control.addEventListener('input',()=>{control.dataset.spanDirty='true';});control.addEventListener('change',()=>{delete control.dataset.spanDirty;});}
  const focus=view.focus;view.focus=null;if(focus){const el=all('button,input,select').find(e=>controlKey(e)===focus.key);if(el?.getClientRects().length){if(focus.draft!==undefined){el.value=focus.draft;el.dataset.spanDirty='true';}el.focus({preventScroll:true});if(focus.start!=null)try{el.setSelectionRange(focus.start,focus.end);}catch{}}}
}
