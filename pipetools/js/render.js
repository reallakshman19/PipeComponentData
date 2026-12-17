import {invalidateDrawingRequest} from './svg/drawingRequestState.js';
import {clearMountedDrawingControls} from './svg/mountedDrawingProvenance.js';
import {bindCatalogComparison} from './catalogComparisonView.js';
import {sourceReferenceMarkup,bindSourceReferenceView} from './sourceReferenceView.js';
import {visibleModule} from './settings/analysisVisibility.js';
import {engineeringViewScope,preserveEngineeringPanels} from './engineeringPanelState.js';
import { COMPONENTS, DISABLED_MODULES } from './data.js';
import { renderBundleInfo, renderBundleMain } from './bundle/bundleView.js';
import { renderDbCoverageStrip } from './db/dbCoverage.js';
import { renderPipeSpanInputs, renderPipeSpanMain } from './pipeSpan/ui.js';
import { renderSectionDesignerMain, renderSectionDesignerStrip } from './sectionDesigner/ui.js';
import { renderNetwork3dMain, renderNetwork3dStrip } from './network3d/ui.js';
import { renderIso3dMain, renderIso3dStrip } from './iso3d/ui.js';
import { renderReportsMain, renderReportsStrip } from './reports/ui.js';
import { bindPipeSpecDetailActions, syncDrawingActionAvailability } from './pipespecDetailActions.js';
import { initMobileViewBridge, orderModulesForViewport, syncMobileChromeState } from './mobileViewBridge.js';
import { syncMobileComponentRibbon, syncMobileDialWorkbench } from './mobileDialWorkbench.js';
import { catalogFacet, sameNpsValue } from './pipespecFilters.js';
import { renderPipeSpecInspector } from './pipespecInspector.js';
import { displayNps, highlightSelectedTableRow, prettyType, renderPipeSpecTablePanel, subtypeOf } from './pipespecTableView.js';
import { bindSearchStripActions, buildQuickSizePillsHtml, renderSearchStrip } from './search/searchStripView.js';
import { renderSettingsMain } from './settings/settingsView.js';
import { buildDimensionCalloutDiagnosticModel } from './svg/dimensionCalloutDiagnostics.js';
import { mountSpecificationOverlay, resetCalloutPanel, bindCalloutWorkspace } from './svg/specificationOverlay.js';
import { iconSvg, pipeSpanSvg } from './svg.js';
import { mountDxfSymbolSvg } from './svg/dxfSymbolEngine.js';
import { selectedDrawingTitle } from './svg/selectedDrawingIdentity.js';
import { hasPipeSpecSvgSupport } from './svg/pipeSpecSvgAdapter.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const disabledModules = new Set(DISABLED_MODULES);
const mountPipeSpecSvg = mountDxfSymbolSvg;

export function renderTabs(state, onSelect) {
  const host = document.getElementById('module-tabs');
  const shell = host.closest('.app-shell');
  const previewLabel=document.getElementById('preview-only-label');
  if(previewLabel)previewLabel.hidden=!state.activeModule||state.activeModule==='PipeSpec DB';
  const solverWorkspace = ['2D Bundle Calc', 'Section Designer'].includes(state.activeModule);
  if (shell) {
    if (solverWorkspace && shell.dataset.solverWorkspace !== state.activeModule) shell.querySelector('.workspace').scrollTop = 0;
    if (solverWorkspace) shell.dataset.solverWorkspace = state.activeModule;
    else delete shell.dataset.solverWorkspace;
  }
  host.innerHTML = orderModulesForViewport(state.modules.filter(name=>visibleModule(name,state.settings))).map((name) => {
    const disabled = disabledModules.has(name);
    const active = !disabled && name === state.activeModule;
    const attrs = disabled ? 'disabled aria-disabled="true" title="Coming soon" tabindex="-1"' : '';
    const label = name === '2D Bundle Calc' ? 'Analysis' : name === 'PipeSpec DB' ? 'Pipe and Fitting data' : name === 'Pipe Span' ? 'Pipe Support Span' : name;
    return `<button class="tab-btn ${active ? 'active' : ''} ${disabled ? 'disabled' : ''}" data-module="${esc(name)}" ${active ? 'aria-current="page"' : ''} ${attrs}>${esc(label)}</button>`;
  }).join('');
  host.querySelectorAll('button:not(:disabled)').forEach((button) => button.addEventListener('click', () => {
    const handler = typeof onSelect === 'function' ? onSelect : onSelect?.setModule;
    handler?.(button.dataset.module);
  }));
}

