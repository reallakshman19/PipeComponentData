import { formatDimensionValue, formatWeightValue, valueFromPaths } from './dimensionDisplay.js';
import { notifyMobileRowSelected } from './mobileViewBridge.js';
import { copyIconButtonHtml, extractRawNumericValue } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));
const fmt = (value, suffix = '') => value == null || value === '' ? '—' : `${value}${suffix}`;

export const TABLE_COLUMNS = {
  PIPE: ['npsDn', 'schedule', 'od', 'thickness', 'material', 'standard', 'dataStatus', 'source'],
  VALVE: ['valveType', 'endFacing', 'npsDn', 'classRating', 'f2f', 'height', 'weight', 'source', 'dataStatus'],
  FLANGE: ['subtype', 'facing', 'npsDn', 'classRating', 'flangeOd', 'thickness', 'weight', 'source', 'dataStatus'],
  FITTING: ['subtype', 'npsDn', 'schedule', 'centerToEnd', 'developedLength', 'weight', 'source', 'dataStatus'],
  GASKET: ['subtype', 'facing', 'npsDn', 'classRating', 'outerDia', 'innerDia', 'thickness', 'source', 'dataStatus'],
  LINE_BLANK: ['subtype', 'facing', 'npsDn', 'classRating', 'outerDia', 'thickness', 'weight', 'source', 'dataStatus'],
  SUPPORT: ['supportKind', 'attachmentRule', 'standard', 'source', 'dataStatus'],
  REDUCER: ['reducerType', 'largeNps', 'smallNps', 'largeSchedule', 'centerToEnd', 'source', 'dataStatus'],
  OLET: ['oletType', 'npsDn', 'schedule', 'branchNps', 'source', 'dataStatus'],
};

const PRIMARY_COLUMN_COUNT = 6;
const DEFAULT_ROW_WINDOW = 160;
let windowState = { rowsRef: null, showAll: false, limit: DEFAULT_ROW_WINDOW };

export function renderPipeSpecTablePanel(state, actions, prefs, helpers) {
  const family = helpers.currentFamily(state);
  const allFields = tableFields(family);
  const fields = prefs.showAllColumns ? allFields : allFields.slice(0, PRIMARY_COLUMN_COUNT);
  const rows = state.rows ?? [];
  if (windowState.rowsRef !== rows) windowState = { rowsRef: rows, showAll: false, limit: DEFAULT_ROW_WINDOW };
  const selectedIdx = state.selectedId ? rows.findIndex((r) => String(r?.id) === String(state.selectedId)) : -1;
  if (!windowState.showAll && selectedIdx >= windowState.limit) windowState.limit = selectedIdx + 40;
  const visibleRows = windowState.showAll || rows.length <= windowState.limit ? rows : rows.slice(0, windowState.limit);
  const hasMore = visibleRows.length < rows.length;

  const sourceLabel = family ? (family.repositoryPaths ?? [family.repositoryPath]).filter(Boolean).join(' + ') : 'Dashboard-filtered component data';
  const titleInfo = family ? `${sourceLabel} · ${family.standard} · ${rows.length} rows` : sourceLabel;
  const titleEl = document.getElementById('table-title');
  const kickerEl = document.getElementById('table-kicker');
  const countEl = document.getElementById('table-count');
  const frame = document.getElementById('table-frame');
  if (!titleEl || !countEl || !frame) return;

  titleEl.innerHTML = family ? `${esc(family.label)} DB ${infoBadge(titleInfo)}` : 'PipeSpec DB';
  if (kickerEl) kickerEl.textContent = family ? `${family.standard ?? 'Standard pending'} · ${rows.length} rows` : 'Dashboard-filtered component data';
  const rowCounter = hasMore ? `${visibleRows.length}/${rows.length}` : `${rows.length} rows`;
  countEl.innerHTML = `${rowCounter}`
    + (hasMore ? `<button type="button" class="table-tool" data-table-toggle="show-all" title="Render all ${rows.length} rows">All</button>` : '')
    + `<button type="button" class="table-tool ${prefs.showAllColumns ? 'active' : ''}" data-table-toggle="cols">${prefs.showAllColumns ? 'Key cols' : `All cols (${allFields.length})`}</button>`
    + `<button type="button" class="table-tool ${prefs.compact ? 'active' : ''}" data-table-toggle="compact">${prefs.compact ? 'Compact' : 'Cozy'}</button>`
    + `<button type="button" class="table-tool ${prefs.layout === 'focus-table' ? 'active' : ''}" data-layout-preset="focus-table" title="Widen table pane">Wide Table</button>`
    + `<button type="button" class="table-tool ${prefs.layout === 'focus-svg' ? 'active' : ''}" data-layout-preset="focus-svg" title="Widen SVG canvas">Wide SVG</button>`;

  countEl.querySelectorAll('[data-table-toggle]').forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.tableToggle === 'show-all') {
      windowState.showAll = true;
      renderPipeSpecTablePanel(state, actions, prefs, helpers);
    } else if (btn.dataset.tableToggle === 'cols') actions.toggleTableCols?.();
    else if (btn.dataset.tableToggle === 'compact') actions.toggleTableDensity?.();
  }));
  countEl.querySelectorAll('[data-layout-preset]').forEach((btn) => btn.addEventListener('click', () => {
    actions.setPipeSpecLayout?.(prefs.layout === btn.dataset.layoutPreset ? 'split' : btn.dataset.layoutPreset);
  }));

  frame.classList.toggle('compact-table', Boolean(prefs.compact));
  frame.innerHTML = `<table class="${prefs.showAllColumns ? 'all-cols' : 'primary-cols'} sticky-first-col"><thead><tr>${fields.map((f) => `<th>${esc(fieldLabel(f))}</th>`).join('')}</tr></thead><tbody>${visibleRows.map((row) => rowHtml(row, fields, state.selectedId)).join('')}</tbody></table>`;
  bindDelegatedTableHandlers(frame, { state, actions, prefs, helpers });
}

