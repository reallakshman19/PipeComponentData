import {escapeSvgText as esc} from '../svg/safe.js';
import {createSpanProject,parseSpanProject} from './project.js';
import {compareGravityCases} from './spanAnalysis.js';
import {spanReportData,spanCsv,spanHtmlReport} from './report.js';
import {bindDrawingTools} from './drawingTools.js';
const fmt=(n,d=3)=>Number.isFinite(n)?Number(n.toFixed(d)):'—';
const button=(id,label)=>'<button type="button" id="'+id+'">'+label+'</button>';
const download=(name,content,type)=>{
  const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const caseTable=cases=>'<div style="overflow-x:auto"><table class="pipe-span-table"><thead><tr>'+['Case','Status','Gravity N','Peak |R| N','Moment kN·m','Deflection mm','Stress MPa','Utilization %','Released'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+cases.map(c=>'<tr data-span-case="'+c.name+'">'+[c.name,c.status,fmt(c.totalForceN),fmt(c.maxReactionN),fmt(c.maxMomentNmm==null?null:c.maxMomentNmm/1e6),fmt(c.maxDisplacementMm),fmt(c.peakStressMPa),fmt(c.utilization==null?null:c.utilization*100),c.releasedSiteIds.join(', ')||'—'].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+cases.flatMap(c=>c.warnings.map(w=>'<p class="warn">'+esc(c.name+': '+w)+'</p>')).join('')+'</div>';
export function renderSpanWorkbench(state,analysis,assets){
  const meta=state.spanProjectMetadata??{},show=state.spanInput?.showCaseComparison;
  return '<section class="pipe-span-card"><h4>Pipe Span project &amp; calculation reports</h4><div class="pipe-span-drawing-tools"><label>Project name <input id="span-project-name" value="'+esc(meta.name??'Pipe Span project')+'"></label><label>Reference / revision <input id="span-project-reference" value="'+esc(meta.reference??'')+'"></label>'+
    button('span-save-file','Save project JSON')+button('span-open-file','Open project JSON')+'<input type="file" id="span-project-file" accept=".json,application/json" hidden>'+button('span-save-browser','Save in browser')+button('span-restore-browser','Restore browser project')+
    button('span-export-report','Report HTML')+button('span-export-csv','Results CSV')+button('span-export-results','Results JSON')+
    button('span-case-compare',show?'Hide case comparison':'Compare gravity cases')+
    (state.spanProjectAssets?button('span-use-live','Switch to live catalogue'):'')+'</div><p class="muted" id="span-source-mode">'+(state.spanProjectAssets?'Saved source snapshot · live catalogue changes are not applied automatically.':'Live catalogue · project files embed selected source records.')+'</p><p id="span-project-message" role="status"></p>'+
    (show?caseTable(compareGravityCases(state.spanInput,assets,analysis)):'')+'</section>';
}
export function bindSpanWorkbench(host,state,actions,analysis,assets){
  const message=host.querySelector('#span-project-message'),get=id=>host.querySelector('#'+id);
  if(!message)return;
  const meta=()=>({name:get('span-project-name').value,reference:get('span-project-reference').value});
  const project=()=>createSpanProject(state.spanInput,assets,meta());
  const report=()=>spanReportData(project(),analysis,compareGravityCases(state.spanInput,assets,analysis));
  const on=(id,fn)=>get(id)?.addEventListener('click',async()=>{try{await fn();}catch(e){message.textContent=e.message;}});
  on('span-save-file',()=>download('pipe-span.project.json',JSON.stringify(project(),null,2),'application/json'));
  on('span-open-file',()=>get('span-project-file').click());
  get('span-project-file')?.addEventListener('change',async e=>{try{const file=e.target.files?.[0];if(file)actions.replaceSpanProject(parseSpanProject(await file.text()));}catch(e){message.textContent=e.message;}});
  on('span-save-browser',()=>{const r=actions.saveSpanBrowser(meta());message.textContent=r.ok?'Project saved in browser.':r.message;});
  on('span-restore-browser',()=>{if(!actions.restoreSpanBrowser())message.textContent='No saved browser project.';});
  on('span-use-live',()=>actions.useLiveSpanSources());
  on('span-export-report',()=>download('pipe-span-report.html',spanHtmlReport(report(),analysis),'text/html;charset=utf-8'));
  on('span-export-csv',()=>download('pipe-span-results.csv',spanCsv(report()),'text/csv;charset=utf-8'));
  on('span-export-results',()=>download('pipe-span-results.json',JSON.stringify(report(),null,2),'application/json'));
  on('span-case-compare',()=>actions.updateSpanInput({showCaseComparison:!state.spanInput.showCaseComparison}));
  for(const id of ['span-project-name','span-project-reference'])get(id)?.addEventListener('change',()=>actions.setSpanMetadata(meta()));
  bindDrawingTools(host,state,actions,analysis);
}