export function renderDashboards(state, actions) {
  initMobileViewBridge(document);
  syncMobileChromeState(state, document);
  if (state.activeModule !== 'PipeSpec DB') syncMobileDialWorkbench(state, actions, document);
  const host = document.getElementById('dashboard-zone');
  const refs=document.getElementById('catalog-source-reference-bottom');
  if(refs)refs.hidden=state.activeModule!=='PipeSpec DB';
  if (!host) return;
  if (state.activeModule === 'Pipe Span') return renderPipeSpanInputs(host);
  if (state.activeModule === 'Section Designer') return renderSectionDesignerStrip(host, state, actions);
  if (state.activeModule === '3D Stress & Network') return renderNetwork3dStrip(host, state, actions);
  if (state.activeModule === '3D Iso Draw') return renderIso3dStrip(host, state, actions);
  if (state.activeModule === 'Reports') return renderReportsStrip(host);
  if (state.activeModule === '2D Bundle Calc') return renderBundleInfo(host, state, actions);
  if (state.activeModule === 'Settings') {
    host.innerHTML = '';
    return;
  }
  const family = currentFamily(state);
  renderDbCoverageStrip(state.dbIndex);
  const issues=state.catalogIssuesByFamily?.[family?.family]??[];
  const notice=issues.length?`<div class="sd-alert-banner" role="status">Catalog incomplete: available records remain usable; source precedence may be incomplete. ${issues.map(i=>esc(i.context?.url??i.message)).join('; ')}</div>`:'';
  host.innerHTML = `${notice}${state.handoffWarning?`<p class="warn" role="status">${esc(state.handoffWarning)}</p>`:''}${renderSearchStrip(state)}${state.filters.component==='SUPPORT'?'<p class="muted" role="status">Support records are available through search; original drawing coverage varies.</p>':''}${componentTypeStrip(state, family)}${configStrip(state, family)}`;
  if(refs){const key=family?.family??'';if(refs.dataset.family!==key){refs.dataset.family=key;refs.innerHTML=sourceReferenceMarkup(key);bindSourceReferenceView(refs);}refs.hidden=!refs.firstElementChild;}
  bindSearchStripActions(host, actions);
  syncMobileComponentRibbon(state, families(state), actions, document);
  syncMobileDialWorkbench(state, actions, document);
  document.querySelectorAll('#dashboard-zone [data-card], #db-health-chip [data-card]').forEach((button) => {
    // Health controls may survive a dashboard repaint; replace, never accumulate, handlers.
    button.onclick=()=>actions.setFilter(button.dataset.group,button.dataset.card);
  });
  document.querySelectorAll('#dashboard-zone select[data-group]').forEach((select) => {
    select.addEventListener('change', () => actions.setFilter(select.dataset.group, select.value));
  });
  host.querySelector('[data-clear-filters]')?.addEventListener('click', () => actions.clearFilters?.());
}

export function renderMain(state, actions) {
  const host=document.getElementById('module-stage')??document.getElementById('table-frame');
  return preserveEngineeringPanels(state,host,engineeringViewScope(state),()=>drawMain(state,actions));
}
function drawMain(state, actions) {
  if(state.activeModule!=='PipeSpec DB')invalidateDrawingRequest(document.querySelector('[data-pipespec-source-svg-host]'));
  if (state.activeModule === 'Pipe Span') return renderPipeSpanMain(state, actions, pipeSpanSvg);
  if (state.activeModule === 'Section Designer') return renderSectionDesignerMain(state, actions);
  if (state.activeModule === '3D Stress & Network') return renderNetwork3dMain(state, actions);
  if (state.activeModule === '3D Iso Draw') return renderIso3dMain(state, actions);
  if (state.activeModule === 'Reports') return renderReportsMain(state,undefined,false,actions);
  if (state.activeModule === '2D Bundle Calc') return renderBundleMain(state, actions);
  if (state.activeModule === 'Settings') return renderSettingsMain(state, actions);
  // PipeSpec owns its separate, persistent workspace. The engineering stage is
  // inactive here; its former owners have been released by setModule. Capture
  // disclosure/scroll state in preserveEngineeringPanels before removing DOM.
  const stage=document.getElementById('module-stage');
  if(stage?.firstChild)stage.replaceChildren();
  renderPipeSpecWorkspace(state, actions);
}

