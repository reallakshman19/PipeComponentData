import { completeTableFields, exactColumnFact, exactColumnLabel, exactFieldPrefix } from './pipeSpecExactColumns.js';
import { catalogRating, catalogSchedule } from './catalogIdentity.js';
import { activeFaceToFaceFact, primaryWeightFact, factFromPaths, formatFact } from './dimensionDisplay.js';
import { propertyTitle, displaySourceText } from './engineeringProperty.js';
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
  FITTING: ['subtype', 'endType', 'npsDn', 'schedule', 'centerToEnd', 'developedLength', 'weight', 'source', 'dataStatus'],
  GASKET: ['subtype', 'facing', 'npsDn', 'classRating', 'outerDia', 'innerDia', 'thickness', 'source', 'dataStatus'],
  LINE_BLANK: ['subtype', 'facing', 'npsDn', 'classRating', 'outerDia', 'thickness', 'weight', 'source', 'dataStatus'],
  SUPPORT: ['supportKind', 'attachmentRule', 'standard', 'source', 'dataStatus'],
  REDUCER: ['reducerType', 'largeNps', 'smallNps', 'largeSchedule', 'centerToEnd', 'source', 'dataStatus'],
  OLET: ['oletType', 'npsDn', 'schedule', 'branchNps', 'source', 'dataStatus'],
};

const PRIMARY_COLUMN_COUNT = 6;
const DEFAULT_ROW_WINDOW = 160;
let exactCache={rows:null,key:null,fields:null};
let windowState = { rowsRef: null, showAll: false, limit: DEFAULT_ROW_WINDOW };

