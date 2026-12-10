import {bindComparisonExport} from './designComparisonExport.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?Number(v.toPrecision(5)).toLocaleString('en-US'):'—';
export function tradeoffControls(d,objectives,scope){const axes=d.paretoAxes??[d.objective];return '<fieldset><legend>Trade-off objectives</legend>'+Object.entries(objectives).map(([k,label])=>'<label><input type="checkbox" data-study-axis="'+esc(k)+'" '+(axes.includes(k)?'checked':'')+'>'+esc(label)+'</label>').join('')+'</fieldset><p data-study-count role="status"></p><label><input type="checkbox" data-study-front-only '+(d.paretoOnly?'checked':'')+'> Show non-dominated designs only</label>';}
export const studyRows=(r,d)=>(r?.rows??[]).filter(v=>!d.paretoOnly||['PARETO','PROVISIONAL_PARETO'].includes(v.tradeoff?.status));
export function tradeoffSummary(r,selected,units={}){
 if(!r?.tradeoffs)return '';const t=r.tradeoffs,d=selected?.tradeoff;
 return '<button type="button" data-design-comparison-export="csv">Export comparison CSV</button> <button type="button" data-design-comparison-export="json">Export comparison JSON</button><span role="status" data-design-comparison-status></span><p><strong>Trade-off front:</strong> '+t.fronts.WITHIN_SCREEN.length+' within screening · '+t.fronts.UNASSESSED.length+' provisional. Missing objective values are not compared; no automatic design approval.</p>'+(d?'<p>'+esc(selected.id)+' · '+esc(d.status)+'</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Objective</th><th>Baseline</th><th>Selected</th><th>Signed change</th></tr></thead><tbody>'+t.axes.map(k=>'<tr><td>'+esc(k)+' '+esc(units[k]??'')+'</td><td>'+num(r.baseline.metrics[k])+'</td><td>'+num(selected.metrics[k])+'</td><td>'+num(d.delta[k])+'</td></tr>').join('')+'</tbody></table></div>':'');
}
export function studyProgress(run,count){if(!run?.pending)return '';const p=run.progress,done=p?.done??0,total=p?.total??count;const latest=p?.latest;return '<div data-study-live><p role="status">Actual completed: '+done+' / '+total+' candidates</p><progress max="'+Math.max(1,total)+'" value="'+done+'" style="width:100%"></progress>'+(latest?'<p>Latest completed '+esc(latest.id)+' · '+esc(latest.status)+' · '+Object.entries(latest.metrics??{}).filter(([,v])=>Number.isFinite(v)).map(([k,v])=>esc(k)+' '+num(v)).join(' / ')+'</p>':'')+'</div>';}
export function bindTradeoffControls(root,d,prepare,render,result,context){
 bindComparisonExport(root,result,context);
 const preview=()=>{const el=root.querySelector('[data-study-count]');if(!el)return;try{const p=prepare();el.textContent=p.count.toLocaleString()+' candidate solves plus baseline. Full combinations may be expensive; aligned profiles and cancellation remain available.';}catch(e){el.textContent=e.message;}};
 root.querySelectorAll('[data-study-axis]').forEach(el=>el.addEventListener('change',()=>{const a=new Set(d.paretoAxes??[d.objective]);if(el.checked)a.add(el.dataset.studyAxis);else a.delete(el.dataset.studyAxis);d.paretoAxes=[...a];preview();}));
 root.querySelector('[data-study-front-only]')?.addEventListener('change',e=>{d.paretoOnly=e.target.checked;render();});
 root.addEventListener('input',preview);root.addEventListener('change',preview);preview();
}
