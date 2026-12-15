const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function summarizeDbIndex(index) {
  const families = Array.isArray(index?.families) ? index.families : [];
  const totals = families.reduce((acc, entry) => {
    const indexed = Number(entry.rowCount ?? 0);
    const source = Number(entry.sourceRowCount ?? indexed);
    const pending = Math.max(source - indexed, 0);
    acc.indexedRows += indexed;
    acc.sourceRows += source;
    acc.pendingRows += pending;
    acc.sourceFiles += Number(entry.sourceFileCount ?? 0);
    acc.svgReady += entry.svgSupported ? 1 : 0;
    if (Number.isInteger(entry.nativeDrawingRows)) { acc.nativeRows += entry.nativeDrawingRows; acc.nativeKnownRows += indexed; }
    if(Number.isInteger(entry.referenceDrawingRows))acc.referenceRows+=entry.referenceDrawingRows;
    return acc;
  }, { families: families.length, indexedRows: 0, sourceRows: 0, pendingRows: 0, sourceFiles: 0, svgReady: 0, nativeRows: 0, nativeKnownRows: 0, referenceRows: 0 });
  const percent = totals.sourceRows ? Math.round((totals.indexedRows / totals.sourceRows) * 1000) / 10 : 0;
  return { ...totals, percent, rows: families.map((entry) => familyCoverage(entry)) };
}

export function renderDbCoverageStrip(index) {
  const summary = summarizeDbIndex(index);
  if (!summary.families) return '';
  const host = typeof document !== 'undefined' ? document.getElementById('db-health-chip') : null;
  if (host) {
    const wasOpen=host.querySelector('details')?.open;
    host.innerHTML = renderHeaderHealth(summary);
    const details=host.querySelector('details');if(details)details.open=Boolean(wasOpen);
    bindHealthDismiss(host);
  }
  return '';
}

function renderHeaderHealth(summary) {
  const drawing = summary.nativeKnownRows===summary.indexedRows ? `DXF ${summary.nativeRows}/${summary.indexedRows}` : 'DXF coverage unavailable';
  const headline = `${summary.indexedRows}/${summary.sourceRows} rows indexed · ${drawing} · ${summary.referenceRows} ref`;
  const rows = summary.rows.map((row) => `<button class="db-index-row" data-group="component" data-card="${esc(row.family)}" ${row.family==='SUPPORT'?'disabled aria-disabled="true" title="Support tab disabled"':''}>
    <span><strong>${esc(row.label)}</strong><small>${esc(row.standard)}</small></span>
    <span>${esc(row.indexedRows)}/${esc(row.sourceRows)}</span>
    <span title="Pending rows">${esc(row.pendingRows)} pending</span>
    <span title="Native DXF mapping coverage">${row.nativeDrawingRows==null?'DXF unknown':esc(row.nativeDrawingRows)+'/'+esc(row.indexedRows)+' DXF'+(row.referenceDrawingRows?' · '+esc(row.referenceDrawingRows)+' ref':'')}</span>
  </button>`).join('');
  return `<details class="db-health-details"><summary>DB Health <b>${esc(headline)}</b></summary><div class="db-coverage-panel">
    <div class="db-coverage-summary"><strong>${esc(summary.families)} DB families</strong><span title="Pending rows">${esc(summary.pendingRows)} pending</span></div>
    <p class="muted" data-db-coverage-scope="true">Index counts committed runtime rows, not all original source combinations or engineering completeness. Reference drawings are not complete physical profiles.</p>
    ${summary.nativeKnownRows===summary.indexedRows?`<div class="db-coverage-summary"><span>${summary.nativeRows-summary.referenceRows} non-reference mappings · ${summary.referenceRows} references · ${summary.indexedRows-summary.nativeRows} without original drawing mapping</span></div>`:''}
    <div class="db-index-browser" aria-label="Database index browser">${rows}</div>
  </div></details>`;
}

function familyCoverage(entry) {
  const indexedRows = Number(entry?.rowCount ?? 0);
  const sourceRows = Number(entry?.sourceRowCount ?? indexedRows);
  return {
    family: entry?.family ?? 'UNKNOWN',
    label: entry?.label ?? entry?.family ?? 'Unknown',
    standard: entry?.standard ?? '—',
    indexedRows,
    sourceRows,
    pendingRows: Math.max(sourceRows - indexedRows, 0),
    svgSupported: Boolean(entry?.svgSupported),
    nativeDrawingRows: Number.isInteger(entry?.nativeDrawingRows)?entry.nativeDrawingRows:null,
    referenceDrawingRows: Number.isInteger(entry?.referenceDrawingRows)?entry.referenceDrawingRows:null,
  };
}

const healthOwners=new WeakSet();
function bindHealthDismiss(host){
 if(healthOwners.has(host))return;healthOwners.add(host);
 const close=()=>{const d=host.querySelector('details');if(d)d.open=false;};
 host.ownerDocument.addEventListener('pointerdown',e=>{if(!host.contains(e.target))close();});
 host.ownerDocument.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 host.addEventListener('click',e=>{if(e.target.closest('.db-index-row:not(:disabled)'))close();});
}