function renderPipeSpecWorkspace(state, actions) {
  const ws = document.getElementById('pipespec-workspace');
  const prefs = state.tablePrefs ?? { showAllColumns: false, compact: true, layout: 'split' };
  if (ws) {
    ws.classList.toggle('layout-focus-table', prefs.layout === 'focus-table');
    ws.classList.toggle('layout-focus-svg', prefs.layout === 'focus-svg');
  }
  renderPipeSpecTablePanel(state, actions, prefs, { currentFamily });
  renderSelectionPanels(state, actions);
}

export function renderSelectionPanels(state, actions) {
  syncMobileChromeState(state, document);
  highlightSelectedTableRow(state.selectedId);
  const inspectorBody = document.getElementById('inspector-body');
  if (inspectorBody) {
    inspectorBody.innerHTML = renderPipeSpecInspector(state.selectedRow,state.settings);
    inspectorBody.querySelector('[data-handoff-target="pipe-span"]')?.addEventListener('click', () => actions.handoffToPipeSpan?.(state.selectedRow));
    inspectorBody.querySelector('[data-handoff-target="bundle"]')?.addEventListener('click', () => actions.handoffToBundle?.(state.selectedRow));
  }
  const row=state.selectedRow;
  bindCalloutWorkspace(document);
  renderSourceSvgPanel(row);
  bindPipeSpecDetailActions(row);
  bindCatalogComparison(state);
  if (state.activeModule === 'PipeSpec DB') syncMobileDialWorkbench(state, actions, document);
}

function componentTypeStrip(state, family) {
  const types = catalogFacet(state.allRows, state.filters, 'subtype');
  const componentCards = families(state).map((item) => card(item.family, item.label, item.rowCount ?? 0, state.filters.component === item.family, 'component', item.svgSupported)).join('');
  const typeValues = types.length ? types : (family?.subtypes ?? []).map(value=>({value,count:0}));
  const typeChips = typeValues.length ? subtypeChip('', 'All', !state.filters.subtype)+typeValues.map(({value,count}) => subtypeChip(value, `${prettyType(value)} (${count})`, state.filters.subtype === value)).join('') : '<span class="type-empty">Select a component</span>';
  return `<section class="strip component-strip component-type-strip"><div class="strip-title">Components</div><div class="component-type-layout">
    <div class="component-group" aria-label="Components">${componentCards}</div>
    <div class="type-group" aria-label="${esc(subtypeTitle(family?.family))}"><span class="type-label">Type</span>${typeChips}</div>
  </div></section>`;
}

function configStrip(state, family) {
  const fields = [['End', 'endType'], ['Facing', 'facing'], ['Class', 'classRating'], ['Rating', 'pressureRating'], ['Schedule', 'schedule'], ['Size', 'nps'], ['DN','dn'], ['Standard','standard'], ['Material','materialFamily'], ['Ring','ringNo'], ['Attachment','attachmentRule'], ['Status','dataStatus']]
    .map(([label,key])=>[label,key,catalogFacet(state.allRows,state.filters,key)])
    .filter(([,key,items]) => items.length || state.filters[key]);
  const html = fields.map(([label, key, items]) => filterGroup(state, label, key, items)).join('');
  const hasFilter = Object.entries(state.filters).some(([key,value])=> !['component','valveType'].includes(key)&&Boolean(value));
  const clearBtn = hasFilter ? '<button class="seg-btn" type="button" data-clear-filters="true">Clear filters</button>' : '';
  return html ? `<section class="strip filter-strip"><div class="strip-title">Filters</div><div class="mobile-filter-sheet-head"><strong>Component filters</strong><button type="button" data-mobile-filter-close>Done</button></div><div class="segment-row">${html}${clearBtn}</div></section>` : '';
}