export function highlightSelectedTableRow(selectedId) {
  const frame = document.getElementById('table-frame');
  if (!frame) return false;
  frame.querySelectorAll('tr.selected').forEach((tr) => tr.classList.remove('selected'));
  if (selectedId == null || selectedId === '') return true;
  const target = [...frame.querySelectorAll('tr[data-row-id]')].find((tr) => tr.dataset.rowId === String(selectedId));
  if (target) target.classList.add('selected');
  return Boolean(target);
}

function bindDelegatedTableHandlers(frame, ctx) {
  frame.__pipeTableCtx = ctx;
  if (frame.dataset.delegatedBound === 'true') return;
  frame.dataset.delegatedBound = 'true';
  frame.addEventListener('click', (event) => {
    if (event.target?.closest?.('[data-copy-value]')) return;
    const row = event.target?.closest?.('tr[data-row-id]');
    if (row && frame.__pipeTableCtx?.actions?.selectRow) {
      frame.__pipeTableCtx.actions.selectRow(row.dataset.rowId);
      notifyMobileRowSelected();
    }
  });
  frame.addEventListener('scroll', () => {
    const c = frame.__pipeTableCtx;
    if (!c || windowState.showAll) return;
    const total = c.state.rows?.length ?? 0;
    if (windowState.limit >= total) return;
    if (frame.scrollTop + frame.clientHeight >= frame.scrollHeight - 180) {
      windowState.limit = Math.min(total, windowState.limit + DEFAULT_ROW_WINDOW);
      renderPipeSpecTablePanel(c.state, c.actions, c.prefs, c.helpers);
    }
  });
}

export function subtypeOf(row) {
  return row.subtype ?? row.valveType ?? row.flangeType ?? row.fittingType ?? row.reducerType ?? row.oletType ?? row.supportKind ?? row.type ?? null;
}

export function displayNps(value) {
  return String(value ?? '—').replace(/^0\+/, '').replaceAll('+', ' ');
}

export function prettyType(value) {
  return String(value ?? '').replaceAll('_', ' ');
}

function tableFields(family) {
  return TABLE_COLUMNS[family?.family] ?? [...new Set([...(family?.keyFields ?? ['componentType', 'subtype', 'nps', 'dn']), 'dataStatus', 'source'])].slice(0, 9);
}

function rowHtml(row, fields, selectedId) {
  return `<tr class="${row.id === selectedId ? 'selected' : ''}" data-row-id="${esc(row.id)}">${fields.map((field) => cellHtml(row, field)).join('')}</tr>`;
}