export function renderPipeSpecTablePanel(state, actions, prefs, helpers) {
  const family = helpers.currentFamily(state);
  const rows = state.rows ?? [];
  const baseFields=tableFields(family,state.filters?.subtype);
  const key=baseFields.join('|');
  if(prefs.showAllColumns&&(exactCache.rows!==rows||exactCache.key!==key))exactCache={rows,key,fields:completeTableFields(rows,baseFields,tablePropertyFact)};
  const allFields=prefs.showAllColumns?exactCache.fields:baseFields;
  const fields = prefs.showAllColumns ? allFields : allFields.slice(0, PRIMARY_COLUMN_COUNT);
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

  titleEl.innerHTML = family ? `${esc(family.label)} DB ${infoBadge(titleInfo)}` : 'Pipe and Fitting data';
  if (kickerEl) kickerEl.textContent = family ? `${family.standard ?? 'Standard pending'} · ${rows.length} rows` : 'Dashboard-filtered component data';
  const rowCounter = hasMore ? `${visibleRows.length}/${rows.length}` : `${rows.length} rows`;
  countEl.innerHTML = `${rowCounter}`
    + (hasMore ? `<button type="button" class="table-tool" data-table-toggle="show-all" title="Render all ${rows.length} rows">All</button>` : '')
    + `<button type="button" class="table-tool ${prefs.showAllColumns ? 'active' : ''}" data-table-toggle="cols">${prefs.showAllColumns ? 'Key cols' : 'All cols'}</button>`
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
    const info=event.target?.closest?.('.info-dot');
    if(info){const note=info.nextElementSibling;if(note?.classList.contains('table-info-note')){note.hidden=!note.hidden;info.setAttribute('aria-expanded',String(!note.hidden));}return;}
    const row = event.target?.closest?.('tr[data-row-id]');
    if (row && frame.__pipeTableCtx?.actions?.selectRow) {
      notifyMobileRowSelected(row.dataset.rowId);
      frame.__pipeTableCtx.actions.selectRow(row.dataset.rowId);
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

// Additional columns expose stored source facts; missing values remain unavailable.
const FAMILY_EXTRA_COLUMNS={
 PIPE:['innerDia','massPerLength','waterMassPerLength'],
 VALVE:['handwheelDia','diaphragmDia','rtjAdd','gap','leverLength'],
 FLANGE:['pcd','boltCount','boltLength','boltDia','rfDia','rfHeight','hubDia','weldDia','wnLength','bore','rtjRfDia','rtjRfHeight'],
 FITTING:['od','branchCenterToEnd','radius','overallLength','overCap','socketBore','socketDepth','femaleCenterToEnd','maleCenterToEnd','thickness','threadLength'],
 GASKET:['ringNo','pitchDia','landingId','landingOd','width'],
 LINE_BLANK:['innerDia','pitchDia','paddleLength','webWidth','webThickness','sourceCenterSpacing'],
 REDUCER:['smallSchedule','largeOd','smallOd','overallLength','largeWall','smallWall','weight'],
 OLET:['branchHeight','od','socketOd','hole','socketBore','socketDepth','weight'],
 SUPPORT:[]
};
const specialtyCols=['subtype','sourceDesignation','npsDn','weight','boltCount','source','dataStatus'];
const SOURCE_SUBTYPE_COLUMNS={
 BS10_TABLE:[...specialtyCols.slice(0,3),'fact:weights.sourceWeightColumn12Kg','fact:weights.sourceWeightColumn20Kg',...specialtyCols.slice(4)],
 API6B_WN:specialtyCols, API6B_THREADED:specialtyCols, API6B_BLIND:specialtyCols,
 COMPACT_SOURCE:[...specialtyCols.slice(0,3),'fact:weights.sourceWeightColumn4Kg','fact:weights.sourceWeightColumn5Kg',...specialtyCols.slice(4)],
 PRESSURE_SAFETY:['valveType','inletNps','inletClassRating','outletNps','outletClassRating','weight','outletDimensionA','inletDimensionB','sourceDimensionC','sourceClearance','source','dataStatus'],
 BALL:['valveType','endFacing','npsDn','classRating','f2f','shortF2f','weight','height','leverLength','source','dataStatus'],
 SQUARE_HEAD_PLUG:['subtype','npsDn','schedule','threadLength','headWidth','weight','headLength','source','dataStatus'],
 HEX_HEAD_PLUG:['subtype','npsDn','schedule','threadLength','acrossFlats','weight','headDepth','source','dataStatus'],
 ROUND_HEAD_PLUG:['subtype','npsDn','schedule','threadLength','headDia','weight','overallLength','source','dataStatus'],
 HEX_HEAD_BUSHING:['subtype','npsDn','schedule','threadLength','acrossFlats','weight','headDepth','source','dataStatus'],
 FLUSH_BUSHING:['subtype','npsDn','schedule','sourceThreadLength1','sourceThreadLength2','weight','sourceThreadLength3','source','dataStatus'],
 ELBOW_90_SR:['subtype','npsDn','schedule','centerToEnd','od','weight','source','dataStatus'],
 RETURN_180_LR:['subtype','npsDn','schedule','centerToEnd','od','weight','flatToBack','sourceTotal','source','dataStatus'],
 RETURN_180_SR:['subtype','npsDn','schedule','centerToEnd','od','weight','flatToBack','sourceTotal','source','dataStatus'],
 RETURN_180:['subtype','npsDn','schedule','centerToEnd','od','weight','flatToBack','sourceTotal','source','dataStatus'],
 STUB_END_SHORT:['subtype','npsDn','schedule','overallLength','od','weight','lapOd','minEndOd','maxEndOd','lapRadius','source','dataStatus'],
 STUB_END_LONG:['subtype','npsDn','schedule','overallLength','od','weight','lapOd','minEndOd','maxEndOd','lapRadius','source','dataStatus'],
 STUB_END:['subtype','npsDn','schedule','overallLength','od','weight','lapOd','minEndOd','maxEndOd','lapRadius','source','dataStatus'],
 SWAGE_NIPPLE:['subtype','npsDn','schedule','overallLength','largeOd','smallOd','largeWall','smallWall','weight','source','dataStatus'],
 NIPPLE:['subtype','npsDn','schedule','closedLength','shortLength','massPerLength','minLongLength','maxLongLength','source','dataStatus'],
 PADDLE_BLANK:['subtype','npsDn','classRating','thickness','weight','sourceCenterSpacing','webWidth','webThickness','sourceOpeningReference','indicatorHole','source','dataStatus'],
 PADDLE_SPACER:['subtype','npsDn','classRating','thickness','weight','sourceCenterSpacing','webWidth','webThickness','sourceOpeningReference','indicatorHole','source','dataStatus'],
 LATROLET:['oletType','npsDn','schedule','branchHeight','od','weight','hole','socketBore','socketDepth','source','dataStatus'],
 ELBOLET:['oletType','npsDn','schedule','branchHeight','od','weight','hole','socketBore','socketDepth','source','dataStatus']
};
export function tableFields(family,subtype) {
  const base=SOURCE_SUBTYPE_COLUMNS[subtype] ?? TABLE_COLUMNS[family?.family] ?? [...new Set([...(family?.keyFields ?? ['componentType', 'subtype', 'nps', 'dn']), 'dataStatus', 'source'])].slice(0, 9);
  return [...new Set([...base,...(SOURCE_SUBTYPE_COLUMNS[subtype]?[]:FAMILY_EXTRA_COLUMNS[family?.family]??[])])];
}

function rowHtml(row, fields, selectedId) {
  return `<tr class="${row.id === selectedId ? 'selected' : ''}" data-row-id="${esc(row.id)}">${fields.map((field) => cellHtml(row, field)).join('')}</tr>`;
}

function cellHtml(row, field) {
  const fact=tablePropertyFact(row,field);
  const val = fact?formatFact(fact):cellValue(row, field);
  const labelAttr = `data-field-label="${esc(fact&&field.startsWith(exactFieldPrefix)?fact.label:fieldLabel(field))}"${fact?` data-fact-path="${esc(fact.path)}" title="${esc(propertyTitle(fact))}"`:``}`;
  if (field === 'dataStatus') {
    const cls = val === 'READY' ? 'status' : val === 'PARTIAL' ? 'warn' : '';
    return `<td ${labelAttr} class="${cls}">${esc(val)}</td>`;
  }
  if (field === 'weight') {
    const copyBtn = copyIconButtonHtml({ value: val, rawValue: fact?.rawValue ?? extractRawNumericValue(val), label: 'Weight', compact: true });
    return `<td ${labelAttr} class="td-copy"><span class="cell-copy-wrap">${esc(val)}${copyBtn}</span></td>`;
  }
  return `<td ${labelAttr}>${esc(val)}</td>`;
}

function cellValue(row, field) {
  if (field === 'subtype') return subtypeOf(row);
  if (field === 'valveType') return row.valveType ?? subtypeOf(row);
  if (field === 'endFacing') return `${row.endType ?? '—'}${row.facing && row.facing !== 'NA' ? ` ${row.facing}` : ''}`;
  if (field === 'inletNps'||field==='outletNps') return displayNps(row[field]);
  if (field === 'inletClassRating'||field==='outletClassRating') return row[field]?'CL '+row[field]:'—';
  if (field === 'classRating') return row.classRating ? `CL ${String(row.classRating).replace(/^CL\s*/i, '')}` : '—';
  if (field === 'componentType') return row.componentType ?? row.component ?? '—';
  if (field === 'npsDn') {
    if (row.componentType === 'GASKET' && row.ringNo && row.dn == null) return row.ringNo;
    if(row.sourceSeries)return `${row.sourceSeries==='API6B'?'API nominal':'Source NB'} ${displayNps(row.nps)}`;
    return `NPS ${displayNps(row.nps ?? row.largeNps ?? '—')} / DN ${row.dn ?? '—'}`;
  }
  if (field === 'source') return row.source ? displaySourceText(String(row.source).split('/').pop()) : '—';
  if (PROPERTY_FIELDS.has(field)||field.startsWith(exactFieldPrefix)) return '—';
  if (field === 'material') return row.material ?? row.materialFamily ?? '—';
  if (field === 'largeNps' || field === 'smallNps') return displayNps(row[field]);
  if (field === 'schedule') return catalogRating(row) ? `Class ${catalogRating(row)}` : catalogSchedule(row) ?? '—';
  if (field === 'branchNps') return displayNps(row.branchNps ?? row.smallNps ?? row.nps ?? '—');
  return fmt(row[field]);
}

const dimKeys={
 sourceOpeningReference:['sourceOpeningReferenceMm'],indicatorHole:['indicatorHoleDiaMm'],
 waterMassPerLength:['weightWithWaterKgPerM'],
 handwheelDia:['handwheelDiaMm'],diaphragmDia:['diaphragmDiaMm'],rtjAdd:['rtjAddLengthMm'],gap:['gapMm'],
 pcd:['pcdMm','boltCircleMm'],boltCount:['boltCount'],boltLength:['boltLengthMm'],boltDia:['boltDiaMm'],rfDia:['rfDiaMm','raisedFaceDiaMm','raisedFaceDiameterMm'],rfHeight:['rfHeightMm','raisedFaceHeightMm'],hubDia:['hubXMm'],weldDia:['weldDiaMm'],wnLength:['wnLengthMm'],bore:['boreMm','soBoreMm'],rtjRfDia:['rtjRfDiaMm'],rtjRfHeight:['rtjRfHeightMm'],
 branchCenterToEnd:['branchCenterToEndMm'],radius:['radiusMm'],overCap:['overCapMm','overallCapMm'],socketOd:['socketOdMm'],socketBore:['socketBoreMm'],socketDepth:['socketDepthMm'],femaleCenterToEnd:['femaleCenterToEndMm'],maleCenterToEnd:['maleCenterToEndMm'],
 pitchDia:['pitchDiaMm'],landingId:['landingIdMm'],landingOd:['landingOdMm'],width:['widthMm'],paddleLength:['paddleLengthMm','handleLengthMm'],
 outletDimensionA:['outletDimensionAMm'],inletDimensionB:['inletDimensionBMm'],sourceDimensionC:['sourceDimensionCMm'],sourceClearance:['sourceClearanceMm'],
 threadLength:['threadLengthMm'],headWidth:['headWidthMm'],headLength:['headLengthMm'],headDia:['headDiaMm'],acrossFlats:['acrossFlatsMm'],headDepth:['headDepthMm'],sourceThreadLength1:['sourceThreadLength1Mm'],sourceThreadLength2:['sourceThreadLength2Mm'],sourceThreadLength3:['sourceThreadLength3Mm'],leverLength:['leverLengthMm'],
 flatToBack:['flatToBackMm'],sourceTotal:['sourceTotalMm'],
 lapOd:['lapOdMm'],minEndOd:['minEndOdMm'],maxEndOd:['maxEndOdMm'],lapRadius:['lapRadiusMm'],
 overallLength:['overallLengthMm'],largeOd:['largeEndOdMm'],smallOd:['smallEndOdMm'],largeWall:['largeWallMm'],smallWall:['smallWallMm'],
 closedLength:['closedLengthMm'],shortLength:['shortLengthMm'],minLongLength:['minLongLengthMm'],maxLongLength:['maxLongLengthMm'],
 sourceCenterSpacing:['sourceCenterSpacingMm'],webWidth:['webWidthMm'],webThickness:['webThicknessMm'],branchHeight:['heightAMm'],hole:['holeMm'],
 height:['heightMm','overallHeightMm'],od:['odMm','outerDiaMm'],flangeOd:['flangeOdMm','flangeOuterDiameterMm','outerDiaMm'],
 outerDia:['outerDiaMm','outerDiameterMm','odMm'],innerDia:['innerDiaMm','innerDiameterMm','idMm'],
 thickness:['thicknessMm','wallMm','flangeThicknessMm','blindThicknessMm','blindThickMm','lineBlankThicknessMm'],
 centerToEnd:['centerToEndMm','ctrToEndMm'],developedLength:['developedLengthMm','devLenMm'],
};
const PROPERTY_FIELDS=new Set(['f2f','shortF2f','weight','massPerLength',...Object.keys(dimKeys)]);
export function tablePropertyFact(row,field) {
 if(field.startsWith(exactFieldPrefix))return exactColumnFact(row,field);
 if(field==='f2f')return activeFaceToFaceFact(row);
 if(field==='socketBore')return factFromPaths(row,['socketBoreMm','dimensions.socketBoreMm']) ?? (factFromPaths(row,['dimensions.odMm'])?.sourceColumn==='SocketDia'?factFromPaths(row,['dimensions.odMm']):null);
 if(field==='shortF2f'){
  const end=String(row.endType??'').toUpperCase().replace(/[\\s_-]/g,''),facing=String(row.facing??'').toUpperCase();
  const k=end==='FLANGED'?(facing==='RF'?'shortPatternRfMm':facing==='RTJ'?'shortPatternRtjMm':null):['BW','BUTTWELD'].includes(end)?'shortPatternBwMm':null;
  return k?factFromPaths(row,['dimensions.'+k]):null;
 }
 if(field==='weight')return primaryWeightFact(row);
 if(field==='massPerLength')return factFromPaths(row,['weightKgPerM','weights.weightKgPerM','weights.emptyPipeKgPerM','weights.pipeKgPerM','weights.kgPerM']);
 if(field==='waterMassPerLength')return factFromPaths(row,['weightWithWaterKgPerM','weights.weightWithWaterKgPerM']);
 const keys=dimKeys[field];
 if(!keys)return null;
 const fact=factFromPaths(row,keys.flatMap(k=>[k,'dimensions.'+k,'bolting.'+k]));
 // SocketDia in legacy forged packs is a bore, not outside diameter.
 if(['od','outerDia','flangeOd'].includes(field)&&fact?.sourceColumn==='SocketDia')return null;
 return fact;
}
function fieldLabel(field) {
  if(field.startsWith(exactFieldPrefix))return exactColumnLabel(field);
  return ({
    shortF2f:'Short pattern F2F', valveType: 'Type', endFacing: 'End / Face', npsDn: 'NPS / DN', f2f: 'F2F', od: 'OD', flangeOd: 'O.D.',
    centerToEnd: 'C-E', developedLength: 'Dev. Len', largeNps: 'Large NPS', smallNps: 'Small NPS', branchNps: 'Branch NPS',
    sourceDesignation:'Source designation', dataStatus: 'Status', schedule: 'Schedule / Rating', endType:'End', overallLength:'End to end',massPerLength:'kg/m',largeOd:'Large OD',smallOd:'Small OD',largeWall:'Large wall',smallWall:'Small wall',sourceCenterSpacing:'Source CRS',
  }[field]) ?? prettyType(field);
}
function infoBadge(text) {
  return `<button type="button" class="info-dot" aria-label="${esc(text)}" aria-expanded="false" title="${esc(text)}">i</button><span class="table-info-note" role="status" hidden>${esc(text)}</span>`;
}
