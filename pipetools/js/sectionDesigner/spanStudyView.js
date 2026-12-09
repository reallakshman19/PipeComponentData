import {esc} from './units.js';
import {rackStudyStale} from '../pipeSpan/rackSpanExchange.js';
const fmt=(v,d=3)=>Number.isFinite(v)?Number(v.toFixed(d)):'—';
export function renderLineSpanStudy(line,globals){
 const s=line.pipeSpanStudy,button='<button type="button" data-sd-span-study="'+esc(line.id)+'">'+(s?'Open Pipe Span study':'Start Pipe Span study')+'</button>';
 if(!s)return '<div class="sd-line-quick">'+button+'</div>';
 const stale=rackStudyStale(s,line,globals);
 return '<details class="sd-span-study"><summary>Pipe Span study · '+esc(stale?'Source line changed':'Saved source')+' · '+esc(s.supports?.length??0)+' supports</summary><p>Study geometry and reactions are a snapshot, not automatically applied to rack frames.</p>'+button+
 '<div style="overflow-x:auto"><table><thead><tr><th>Case</th><th>Peak |R| kN</th><th>Defl. mm</th><th>Bending ratio</th><th>FIT LOF</th><th>f1 Hz</th><th>Euler ratio</th></tr></thead><tbody>'+
 (s.cases??[]).map(c=>'<tr>'+[c.name,c.maxReactionN==null?null:c.maxReactionN/1000,c.maxDisplacementMm,c.utilization,c.appliedLof,c.f1Hz,c.stability].map(v=>'<td>'+esc(typeof v==='string'?v:fmt(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 (s.cases??[]).map(c=>'<details><summary>'+esc(c.name)+' support reactions</summary><div style="overflow-x:auto"><table><thead><tr><th>ID</th><th>m</th><th>Vertical kN</th><th>Axial kN</th><th>Moment kN·m</th></tr></thead><tbody>'+
 (c.supports??[]).map(r=>'<tr>'+[r.siteId,r.chainageMm/1000,r.reactionN==null?null:r.reactionN/1000,r.axialReactionN==null?null:r.axialReactionN/1000,r.rotationReactionNmm==null?null:r.rotationReactionNmm/1e6].map(v=>'<td>'+esc(typeof v==='string'?v:fmt(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>').join('')+'</details>';
}
