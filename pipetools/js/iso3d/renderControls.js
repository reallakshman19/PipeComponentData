/** Compact top ribbon, canvas HUD overlays & camera/stage controls for 3D Iso Draw. */

import { ISO_VIEW_PRESETS, fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { undoIsoDoc, redoIsoDoc, deleteSelection, createEmptyIsoDoc } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode, resolveSelectionColor } from '../../../src/iso3d/isoEditGuard.js';
import { ISO_COLOR_MODES } from '../../../src/iso3d/isoOverlayModes.js';
import { buildIsoExchange } from './isoExchangeDownload.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { scheduleIsoCanvasRedraw } from './isoCanvasHandlers.js';
import { importIsoUxmlFile, importRackLineIntoIso, loadWt01MockUxml, renderRackImportControl } from './isoMockLoader.js';
import { downloadText } from './isoSolverPanel.js';
import { bindIsoThumbRange, UNIT_MM } from './isoThumbControls.js';
import { buildSampleZLoopDoc } from './state.js';

export const ISO_COMPONENT_TYPES = Object.freeze([
  ['PIPE', 'Pipe'], ['ELBOW', 'Elbow'], ['TEE', 'Tee'], ['REDUCER', 'Reducer'], ['VALVE', 'Valve'], ['FLANGE', 'Flange'], ['OLET', 'Olet'],
]);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderIso3dStripHtml(iso, sectionDesigner = null) {
  const editOn = iso.editMode === true;
  const canUndo = editOn && (iso.doc.history?.past?.length ?? 0) > 0;
  const canRedo = editOn && (iso.doc.history?.future?.length ?? 0) > 0;
  return `<section class="strip iso-strip" data-iso-strip>
    <div class="iso-strip-row iso-scroll-strip" role="toolbar" aria-label="3D Iso Draw toolbar">
      <button type="button" class="seg-btn iso-edit-mode-btn ${editOn ? 'is-edit-on active' : 'is-edit-off'}" data-iso-toggle-edit-mode aria-pressed="${editOn}" title="Toggle dedicated Edit Mode (only Edit Mode allows geometry/property changes)">${editOn ? '✎ Edit' : '🔒 View'}</button>
      <span class="iso-strip-sep" aria-hidden="true"></span>
      ${editOn ? ISO_COMPONENT_TYPES.map(([k, lbl]) => `<button type="button" class="seg-btn ${iso.drawType === k ? 'active' : ''}" data-iso-comp="${k}">${esc(lbl)}</button>`).join('') : ''}
      <span class="iso-strip-sep" aria-hidden="true"></span>
      <button type="button" class="seg-btn" data-iso-action="undo" ${canUndo ? '' : 'disabled'}>Undo</button>
      <button type="button" class="seg-btn" data-iso-action="redo" ${canRedo ? '' : 'disabled'}>Redo</button>
      <button type="button" class="seg-btn" data-iso-action="delete" ${editOn && iso.doc.selectedSegmentId ? '' : 'disabled'}>Del</button>
      <button type="button" class="seg-btn" data-iso-action="sample">Sample Loop</button>
      <button type="button" class="seg-btn" data-iso-action="wt01" title="Load WT01_C2.uxml repository sample">⛁ WT01 UXML</button>
      ${renderRackImportControl(sectionDesigner)}
      <button type="button" class="iso-btn seg-btn" data-iso-action="export-uxml" ${iso.doc.segments.length ? '' : 'disabled'}>Export UXML</button>
      <button type="button" class="seg-btn" data-iso-action="import-uxml">Import UXML</button>
      <button type="button" class="seg-btn" data-iso-action="clear" ${editOn && iso.doc.segments.length ? '' : 'disabled'}>Clear</button>
      <input type="file" accept=".uxml,.xml,text/xml,application/xml" data-iso-uxml-file hidden />
    </div>
  </section>`;
}

