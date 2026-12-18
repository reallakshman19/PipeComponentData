const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=v=>typeof v==='number'?(Number.isFinite(v)?Number(v.toPrecision(9)).toString():'Unavailable'):v==null?'Unavailable':String(v);
export function benchmarkSummary(bench){
 const physical=bench.cases.filter(c=>c.scope==='PHYSICAL_STATIC'),signed=physical.flatMap(c=>c.rows.filter(r=>r.kind==='SIGNED_REACTION'));
 return {physical:physical.length,signed:{passed:signed.filter(r=>r.passed).length,total:signed.length},passed:bench.cases.reduce((n,c)=>n+c.passedCount,0),total:bench.cases.reduce((n,c)=>n+c.totalCount,0)};
}
export function renderBenchmarkDetails(bench){
 return bench.cases.map(c=>{
  const key=`benchmark-${esc(c.id)}`;
  const rows=c.rows.map(r=>`<tr data-benchmark-assertion="${esc(r.kind??'legacy')}">
   <td>${esc(r.key)}${r.extractionError?' — '+esc(r.extractionError):''}</td>
   <td class="mono">${esc(format(r.actual))}</td><td class="mono">${esc(format(r.expected))}</td>
   <td>${esc(r.unit??'—')}</td><td>${esc(format(r.absError))}</td><td>${esc(format(r.relError))}</td>
   <td>${esc(format(r.absTol)+' / '+format(r.relTol))}</td>
   <td><span class="bundle-status-pill ${r.passed?'pass':'fail'}">${r.passed?'PASS':r.status==='NOT_RUN'?'NOT RUN':'FAIL'}</span></td>
  </tr>`).join('');
  return `<details class="bundle-card" data-benchmark-detail="${esc(c.id)}" data-n3-section="${key}" ${c.passed?'':'open'}>
   <summary><strong>${esc(c.id+' — '+c.title)}</strong> · ${c.passedCount}/${c.totalCount}</summary>
   ${c.reference?`<p>${esc(c.reference)}</p>`:''}${c.error?`<p class="muted">${esc(c.error)}</p>`:''}
   <div class="bundle-table-scroll"><table class="bundle-table">
    <thead><tr><th>Check</th><th>Actual</th><th>Reference</th><th>Unit</th><th>Abs error</th><th>Rel error</th><th>Abs / rel tolerance</th><th>Result</th></tr></thead>
    <tbody>${rows}</tbody>
   </table></div>
   ${c.observations?`<details data-n3-section="${key}-warnings"><summary>Solver warnings and path status</summary><pre style="white-space:pre-wrap">${esc(JSON.stringify(c.observations,null,2))}</pre></details>`:''}
   ${c.inputs?`<details data-n3-section="${key}-inputs"><summary>Declared benchmark geometry and inputs</summary><pre style="white-space:pre-wrap">${esc(JSON.stringify(c.inputs,null,2))}</pre></details>`:''}
  </details>`;
 }).join('');
}