function filterGroup(state, label, key, items) {
  const selected = state.filters[key];
  items.sort((a,b)=>sortValues(a.value,b.value));
  const values = items.map(item=>item.value);
  if (key === 'nps') {
    const options = items.map(({value,count}) => `<option value="${esc(value)}" ${sameNpsValue(selected,value) ? 'selected' : ''}>NPS ${esc(displayValue(key, value))} (${count})</option>`).join('');
    return `<span class="segment-label">${label}</span><select class="seg-select" data-group="${key}" aria-label="Filter by ${label}"><option value="" ${!selected ? 'selected' : ''}>All (${values.length})</option>${options}</select>${buildQuickSizePillsHtml(values, selected, (v) => displayValue(key, v))}`;
  }
  const all = `<button class="seg-btn ${!selected ? 'active' : ''}" data-group="${key}" data-card="">All</button>`;
  if (['dn','standard','ringNo'].includes(key)) {
    const options=items.map(({value,count})=>`<option value="${esc(value)}" ${String(selected)===value?'selected':''}>${esc(displayValue(key,value))} (${count})</option>`).join('');
    return `<span class="segment-label">${label}</span><select class="seg-select" data-group="${key}" aria-label="Filter by ${label}"><option value="">All</option>${options}</select>`;
  }
  const buttons = items.map(({value,count}) => `<button class="seg-btn ${String(selected) === String(value) ? 'active' : ''}" data-group="${key}" data-card="${esc(value)}" title="${count} matching records">${esc(displayValue(key, value))}</button>`).join('');
  return `<span class="segment-label">${label}</span>${all}${buttons}`;
}

function card(key, label, count, active, group, svgSupported = true) {
  const badge = svgSupported ? '' : '<em class="partial-dot" title="SVG pending"></em>';
  return `<button class="card-btn ${active ? 'active' : ''}" data-group="${group}" data-card="${esc(key)}" ${group==='component'&&key==='SUPPORT'?'disabled aria-disabled="true" title="Support tab disabled"':''}>${iconSvg(key)}<strong>${esc(label)}${badge}</strong><small>${esc(count)}</small></button>`;
}

function subtypeChip(key, label, active) {
  return `<button class="seg-btn subtype-chip ${active ? 'active' : ''}" data-group="subtype" data-card="${esc(key)}">${esc(label)}</button>`;
}

