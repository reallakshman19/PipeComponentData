import { primaryDimensionFact, primaryWeightFact, formatFact } from './dimensionDisplay.js';
import { componentPropertyFacts } from './componentSpecFacts.js';
import { propertyTitle, displaySourceText } from './engineeringProperty.js';
import { reviewEngineeringData } from './db/engineeringDataReview.js';
import { normalizePipeHandoff } from './handoff/pipeHandoff.js';
import { getPipeSpecSvgKey, toPipeSpecSvgRow } from './svg/pipeSpecSvgEngine.js';
import { copyIconButtonHtml, extractRawNumericValue } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function renderPipeSpecInspector(row, settings = {}) {
  if (!row) return '<p>Select a table row to preview SVG and source-backed values.</p>';
  const svgRow = toPipeSpecSvgRow(row);
  const svgKey = getPipeSpecSvgKey(row);
  return `${tabToolbar()}${handoffBar(row)}${detailMetadata(row, svgRow, svgKey, settings)}${jsonPanel(row)}`;
}

function tabToolbar() {
  return `<div class="inspector-toolbar" data-detail-toolbar="true">
    <div class="inspector-tabs" role="tablist" aria-label="Inspector views">
      <button class="inspector-tab active" type="button" data-detail-action="tab-details" data-tab-target="details">Details</button>
      <button class="inspector-tab" type="button" data-detail-action="tab-json" data-tab-target="json">JSON</button>
    </div>
    <button class="detail-icon-btn" type="button" data-detail-action="copy-json" title="Copy row JSON"><span>Copy JSON</span></button>
  </div><p class="detail-action-status" data-detail-status="true" role="status" aria-live="polite" hidden></p>`;
}

function handoffBar(row) {
  const component = String(row.componentType ?? row.component ?? '').toUpperCase();
  if (component !== 'PIPE') return '';
  const check = normalizePipeHandoff(row);
  const attrs = check.ok ? '' : `disabled title="${esc(check.reason)}"`;
  const note = check.ok ? `Send NPS ${check.npsRaw} (${check.odMm}×${check.wallMm} mm)` : check.reason;
  return `<div class="handoff-bar" data-handoff-bar="true">
    <span>${esc(note)}</span>
    <div class="handoff-actions">
      <button class="detail-icon-btn primary-tool" type="button" data-handoff-target="pipe-span" ${attrs}>→ Pipe Support Span</button>
      <button class="detail-icon-btn" type="button" data-handoff-target="bundle" ${attrs}>→ 2D Bundle</button>
    </div>
  </div>`;
}

function detailMetadata(row, svgRow, svgKey, settings) {
  const facts=componentPropertyFacts(row), primary=primaryDimensionFact(row), mass=primaryWeightFact(row);
  const active=facts.filter(f=>f.applicability!=='ALTERNATIVE'), alternative=facts.filter(f=>f.applicability==='ALTERNATIVE');
  return `<section class="detail-metadata details-grid" data-detail-metadata="true" data-inspector-panel="details">
    ${kv('Item', itemLabel(row))}
    ${kv('SVG Route', svgKey)}
    ${kv('End / Facing', `${row.endType ?? row.endConnection ?? svgRow.endType ?? '—'} ${row.facing ?? svgRow.facing ?? ''}`.trim())}
    ${kv('Size', row.sourceSeries?`${row.sourceSeries==='API6B'?'API nominal':'Source NB'} ${sizeText(row)}`:`NPS ${sizeText(row)} / DN ${row.dn ?? '—'}`)}
    ${row.sourceDesignation?kv('Source designation',row.sourceDesignation):''}
    ${row.pressureRating&&row.sourceSeries?kv('Source pressure',row.pressureRating):''}
    ${kv('Class', classText(row, svgRow))}
    ${kv('Primary Dim.', primary ? primary.label+' '+formatFact(primary) : '—', true, primary)}
    ${kv('Weight', formatFact(mass), true, mass)}
    ${kv('Source', shortSource(row.source??row.provenance?.source))}
    ${kv('Source row', row.sourceRowNumber??row.sourceRow??row.provenance?.sourceRowNumber??row.provenance?.sourceRow??'—')}
    ${kv('Status', row.dataStatus ?? row.provenance?.dataStatus ?? '—')}
    ${settings.showSourceEngineeringStatus===true?`<details class="detail-provenance"><summary>Source and engineering status</summary>${engineeringReviewRows(row)}</details>`:''}
    ${(row.diagnostics??[]).filter(d=>d.code==='SOURCE_RECONCILIATION').map(d=>kv('Source warning',d.message)).join('')}
    ${facts.filter(f=>f.sourceIssue).map(f=>kv('Source issue',f.label+': '+f.sourceIssue+' (raw '+(f.sourceCell??'—')+')')).join('')}
    ${row.engineeringGeometry ? kv('Derived bore (mm)', row.engineeringGeometry.derivedBoreMm ?? 'Unavailable') + row.engineeringGeometry.warnings.map(w => kv('Engineering warning', w)).join('') : ''}
    ${kv('Standard', row.standard ?? svgRow.standard ?? '—')}
    ${factRows('Dimensions', active.filter(f=>f.category!=='weight'))}
    ${factRows('Weights', active.filter(f=>f.category==='weight'))}
    ${alternative.length?factRows('Alternative construction',alternative):''}
  </section>`;
}