function cellHtml(row, field) {
  const val = cellValue(row, field);
  const labelAttr = `data-field-label="${esc(fieldLabel(field))}"`;
  if (field === 'dataStatus') {
    const cls = val === 'READY' ? 'status' : val === 'PARTIAL' ? 'warn' : '';
    return `<td ${labelAttr} class="${cls}">${esc(val)}</td>`;
  }
  if (field === 'weight') {
    const copyBtn = copyIconButtonHtml({ value: val, rawValue: extractRawNumericValue(val), label: 'Weight', compact: true });
    return `<td ${labelAttr} class="td-copy"><span class="cell-copy-wrap">${esc(val)}${copyBtn}</span></td>`;
  }
  return `<td ${labelAttr}>${esc(val)}</td>`;
}

function cellValue(row, field) {
  if (field === 'subtype') return subtypeOf(row);
  if (field === 'valveType') return row.valveType ?? subtypeOf(row);
  if (field === 'endFacing') return `${row.endType ?? '—'}${row.facing && row.facing !== 'NA' ? ` ${row.facing}` : ''}`;
  if (field === 'classRating') return row.classRating ? `CL ${String(row.classRating).replace(/^CL\s*/i, '')}` : '—';
  if (field === 'componentType') return row.componentType ?? row.component ?? '—';
  if (field === 'npsDn') {
    if (row.componentType === 'GASKET' && row.ringNo && row.dn == null) return row.ringNo;
    return `NPS ${displayNps(row.nps ?? row.largeNps ?? '—')} / DN ${row.dn ?? '—'}`;
  }
  if (field === 'source') return row.source ? String(row.source).split('/').pop() : '—';
  if (field === 'f2f') return dim(row, 'faceToFaceRfMm', 'faceToFaceMm', 'dimensions.faceToFaceRfMm', 'dimensions.faceToFaceMm', 'dimensions.faceToFaceRtjMm', 'dimensions.buttWeldLengthMm');
  if (field === 'height') return dim(row, 'heightMm', 'overallHeightMm', 'dimensions.heightMm', 'dimensions.overallHeightMm');
  if (field === 'weight') return weight(row, 'weightKg', 'rfRtjKg', 'waferKg', 'weightKgPerM', 'weights.weightKg', 'weights.rfRtjKg', 'weights.waferKg', 'weights.weightKgPerM', 'weights.emptyPipeKgPerM');
  if (field === 'od' || field === 'flangeOd' || field === 'outerDia') return dim(row, 'odMm', 'flangeOdMm', 'outerDiaMm', 'pitchDiaMm', 'dimensions.odMm', 'dimensions.flangeOdMm', 'dimensions.outerDiaMm', 'dimensions.pitchDiaMm');
  if (field === 'innerDia') return dim(row, 'innerDiaMm', 'idMm', 'dimensions.innerDiaMm', 'dimensions.idMm');
  if (field === 'thickness') return dim(row, 'thicknessMm', 'wallMm', 'flangeThicknessMm', 'blindThickMm', 'dimensions.thicknessMm', 'dimensions.wallMm', 'dimensions.flangeThicknessMm', 'dimensions.blindThickMm');
  if (field === 'centerToEnd') return dim(row, 'centerToEndMm', 'ctrToEndMm', 'dimensions.centerToEndMm');
  if (field === 'developedLength') return dim(row, 'developedLengthMm', 'devLenMm', 'dimensions.developedLengthMm');
  if (field === 'material') return row.materialFamily ?? row.material ?? '—';
  if (field === 'largeNps' || field === 'smallNps') return displayNps(row[field]);
  if (field === 'schedule') return row.schedule ?? row.largeSchedule ?? row.scheduleOrRating ?? '—';
  if (field === 'branchNps') return displayNps(row.branchNps ?? row.smallNps ?? row.nps ?? '—');
  return fmt(row[field]);
}

function dim(row, ...paths) { return formatDimensionValue(valueFromPaths(row, ...paths)); }
function weight(row, ...paths) { return formatWeightValue(valueFromPaths(row, ...paths)); }
function fieldLabel(field) {
  return ({
    valveType: 'Type', endFacing: 'End / Face', npsDn: 'NPS / DN', f2f: 'F2F', od: 'OD', flangeOd: 'O.D.',
    centerToEnd: 'C-E', developedLength: 'Dev. Len', largeNps: 'Large NPS', smallNps: 'Small NPS', branchNps: 'Branch NPS',
    dataStatus: 'Status',
  }[field]) ?? prettyType(field);
}
function infoBadge(text) {
  return `<span class="info-dot" title="${esc(text)}" aria-label="${esc(text)}">i</span>`;
}