export function renderIsoCanvasHudHtml(iso) {
  const ratio = iso.job?.status === 'DONE' ? iso.job.result?.maxRatio : null;
  const mode = iso.overlay.colorMode ?? 'stress';
  const selCol = resolveSelectionColor(iso);
  return `
    <div class="iso-canvas-hud iso-hud-tl">
      <button type="button" class="iso-hud-btn" data-iso-zoom="out" aria-label="Zoom out">−</button>
      <button type="button" class="iso-hud-btn" data-iso-zoom="in" aria-label="Zoom in">+</button>
      <button type="button" class="iso-hud-btn" data-iso-action="fit">Fit</button>
      <button type="button" class="iso-hud-btn ${iso.overlay.nts ? 'is-on' : ''}" data-iso-overlay-btn="nts" aria-pressed="${Boolean(iso.overlay.nts)}" title="Not-To-Scale display stretches fittings">NTS</button>
      <button type="button" class="iso-hud-btn ${iso.overlay.labels ? 'is-on' : ''}" data-iso-overlay-btn="labels" aria-pressed="${iso.overlay.labels}">Labels</button>
      <select class="iso-hud-select" data-iso-color-mode aria-label="Color heatmap overlay" title="Review inputs & results heatmap">${ISO_COLOR_MODES.map(([k, lbl]) => `<option value="${k}" ${mode === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select>
      <input type="color" class="iso-hud-color" data-iso-sel-color value="${esc(selCol)}" aria-label="Selection highlight color" title="Selection highlight color">
    </div>
    <div class="iso-canvas-hud iso-hud-tr">
      <span class="iso-hud-pill">${iso.overlay.nts ? 'NTS · ' : ''}${esc(iso.doc.activeNodeId)} · ${iso.doc.segments.length} seg</span>
      ${ratio != null ? `<span class="iso-hud-pill ${ratio > 1 ? 'is-err' : ''}">Ratio ${ratio.toFixed(2)}</span>` : ''}
    </div>
    <div class="iso-canvas-hud iso-hud-br" role="group" aria-label="3D view angle">
      ${Object.entries(ISO_VIEW_PRESETS).map(([key, p]) => `<button type="button" class="iso-hud-btn" data-iso-view="${key}">${esc(p.label.replace(/^ISO /, '').replace(/ (XY|XZ|YZ)$/, ' $1'))}</button>`).join('')}
    </div>`;
}

export function bindIso3dStrip(host, state, onMutateDoc, rerender, onLoadDoc = onMutateDoc) {
  host.querySelector('[data-iso-toggle-edit-mode]')?.addEventListener('click', () => {
    const nextEdit = state.iso3d.editMode !== true;
    state.iso3d = { ...state.iso3d, editMode: nextEdit, dragPreview: null, errorBanner: null, infoBanner: nextEdit ? 'Edit Mode ON: drawing & model edits unlocked' : 'View Mode ON (read-only): orbit, inspect & solve' };
    rerender();
  });
  host.querySelectorAll('[data-iso-comp]').forEach((btn) => btn.addEventListener('click', () => {
    const nextType = btn.dataset.isoComp;
    state.iso3d = { ...state.iso3d, drawType: nextType, infoBanner: `Tool: ${nextType}${state.iso3d.editMode ? '' : ' (enable Edit Mode to draw/splice)'}` };
    rerender();
  }));
  host.querySelectorAll('[data-iso-action]').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.isoAction, iso = state.iso3d;
    if (act === 'undo' || act === 'redo' || act === 'delete' || act === 'clear') {
      const g = assertIsoEditMode(iso, act);
      if (!g.ok) { state.iso3d = { ...iso, errorBanner: g.error }; return rerender(); }
    }
    if (act === 'undo') return onMutateDoc(undoIsoDoc(iso.doc), null);
    if (act === 'redo') return onMutateDoc(redoIsoDoc(iso.doc), null);
    if (act === 'delete') return onMutateDoc(deleteSelection(iso.doc), 'Deleted selected element');
    if (act === 'sample') {
      const sample = buildSampleZLoopDoc();
      const camera = fitCameraToPoints(sample.doc.nodes.map((n) => [n.x, n.y, n.z]), sample.camera, getIsoCanvasViewport(document.getElementById('iso3d-canvas-host')));
      state.iso3d = { ...iso, doc: sample.doc, camera, activeDrawer: iso.activeDrawer || 'solver', lastDrawerTab: iso.activeDrawer || 'solver', job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null } };
      return onLoadDoc(sample.doc, 'Loaded Sample 3D Z-Loop (8" Sch 40, 350°F, 1.5 MPa)');
    }
    if (act === 'wt01') return void loadWt01MockUxml(state, onLoadDoc, rerender);
    if (act === 'clear') {
      const empty = createEmptyIsoDoc();
      state.iso3d = { ...iso, doc: empty, solverMode: 'AUTO', inputMode: 'AXIS', stepperMode: 'seg', drawExpanded: false, activeDrawer: null, job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null }, livePreview: null };
      return onMutateDoc(empty, 'Cleared 3D isometric sketch');
    }
    if (act === 'export-uxml') {
      const exchange=buildIsoExchange(iso.doc);
      downloadText('pipetools-3d-iso.uxml.xml', exchange.xml, 'application/xml');
      state.iso3d = { ...iso, errorBanner:exchange.warning, infoBanner: `Exported UXML WT01 format (${iso.doc.nodes.length} nodes, ${iso.doc.segments.length} seg)` };
      return rerender();
    }
    if (act === 'import-uxml') return host.querySelector('[data-iso-uxml-file]')?.click();
  }));
  host.querySelector('[data-iso-rack-import]')?.addEventListener('change', (e) => {
    const lineId = e.target.value;
    e.target.value = '';
    importRackLineIntoIso(lineId, state, onLoadDoc, rerender);
  });
  host.querySelector('[data-iso-uxml-file]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    try { await importIsoUxmlFile(file, state, onLoadDoc, rerender); } finally { e.target.value = ''; }
  });
}

export function bindIsoStageControls(host, state, seg, onMutate, rerender) {
  const redrawCanvas = () => {
    const ch = host.querySelector('#iso3d-canvas-host');
    if (ch) scheduleIsoCanvasRedraw(ch, () => state.iso3d);
  };
  const viewSize = () => getIsoCanvasViewport(host.querySelector('#iso3d-canvas-host'));
  host.querySelector('[data-iso-action="fit"]')?.addEventListener('click', () => {
    const pts = (host.querySelector('#iso3d-canvas-host')?._isoRenderNodes ?? state.iso3d.doc.nodes).map((n) => [n.x, n.y, n.z]);
    state.iso3d = { ...state.iso3d, camera: fitCameraToPoints(pts, state.iso3d.camera, viewSize()) };
    redrawCanvas();
  });
  host.querySelectorAll('[data-iso-zoom]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.isoZoom === 'in' ? 1.2 : 0.82;
    state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, zoom: Math.max(0.01, Math.min(2.5, state.iso3d.camera.zoom * f)) } };
    redrawCanvas();
  }));
  host.querySelectorAll('[data-iso-overlay-btn]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.isoOverlayBtn;
    state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, [k]: !state.iso3d.overlay[k] } };
    rerender();
  }));
  host.querySelector('[data-iso-color-mode]')?.addEventListener('change', (e) => {
    state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, colorMode: e.target.value, heatmap: true } };
    rerender();
  });
  host.querySelector('[data-iso-sel-color]')?.addEventListener('input', (e) => {
    state.iso3d = { ...state.iso3d, selectionColor: e.target.value };
    redrawCanvas();
  });
  host.querySelectorAll('[data-iso-view]').forEach((btn) => btn.addEventListener('click', () => {
    const preset = ISO_VIEW_PRESETS[btn.dataset.isoView];
    if (!preset) return;
    const pts = (host.querySelector('#iso3d-canvas-host')?._isoRenderNodes ?? state.iso3d.doc.nodes).map((n) => [n.x, n.y, n.z]);
    state.iso3d = { ...state.iso3d, camera: fitCameraToPoints(pts, { ...state.iso3d.camera, yawDeg: preset.yawDeg, pitchDeg: preset.pitchDeg }, viewSize()) };
    redrawCanvas();
  }));
  const bindBtnState = (attr, stateKey, dataKey) => host.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, [stateKey]: b.dataset[dataKey] };
    rerender();
  }));
  bindBtnState('data-iso-axis-lock', 'lockedAxis', 'isoAxisLock');
  bindBtnState('data-iso-input-mode', 'inputMode', 'isoInputMode');
  bindBtnState('data-iso-plane', 'draftPlane', 'isoPlane');
  host.querySelector('[data-iso-plane-elev]')?.addEventListener('change', (e) => {
    const v = e.target.value.trim() ? Number(e.target.value) : NaN;
    if (Number.isFinite(v)) state.iso3d = { ...state.iso3d, draftElevationMm: v };
  });
  host.querySelector('[data-iso-xyz-input]')?.addEventListener('input', (e) => { state.iso3d.xyzInput = e.target.value; });
  host.querySelector('[data-iso-range-len]')?.addEventListener('input', (e) => { state.iso3d.rangeLengthInput = e.target.value; });
  host.querySelector('[data-iso-range-unit]')?.addEventListener('change', (e) => { const iso=state.iso3d, raw=iso.rangeLengthInput.trim(), next=e.target.value;
    const mm=raw?Number(raw)*UNIT_MM[iso.rangeUnit]:NaN;
    state.iso3d={...iso,rangeUnit:next,rangeLengthInput:Number.isFinite(mm)?String(mm/UNIT_MM[next]):raw,dragPreview:null};
    rerender(); });
  host.querySelectorAll('[data-iso-step]').forEach((b) => b.addEventListener('click', () => {
    const stepUnit = Number(b.dataset.isoStep) / (UNIT_MM[state.iso3d.rangeUnit] ?? 1);
    const next = Math.max(1, (Number(state.iso3d.rangeLengthInput) || 0) + stepUnit);
    state.iso3d = { ...state.iso3d, rangeLengthInput: Number.isInteger(next) ? String(next) : next.toFixed(2) };
    rerender();
  }));
  host.querySelectorAll('[data-iso-open]').forEach((b) => b.addEventListener('click', () => {
    const target = b.dataset.isoOpen;
    const nextDrawer = state.iso3d.activeDrawer === target ? null : target;
    state.iso3d = { ...state.iso3d, activeDrawer: nextDrawer, lastDrawerTab: nextDrawer ?? state.iso3d.lastDrawerTab, drawExpanded: false };
    const specSeg = seg ?? state.iso3d.doc.segments.at(-1);
    if (nextDrawer === 'spec') void ensureIsoCatalogForSegment(state, specSeg?.type ?? state.iso3d.drawType, rerender);
    rerender();
  }));
  host.querySelectorAll('[data-iso-toggle-edit-mode]').forEach((b) => b.addEventListener('click', () => {
    const nextEdit = state.iso3d.editMode !== true;
    state.iso3d = { ...state.iso3d, editMode: nextEdit, dragPreview: null, errorBanner: null, infoBanner: nextEdit ? 'Edit Mode ON: drawing & model edits unlocked' : 'View Mode ON (read-only): orbit, inspect & solve' };
    rerender();
  }));
  host.querySelector('[data-iso-close-drawer]')?.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, activeDrawer: null, drawExpanded: false };
    rerender();
  });
  bindIsoThumbRange(host, state, seg, onMutate, rerender);
}