function sizeText(row) { return [row.largeNps??row.nps??'—',row.smallNps].filter(v=>v!=null).map(v=>String(v).replace(/^0\+/,'').replaceAll('+',' ')).join(' × '); }

function jsonPanel(row) {
  return `<section class="detail-json-panel" data-detail-json="true" data-inspector-panel="json" hidden>
    <pre>${esc(displaySourceText(JSON.stringify(row, null, 2)))}</pre>
  </section>`;
}

function itemLabel(row) {
  const component = row.componentType ?? row.component ?? 'Component';
  const type = row.valveType ?? row.flangeType ?? row.fittingType ?? row.reducerType ?? row.oletType ?? row.subtype ?? row.supportKind ?? row.type ?? null;
  return type ? `${component} / ${type}` : String(component);
}

function classText(row, svgRow) {
  const rating = row.classRating ?? svgRow.classRating;
  return rating ? `CL ${String(rating).replace(/^CL\s*/i, '')}` : '—';
}

function factRows(title, facts) {
  if (!facts.length) return kv(title, 'No source-backed values in row');
  return `${sectionHeader(title)}${facts.map((fact) => kv(fact.label, fact.available?formatFact(fact):'Unavailable', fact.available, fact)).join('')}`;
}

function sectionHeader(title) {
  return `<div class="detail-row detail-section"><span>${esc(title)}</span><strong>Source row</strong></div>`;
}

function shortSource(source) {
  return source ? displaySourceText(String(source).split('/').pop()) : '—';
}

function kv(label, value, copyable = false, fact = null) {
  const clean = String(value ?? '');
  const shown = displaySourceText(clean);
  const copyBtn = copyable ? copyIconButtonHtml({ value: clean, rawValue: fact?.rawValue ?? extractRawNumericValue(clean), label, compact: true }) : '';
  return `<div class="detail-row"${fact?` data-fact-path="${esc(fact.path)}" title="${esc(propertyTitle(fact))}"`:``}><span>${esc(label)}</span><strong class="detail-value-wrap"><span class="detail-value-text">${esc(shown)}</span>${copyBtn}</strong></div>`;
}

function engineeringReviewRows(row){
 const {sourceStatus,runtimeStatus,groups,findings}=reviewEngineeringData(row);
 return kv('Source / runtime status',String(sourceStatus??'Unspecified')+' / '+String(runtimeStatus??'Unspecified'))+
  kv('Stored active/common facts',groups.source+' source · '+groups.other+' other basis · '+groups.unavailable+' unavailable')+
  kv('Alternative fields',groups.alternative+' available · '+groups.alternativeUnavailable+' unavailable')+
  (groups.notApplicable?kv('Explicit non-applicable fields',groups.notApplicable):'')+
  findings.map(f=>kv('Engineering review (advisory)',f.detail)).join('');
}
