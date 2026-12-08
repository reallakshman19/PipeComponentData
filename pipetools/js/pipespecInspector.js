import { dimensionFacts, firstDimensionText, firstWeightText, formatFact, weightFacts } from './dimensionDisplay.js';
import { normalizePipeHandoff } from './handoff/pipeHandoff.js';
import { getPipeSpecSvgKey, toPipeSpecSvgRow } from './svg/pipeSpecSvgEngine.js';
import { copyIconButtonHtml, extractRawNumericValue } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function renderPipeSpecInspector(row) {
  if (!row) return '<p>Select a table row to preview SVG and source-backed values.</p>';
  const svgRow = toPipeSpecSvgRow(row);
  const svgKey = getPipeSpecSvgKey(row);
  return `${tabToolbar()}${handoffBar(row)}${detailMetadata(row, svgRow, svgKey)}${jsonPanel(row)}`;
}

function tabToolbar() {
  return `<div class="inspector-toolbar" data-detail-toolbar="true">
    <div class="inspector-tabs" role="tablist" aria-label="Inspector views">
      <button class="inspector-tab active" type="button" data-detail-action="tab-details" data-tab-target="details">Details</button>
      <button class="inspector-tab" type="button" data-detail-action="tab-json" data-tab-target="json">JSON</button>
    </div>
    <button class="detail-icon-btn" type="button" data-detail-action="copy-json" title="Copy row JSON"><span>Copy JSON</span></button>
  </div>`;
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
      <button class="detail-icon-btn primary-tool" type="button" data-handoff-target="pipe-span" ${attrs}>→ Pipe Span</button>
      <button class="detail-icon-btn" type="button" data-handoff-target="bundle" ${attrs}>→ 2D Bundle</button>
    </div>
  </div>`;
}

function detailMetadata(row, svgRow, svgKey) {
  return `<section class="detail-metadata details-grid" data-detail-metadata="true" data-inspector-panel="details">
    ${kv('Item', itemLabel(row))}
    ${kv('SVG Route', svgKey)}
    ${kv('End / Facing', `${row.endType ?? row.endConnection ?? svgRow.endType ?? '—'} ${row.facing ?? svgRow.facing ?? ''}`.trim())}
    ${kv('Size', `NPS ${row.nps ?? row.largeNps ?? '—'} / DN ${row.dn ?? '—'}`)}
    ${kv('Class', classText(row, svgRow))}
    ${kv('Primary Dim.', firstDimensionText(row), true)}
    ${kv('Weight', firstWeightText(row), true)}
    ${kv('Source', shortSource(row.source))}
    ${kv('Status', row.dataStatus ?? row.provenance?.dataStatus ?? '—')}
    ${row.engineeringGeometry ? kv('Derived bore (mm)', row.engineeringGeometry.derivedBoreMm ?? 'Unavailable') + row.engineeringGeometry.warnings.map(w => kv('Engineering warning', w)).join('') : ''}
    ${kv('Standard', row.standard ?? svgRow.standard ?? '—')}
    ${factRows('Dimensions', dimensionFacts(row))}
    ${factRows('Weights', weightFacts(row))}
  </section>`;
}

function jsonPanel(row) {
  return `<section class="detail-json-panel" data-detail-json="true" data-inspector-panel="json" hidden>
    <pre>${esc(JSON.stringify(row, null, 2))}</pre>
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
  return `${sectionHeader(title)}${facts.map((fact) => kv(fact.label, formatFact(fact), true)).join('')}`;
}

function sectionHeader(title) {
  return `<div class="detail-row detail-section"><span>${esc(title)}</span><strong>Source row</strong></div>`;
}

function shortSource(source) {
  return source ? String(source).split('/').pop() : '—';
}

function kv(label, value, copyable = false) {
  const clean = String(value ?? '');
  const copyBtn = copyable ? copyIconButtonHtml({ value: clean, rawValue: extractRawNumericValue(clean), label, compact: true }) : '';
  return `<div class="detail-row"><span>${esc(label)}</span><strong class="detail-value-wrap">${esc(clean)}${copyBtn}</strong></div>`;
}
