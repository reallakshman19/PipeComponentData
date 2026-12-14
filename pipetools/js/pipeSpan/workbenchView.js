import {validationAsset} from '../reports/benchmarkAssets.js';
import {benchmarkUnlocked,requestBenchmarkAccess} from '../reports/benchmarkAccess.js';
import {createRackSpanStudy} from './rackSpanExchange.js';
import {escapeSvgText as esc} from '../svg/safe.js';
import {createSpanProject,parseSpanProject} from './project.js';
import {gravityCaseEnvelope} from './caseEnvelope.js';
import {compareGravityCases} from './spanAnalysis.js';
import {spanReportData,spanCsv,spanHtmlReport} from './report.js';
import {bindDrawingTools} from './drawingTools.js';
const fmt=(n,d=3)=>Number.isFinite(n)?Number(n.toFixed(d)):'—';
const download=(name,content,type)=>{
  const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const caseTable=cases=>'<div style="overflow-x:auto"><table class="pipe-span-table"><thead><tr>'+['Case','Status','Temp °C','Density kg/m³','Base E MPa','Base allowable MPa','Gravity N','Peak |R| N','Moment kN·m','Deflection mm','Stress MPa','Utilization %','Governing section','Local E MPa','Local allowable MPa','Thermal axial MPa','Combined MPa','Euler screen ratio','f1 Hz','f2 Hz','f3 Hz','FIT LOF','Refined LOF','Released'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+cases.map(c=>'<tr data-span-case="'+c.name+'">'+[c.name,c.loadCoverage?.status==='PARTIAL'&&c.status==='CALCULATED'?'PARTIAL':c.status,fmt(c.temperatureC),fmt(c.fluidDensityKgM3),fmt(c.E_MPa),fmt(c.allowableStressMPa),fmt(c.totalForceN),fmt(c.maxReactionN),fmt(c.maxMomentNmm==null?null:c.maxMomentNmm/1e6),fmt(c.maxDisplacementMm),fmt(c.peakStressMPa),fmt(c.utilization==null?null:c.utilization*100),c.governingSection?.id??'—',fmt(c.governingSection?.E_MPa),fmt(c.governingSection?.allowableStressMPa),fmt(c.thermalAxialStressMPa),fmt(c.combinedNormalStressMPa),fmt(c.stability?.governing?.utilization),...[0,1,2].map(i=>fmt(c.vibration?.frequency.modes[i]?.frequencyHz)),fmt(c.vibration?.fit.governing?.lof),fmt(c.vibration?.fit.governingRefined?.refinedLof),c.releasedSiteIds.join(', ')||'—'].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+cases.flatMap(c=>c.warnings.filter(w=>!w.startsWith('Legacy span coefficients and reference tables have not been independently verified')).map(w=>'<p class="warn">'+esc(c.name+': '+w)+'</p>')).join('')+'</div>';
export function renderSpanWorkbench(state){
  const meta=state.spanProjectMetadata??{};
  const tool=(id,label,title=label)=>'<button type="button" id="'+id+'" title="'+title+'" aria-label="'+title+'">'+label+'</button>';
  return '<header class="span-toolbar"><strong class="span-title">Pipe Support Span</strong><div class="span-file-actions">'+
    tool('span-new-project','New')+tool('span-open-file','Open')+tool('span-save-file','Save','Save project file')+'<input type="file" id="span-project-file" accept=".json,application/json" hidden>'+
    '<details class="span-menu" id="span-export-menu"><summary>Export ▾</summary><div>'+tool('span-export-report','Report HTML')+tool('span-export-csv','Results CSV')+tool('span-export-results','Results JSON')+'<a href="'+esc(validationAsset('pipe-span-record.html'))+'" target="_blank" rel="noopener" id="span-validation-view">Validation record (HTML)</a><a id="span-validation-download" href="'+esc(validationAsset('pipe-span-proof.zip'))+'" download="pipe-span-validation.zip" title="Original released-revision engineering evidence">Original evidence ZIP</a></div></details>'+
    '<details class="span-menu" id="span-project-menu"><summary aria-label="Project options" title="Project options">⋯</summary><div>'+tool('span-save-browser','Save in browser')+tool('span-restore-browser','Restore browser project')+(state.spanProjectAssets?tool('span-use-live','Switch to live catalogue'):'')+'</div></details></div>'+
    '<div class="span-project-strip"><label>Project <input id="span-project-name" value="'+esc(meta.name??'Pipe Support Span project')+'"></label><label>Rev / Ref <input id="span-project-reference" value="'+esc(meta.reference??'')+'"></label><label>Case <select id="span-gravityCase">'+['OPERATING','HYDROTEST','EMPTY'].map(v=>'<option '+(v===(state.spanInput?.gravityCase??'OPERATING')?'selected':'')+'>'+v+'</option>').join('')+'</select></label><span class="span-small span-source-badge" id="span-source-mode" title="'+(state.spanProjectAssets?'Saved source snapshot':'Live catalogue')+'">'+(state.spanProjectAssets?'Saved source snapshot':'Live catalogue')+'</span><span class="span-small">SI · mm / kN</span><output id="span-project-message" role="status" aria-live="polite"></output></div>'+
    '<div class="span-toolbar-utilities"><button type="button" class="span-proof-link" id="span-validation-library" title="Engineering benchmarks for the current calculation tab" aria-label="Open engineering benchmark library"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6m-5 0v6L4.5 18a2 2 0 0 0 1.7 3h9.6M14 3v6l3 5M7 14h8m4 2v6m-3-3 3 3 3-3"/></svg><span>Validation</span></button>'+
    '<button type="button" id="span-view-settings" title="Calculation inputs and advanced settings" aria-label="Advanced settings">⚙</button><button type="button" id="span-fullscreen" title="Expand workstation" aria-label="Expand workstation">⛶</button></div></header>';

}
function envelopeTable(e){
 const display=(g,unit)=>g==null?'—':fmt(unit==='N·mm'?g.value/1e6:unit==='N'?g.value/1000:unit==='ratio'?g.value*100:g.value);
 const units=u=>u==='N·mm'?'kN·m':u==='N'?'kN':u==='ratio'?'%':u;
 const rows=e.governing.map(({label,unit,governing:g,status,unknownCases})=>[label,display(g,unit),units(unit),g?.case??'—',fmt(g?.chainageMm==null?null:g.chainageMm/1000),g?.supportId??g?.sectionId??'—',status+(unknownCases?.length?' · '+unknownCases.join(', '):'')]);
 return '<h4>Governing case envelope</h4><p class="span-small">'+esc(e.status==='PARTIAL'?'Partial envelope — unresolved cases: '+[...new Set([...e.unavailableCases,...e.thermalUnavailableCases,...e.governing.flatMap(g=>g.unknownCases??[])])].join(', '):'Extrema across calculated gravity cases; absent signed responses shown as —.')+'</p><div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+['Quantity','Signed value','Unit','Case','Chainage m','Support / section','Coverage'].map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(e.liftOff.length?'<h4>Lift-off by case</h4>'+e.liftOff.map(s=>'<p class="span-warning">'+esc(s.case+' · '+s.siteId+' · '+fmt(s.chainageMm/1000)+' m')+'</p>').join(''):'');
}
export function renderSpanCaseComparison(state,analysis,assets,cases=compareGravityCases(state.spanInput,assets,analysis,true)){return caseTable(cases)+envelopeTable(gravityCaseEnvelope(cases));}
export function bindSpanWorkbench(host,state,actions,analysis,assets,getCases=()=>compareGravityCases(state.spanInput,assets,analysis,true)){
 for(const a of host.querySelectorAll('#span-validation-view,#span-validation-download'))a.addEventListener('click',e=>{if(benchmarkUnlocked())return;e.preventDefault();requestBenchmarkAccess(host,()=>{if(a.isConnected)a.click();});});
  if(!host?.querySelector)return;
  const message=host.querySelector('#span-project-message'),get=id=>host.querySelector('#'+id);
  if(!message)return;
  const meta=()=>({name:get('span-project-name').value,reference:get('span-project-reference').value});
  const root=host.querySelector('[data-span-workstation]');
  const owns=()=>Boolean(root?.isConnected&&host.querySelector('[data-span-workstation]')===root);
  const project=()=>createSpanProject(state.spanInput,assets,meta());
  const report=()=>spanReportData(project(),analysis,getCases());
  const on=(id,fn)=>get(id)?.addEventListener('click',async e=>{const menu=e.currentTarget.closest('details');try{await fn();}catch(err){message.textContent=err.message;}finally{if(menu)menu.open=false;}});
  on('span-send-rack',()=>{const id=state.spanInput.linkedSectionLineId,line=(state.sectionDesigner?.lines??[]).find(l=>l.id===id);if(!line)throw Error('Select an existing Section Designer line.');const study=createRackSpanStudy(state.spanInput,assets,meta(),getCases(),analysis.model);actions.updateSectionDesigner({type:'UPDATE_LINE',id,key:'pipeSpanStudy',value:study});actions.setModule('Section Designer');});
  on('span-new-project',()=>actions.newSpanProject?.());
  on('span-save-file',()=>download('pipe-span.project.json',JSON.stringify(project(),null,2),'application/json'));
  on('span-open-file',()=>get('span-project-file').click());
  get('span-project-file')?.addEventListener('change',async e=>{try{const file=e.target.files?.[0];if(file){const project=parseSpanProject(await file.text());if(owns())actions.replaceSpanProject(project);}}catch(e){message.textContent=e.message;}});
  on('span-save-browser',()=>{const r=actions.saveSpanBrowser(meta());message.textContent=r.ok?'Project saved in browser.':r.message;});
  on('span-restore-browser',()=>{if(!actions.restoreSpanBrowser())message.textContent='No saved browser project.';});
  on('span-use-live',()=>actions.useLiveSpanSources());
  on('span-export-report',()=>download('pipe-span-report.html',spanHtmlReport(report(),analysis),'text/html;charset=utf-8'));
  on('span-export-csv',()=>download('pipe-span-results.csv',spanCsv(report()),'text/csv;charset=utf-8'));
  on('span-export-results',()=>download('pipe-span-results.json',JSON.stringify(report(),null,2),'application/json'));
  for(const id of ['span-project-name','span-project-reference'])get(id)?.addEventListener('change',()=>actions.setSpanMetadata(meta()));
  bindDrawingTools(host,state,actions,analysis);
}
