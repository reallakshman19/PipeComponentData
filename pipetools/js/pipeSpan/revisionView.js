import {escapeSvgText as esc} from '../svg/safe.js';
import {createSpanProject,parseSpanProject} from './project.js';
import {startSpanStudy} from './studyClient.js';
const fmt=x=>Number.isFinite(x)?Number(x.toFixed(5)):'—';
const val=x=>x===null||x===undefined?'—':typeof x==='object'?JSON.stringify(x):String(x);
const table=(head,rows)=>'<div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderRevisionPanel(view){
 return '<details class="span-revision-panel" '+(view.revisionOpen?'open':'')+'><summary>Project revision comparison</summary><p class="span-small">Choose a saved Pipe Span project as the baseline. Compare it with the current project and source snapshot; neither model is modified.</p><label>Baseline project<input type="file" id="span-revision-file" accept=".json,application/json"></label><output id="span-revision-baseline">'+esc(view.revisionBaseline?.metadata?.name??'No baseline selected')+'</output><div class="span-region-head"><button type="button" id="span-revision-run">Compare with current</button><button type="button" id="span-revision-cancel" disabled>Cancel</button><button type="button" id="span-revision-export" disabled>Export comparison JSON</button></div><output id="span-revision-status" role="status" aria-live="polite"></output><div id="span-revision-results"></div></details>';
}
function comparisonHtml(r){
 const fields=xs=>table(['Field','Baseline','Current'],xs.map(x=>[x.field,val(x.before),val(x.after)]));
 const records=xs=>xs.length?xs.map(x=>'<details><summary>'+esc(x.collection+' · '+x.id+' · '+x.change)+'</summary>'+ (x.fields.length?fields(x.fields):table(['Baseline','Current'],[[val(x.before),val(x.after)]]))+'</details>').join(''):'<p>None</p>';
 return '<h4>'+esc(r.baseline.metadata.name+' '+r.baseline.metadata.reference+' → '+r.current.metadata.name+' '+r.current.metadata.reference)+'</h4>'+r.notes.map(n=>'<p class="span-small">'+esc(n)+'</p>').join('')+
  r.cases.map(c=>'<h4>'+esc(c.name+' · '+c.beforeStatus+' → '+c.afterStatus)+'</h4>'+table(['Quantity','Baseline','Current','Δ','Unit','Coverage'],c.metrics.map(m=>[m.label,fmt(m.before.value),fmt(m.after.value),fmt(m.delta),m.unit,m.comparison+' · '+m.before.coverage+' / '+m.after.coverage]))).join('')+
  '<details><summary>Input changes ('+r.inputChanges.length+')</summary>'+fields(r.inputChanges)+'</details><details><summary>Physical record changes ('+r.entityChanges.length+')</summary>'+records(r.entityChanges)+'</details><details><summary>Source record changes ('+r.sourceChanges.length+')</summary>'+records(r.sourceChanges)+'</details>';
}
export function bindRevisionPanel(host,state,view,assets){
 const $=s=>host.querySelector(s),panel=$('.span-revision-panel');if(!panel)return;
 const file=$('#span-revision-file'),status=$('#span-revision-status'),out=$('#span-revision-results'),run=$('#span-revision-run'),cancel=$('#span-revision-cancel'),save=$('#span-revision-export');
 let job=null,report=null,generation=0;
 const clear=()=>{generation++;job?.cancel();job=null;report=null;out.innerHTML='';save.disabled=true;run.disabled=false;cancel.disabled=true;};
 const observer=new MutationObserver(()=>{if(!panel.isConnected){clear();observer.disconnect();}});
 observer.observe(host.ownerDocument.documentElement,{childList:true,subtree:true});
 panel.addEventListener('toggle',()=>{view.revisionOpen=panel.open;});
 file.addEventListener('change',async()=>{clear();const token=generation;try{const f=file.files?.[0];if(!f)return;const p=parseSpanProject(await f.text());if(token!==generation||!panel.isConnected)return;view.revisionBaseline=p;$('#span-revision-baseline').textContent=p.metadata.name+' · '+p.metadata.reference;status.textContent='Baseline loaded.';}catch(e){view.revisionBaseline=null;$('#span-revision-baseline').textContent='No baseline selected';status.textContent=e.message;}});
 cancel.addEventListener('click',()=>{clear();status.textContent='Comparison cancelled.';});
 run.addEventListener('click',async()=>{
  clear();if(!view.revisionBaseline){status.textContent='Select a baseline project first.';return;}
  const token=generation;run.disabled=true;cancel.disabled=false;
  try{
   const current=createSpanProject(state.spanInput,assets,{name:$('#span-project-name').value,reference:$('#span-project-reference').value});
   let value=null;job=startSpanStudy({kind:'REVISION',baseline:view.revisionBaseline,current},{onMode:(m,w)=>{status.textContent=w??'Comparing saved revisions in worker…';},onResult:r=>{value=r.result;}});
   const done=await job.promise;if(token!==generation||!panel.isConnected)return;
   if(!done.cancelled&&value){report={...value,executionMode:done.mode,warning:done.warning};out.innerHTML=comparisonHtml(report);save.disabled=false;status.textContent='Complete. 3 cases × 6 quantities · '+done.mode+(done.warning?' · '+done.warning:'');}
  }catch(e){if(token===generation)status.textContent=e.message;}finally{if(token===generation){job=null;run.disabled=false;cancel.disabled=true;}}
 });
 save.addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='pipe-span-revision-comparison.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
}
