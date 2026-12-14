import {benchmarkUnlocked,requestBenchmarkAccess} from '../reports/benchmarkAccess.js';
import {validationAsset} from '../reports/benchmarkAssets.js';
import {BENCHMARKS,benchmarkScopes,benchmarkScope,benchmarksFor,benchmarkAsset,benchmarkTargetMode} from './benchmarkCatalog.js';
import {parseSpanProject} from './project.js';
import {benchmarkComparison} from './benchmarkComparison.js';
import {escapeSvgText as esc} from '../svg/safe.js';
const fmt=n=>Number.isFinite(n)?Number(n.toFixed(8)).toString():'—';
const loadProject=async file=>{const r=await fetch(benchmarkAsset(file));if(!r.ok)throw Error('Benchmark project not available: '+file);return parseSpanProject(await r.text());};
const projectLabel=file=>file.match(/-(OPERATING|EMPTY|HYDROTEST)\.project\.json$/)?.[1]??'Project';
function links(b){const pdf=esc(benchmarkAsset(b.pdf));return '<a href="'+pdf+'" target="_blank" rel="noopener">View PDF</a> <a href="'+pdf+'" download="'+esc(b.id)+'.pdf">Download PDF</a> '+b.projects.map(file=>'<a href="'+esc(benchmarkAsset(file))+'" download="'+esc(file)+'">↓ '+esc(projectLabel(file))+'</a>').join(' ');}
function renderRows(scope){return benchmarksFor(scope).map(b=>'<article class="span-benchmark-card" data-benchmark-id="'+b.id+'"><h4>'+esc(b.id+' — '+b.title)+'</h4><p>'+esc(b.evidence)+'</p><div class="span-benchmark-actions">'+links(b)+b.projects.map(file=>'<button type="button" data-benchmark-open="'+esc(file)+'">Open '+esc(projectLabel(file))+'</button>').join('')+'<button type="button" data-benchmark-run="'+b.id+'">Compare live results</button></div><div data-benchmark-result aria-live="polite"></div></article>').join('');}
function comparisonTable(r){const count=r.rows.filter(x=>x.status==='MATCH').length;return '<p data-benchmark-comparison="'+r.id+'" data-case="'+esc(r.caseName)+'" data-matches="'+count+'" data-total="'+r.rows.length+'"><strong>'+esc(r.caseName)+' · '+count+'/'+r.rows.length+' matched</strong> · Solution: '+esc(r.solutionStatus)+'</p><div class="span-table-scroll"><table class="pipe-span-table"><thead><tr><th>Quantity</th><th>Unit</th><th>Hand reference</th><th>Live app</th><th>App − hand</th><th>Δ %</th><th>Comparison</th></tr></thead><tbody>'+r.rows.map(x=>'<tr data-benchmark-status="'+x.status+'">'+[x.label,x.unit,fmt(x.expected),fmt(x.actual),fmt(x.delta),fmt(x.percent),x.status].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
export function openSpanBenchmarks(root,mode,{openProject}){
 if(!benchmarkUnlocked()){requestBenchmarkAccess(root,()=>openSpanBenchmarks(root,mode,{openProject}));return;}
 let dialog=root.querySelector('[data-span-benchmark-library]');if(dialog?.open)return;if(dialog)dialog.remove();
 dialog=root.ownerDocument.createElement('dialog');dialog.className='span-benchmark-library';dialog.dataset.spanBenchmarkLibrary='true';dialog.setAttribute('aria-labelledby','span-benchmark-title');
 const scope=benchmarkScope(mode);dialog.innerHTML='<header><div><h3 id="span-benchmark-title">Engineering benchmarks — Pipe Support Span</h3><p>Input → Calculation → Result · Historical evidence, not current design approval</p></div><button type="button" data-benchmark-close aria-label="Close benchmark library">×</button></header><nav aria-label="Benchmark calculation tabs">'+benchmarkScopes.map(([id,label])=>'<button type="button" data-benchmark-scope="'+id+'" aria-pressed="'+(id===scope)+'">'+esc(label)+'</button>').join('')+'</nav><p class="span-small">Open replaces the active project using the native Open workflow; save your work first. Live comparisons use separate saved inputs and do not change the current project. Archived PDF screenshots are not current-build screenshots.</p><div data-benchmark-list>'+renderRows(scope)+'</div><footer><a href="'+esc(validationAsset('pipe-span-record.html'))+'" target="_blank" rel="noopener">Original validation record</a> · <a href="'+esc(validationAsset('pipe-span-proof.zip'))+'" download>Original evidence ZIP</a></footer>';
 root.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('click',async e=>{
  const btn=e.target.closest('button');if(!btn||btn.disabled)return;
  if(btn.hasAttribute('data-benchmark-close')){dialog.close();return;}
  if(btn.dataset.benchmarkScope){for(const b of dialog.querySelectorAll('[data-benchmark-scope]'))b.setAttribute('aria-pressed',String(b===btn));dialog.querySelector('[data-benchmark-list]').innerHTML=renderRows(btn.dataset.benchmarkScope);return;}
  const card=btn.closest('[data-benchmark-id]'),b=BENCHMARKS.find(x=>x.id===card?.dataset.benchmarkId),out=card?.querySelector('[data-benchmark-result]');if(!b||!out)return;
  btn.disabled=true;out.textContent='Loading saved benchmark…';
  try{if(btn.dataset.benchmarkOpen){const project=await loadProject(btn.dataset.benchmarkOpen);if(!dialog.isConnected||!card.isConnected)return;const selected=dialog.querySelector('[data-benchmark-scope][aria-pressed="true"]')?.dataset.benchmarkScope;dialog.close();openProject(project,benchmarkTargetMode(b,selected));}
   else if(btn.dataset.benchmarkRun){const results=[];for(const file of b.projects){const project=await loadProject(file);if(!dialog.isConnected||!card.isConnected)return;results.push(benchmarkComparison(b.id,project));await new Promise(resolve=>setTimeout(resolve,0));}if(card.isConnected)out.innerHTML=results.map(comparisonTable).join('')+'<p class="span-small">Numerical comparison only; engineering limits and coverage remain advisory.</p>';}
  }catch(error){if(out.isConnected)out.textContent=error.message;}finally{if(btn.isConnected)btn.disabled=false;}
 });
 dialog.showModal();
}