function renderSourceSvgPanel(row) {
  const title = document.getElementById('source-svg-title');
  const kicker = document.getElementById('source-svg-kicker');
  const host = document.getElementById('source-svg-body');
  if (!title || !kicker || !host) return;
  invalidateDrawingRequest(host.querySelector('[data-pipespec-source-svg-host]'));
  const panel = document.getElementById('source-svg-panel');
  if (panel) {
    delete panel.dataset.currentSourceCode;
    clearMountedDrawingControls(panel);
  }
  title.textContent = row ? selectedDrawingTitle(row) : 'Centre Canvas';
  title.title=title.textContent;
  kicker.textContent = row ? 'DXF manifest lookup · DB dimensions overlay' : 'Source SVG';
  if (!row) return clearSourceSvgPanel('Select a row to preview its DXF-derived source SVG.');
  const rowId = String(row.id ?? '');
  host.dataset.pipeSpecLegacySupport = String(hasPipeSpecSvgSupport(row));
  host.innerHTML = `<div class="source-svg-stage"><div class="source-svg-canvas"><div data-pipespec-source-svg-host="true" data-row-id="${esc(rowId)}"><div class="svg-loading">Loading DXF-derived SVG…</div></div><div data-drawing-feedback><p data-drawing-request-status role="status" hidden></p><div data-drawing-readout aria-hidden="true" hidden></div></div></div><div class="drawing-action-status" data-detail-status="true" role="status" aria-live="polite"></div></div>`;
  const activeMount = host.querySelector('[data-pipespec-source-svg-host]');
  mountSpecificationOverlay(activeMount.closest('.source-svg-canvas'),buildDimensionCalloutDiagnosticModel(row,{sourceCode:'Loading drawing',family:row.componentType},[]),{pending:true});
  const isCurrent = () => activeMount.isConnected && host.querySelector('[data-pipespec-source-svg-host]') === activeMount;
  mountPipeSpecSvg(row, activeMount).then((result) => {
    if (!isCurrent() || result.status === 'SUPERSEDED') return;
    syncDrawingActionAvailability();
    if (result.status === 'OK') {
      title.textContent = selectedDrawingTitle(row);
      kicker.textContent = activeMount.dataset.sourceDrawingDescription || `${result.sourceCode} · ${result.symbol.family} · ${result.symbol.referenceOnly?'Original reference profile · NTS':(result.symbol.standard || 'standard pending')+' · source row dimensions'}`;
    } else if (result.status === 'SOURCE_FACT_SHEET') {
      title.textContent = selectedDrawingTitle(row);
      kicker.textContent = result.reason;
    } else if (result.status === 'SCHEMATIC_FALLBACK') {
      title.textContent = selectedDrawingTitle(row);
      kicker.textContent = `${result.sourceCode} · Project-default schematic · not manufacturer data`;
    } else {
      if (!host.querySelector('[data-pipespec-source-svg-host] .svg-unavailable')) host.querySelector('[data-pipespec-source-svg-host]').textContent = `SVG not available: ${result.reason}`;
      title.textContent = selectedDrawingTitle(row);
      kicker.textContent = `${result.status} · ${result.reason}`;
    }
  }).catch((error) => {
    if (isCurrent()) {activeMount.textContent = 'SVG not available: ' + error.message;
      syncDrawingActionAvailability();
      mountSpecificationOverlay(activeMount.closest('.source-svg-canvas'),buildDimensionCalloutDiagnosticModel(row,{sourceCode:'Drawing unavailable',family:row.componentType},[]));}
  });
}

function clearSourceSvgPanel(message) {
  resetCalloutPanel(document);
  const host = document.getElementById('source-svg-body');
  if (host) host.innerHTML = `<div class="source-svg-stage"><div class="source-svg-canvas"><div class="svg-unavailable">${esc(message)}</div></div><div class="drawing-action-status" data-detail-status="true" role="status" aria-live="polite"></div></div>`;
}

function currentFamily(state) {
  return state.currentDbFamily ?? families(state).find((entry) => entry.family === state.filters.component) ?? null;
}

function families(state) {
  return state.dbFamilies?.length ? state.dbFamilies : COMPONENTS.map((item) => ({ family: item.key, label: item.label, rowCount: item.count ?? 0, svgSupported: item.svgSupported }));
}

function itemLabel(row) { return `${row.componentType ?? row.component ?? 'Component'}${subtypeOf(row) ? ` / ${subtypeOf(row)}` : ''}`; }
function displayValue(key, value) { return key === 'classRating' ? `CL ${value}` : key === 'pressureRating' ? (/psi$/i.test(value)?String(value):`Class ${value}`) : key === 'nps' ? String(value).split('x').map(displayNps).join(' × ') : key === 'endType' ? ({BUTTWELD:'Buttweld',SOCKET_WELD:'Socket weld',THREADED:'Threaded'}[value]??prettyType(value)) : prettyType(value); }
function subtypeTitle(family) { return ({ VALVE: 'Valve Type', FLANGE: 'Flange Type', FITTING: 'Fitting Type', GASKET: 'Gasket Type', LINE_BLANK:'Blank Type', SUPPORT: 'Support Type', REDUCER: 'Reducer Type', OLET: 'Olet Type' }[family]) ?? 'Type'; }
function sortValues(a, b) {
  const [na, nb] = [parseNpsNumber(a), parseNpsNumber(b)];
  return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : String(a).localeCompare(String(b));
}
function parseNpsNumber(value) {
  const clean = displayNps(value).replace(/["']/g, '').trim();
  if (!clean) return NaN;
  const direct = Number(clean);
  if (Number.isFinite(direct)) return direct;
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(clean);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(clean);
  return frac && Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : NaN;
}
