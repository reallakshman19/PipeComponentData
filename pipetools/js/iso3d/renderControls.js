/** Compact top ribbon, canvas HUD overlays & camera/stage controls for 3D Iso Draw. */

import { ISO_VIEW_PRESETS, fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { undoIsoDoc, redoIsoDoc, deleteSelection, createEmptyIsoDoc } from '../../../src/iso3d/isoRouteModel.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { bindIsoStepperBar, bindIsoThumbRange, UNIT_MM } from './isoThumbControls.js';
import { buildSampleZLoopDoc } from './state.js';

export const ISO_COMPONENT_TYPES = Object.freeze([
  ['PIPE', 'Pipe'], ['ELBOW', 'Elbow'], ['TEE', 'Tee'], ['REDUCER', 'Reducer'], ['VALVE', 'Valve'], ['FLANGE', 'Flange'], ['OLET', 'Olet'],
]);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderIso3dStripHtml(iso) {
  const canUndo = (iso.doc.history?.past?.length ?? 0) > 0;
  const canRedo = (iso.doc.history?.future?.length ?? 0) > 0;
  return `<section class="strip iso-strip" data-iso-strip>
    <div class="iso-strip-row iso-scroll-strip" role="group" aria-label="Component type">
      ${ISO_COMPONENT_TYPES.map(([k, lbl]) => `<button type="button" class="seg-btn ${iso.drawType === k ? 'active' : ''}" data-iso-comp="${k}">${esc(lbl)}</button>`).join('')}
    </div>
    <div class="iso-strip-row iso-scroll-strip" role="group" aria-label="Sketch actions">
      <button type="button" class="seg-btn" data-iso-action="undo" ${canUndo ? '' : 'disabled'}>Undo</button>
      <button type="button" class="seg-btn" data-iso-action="redo" ${canRedo ? '' : 'disabled'}>Redo</button>
      <button type="button" class="seg-btn" data-iso-action="delete" ${iso.doc.selectedSegmentId ? '' : 'disabled'}>Del</button>
      <button type="button" class="seg-btn" data-iso-action="sample">Sample Loop</button>
      <button type="button" class="seg-btn" data-iso-action="clear">Clear</button>
    </div>
  </section>`;
}

export function renderIsoCanvasHudHtml(iso) {
  const ratio = iso.job?.result?.maxRatio ?? iso.livePreview?.maxRatio;
  return `
    <div class="iso-canvas-hud iso-hud-tl">
      <button type="button" class="iso-hud-btn" data-iso-zoom="out" aria-label="Zoom out">−</button>
      <button type="button" class="iso-hud-btn" data-iso-zoom="in" aria-label="Zoom in">+</button>
      <button type="button" class="iso-hud-btn" data-iso-action="fit">Fit</button>
      <button type="button" class="iso-hud-btn ${iso.overlay.nts ? 'is-on' : ''}" data-iso-overlay-btn="nts" aria-pressed="${Boolean(iso.overlay.nts)}" title="Not-To-Scale display stretches fittings">NTS</button>
      <button type="button" class="iso-hud-btn ${iso.overlay.labels ? 'is-on' : ''}" data-iso-overlay-btn="labels" aria-pressed="${iso.overlay.labels}">Labels</button>
    </div>
    <div class="iso-canvas-hud iso-hud-tr">
      <span class="iso-hud-pill">${iso.overlay.nts ? 'NTS · ' : ''}${esc(iso.doc.activeNodeId)} · ${iso.doc.segments.length} seg</span>
      ${ratio != null ? `<span class="iso-hud-pill ${ratio > 1 ? 'is-err' : 'is-ok'}">Ratio ${ratio.toFixed(2)}</span>` : ''}
    </div>
    <div class="iso-canvas-hud iso-hud-br" role="group" aria-label="3D view angle">
      ${Object.entries(ISO_VIEW_PRESETS).map(([key, p]) => `<button type="button" class="iso-hud-btn" data-iso-view="${key}">${esc(p.label.replace(/^ISO /, '').replace(/ (XY|XZ|YZ)$/, ' $1'))}</button>`).join('')}
    </div>`;
}

export function bindIso3dStrip(host, state, onMutateDoc, rerender) {
  host.querySelectorAll('[data-iso-comp]').forEach((btn) => btn.addEventListener('click', () => {
    const nextType = btn.dataset.isoComp;
    state.iso3d = { ...state.iso3d, drawType: nextType, infoBanner: `Next component: ${nextType}${state.iso3d.activeDrawer === 'spec' ? ' (use Splice/Convert below for active pipe)' : ''}` };
    rerender();
  }));
  host.querySelectorAll('[data-iso-action]').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.isoAction, iso = state.iso3d;
    if (act === 'undo') return onMutateDoc(undoIsoDoc(iso.doc), null);
    if (act === 'redo') return onMutateDoc(redoIsoDoc(iso.doc), null);
    if (act === 'delete') return onMutateDoc(deleteSelection(iso.doc), 'Deleted selected element');
    if (act === 'sample') {
      const sample = buildSampleZLoopDoc();
      const camera = fitCameraToPoints(sample.doc.nodes.map((n) => [n.x, n.y, n.z]), sample.camera, getIsoCanvasViewport(document.getElementById('iso3d-canvas-host')));
      state.iso3d = { ...iso, doc: sample.doc, camera, activeDrawer: 'solver', job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null } };
      return onMutateDoc(sample.doc, 'Loaded Sample 3D Z-Loop (8" Sch 40, 350°F, 1.5 MPa)');
    }
    if (act === 'clear') {
      const empty = createEmptyIsoDoc();
      state.iso3d = { ...iso, doc: empty, solverMode: 'AUTO', inputMode: 'AXIS', stepperMode: 'seg', drawExpanded: false, activeDrawer: null, job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null }, livePreview: null };
      return onMutateDoc(empty, 'Cleared 3D isometric sketch');
    }
  }));
}

export function bindIsoStageControls(host, state, seg, onMutate, rerender) {
  const viewSize = () => getIsoCanvasViewport(host.querySelector('#iso3d-canvas-host'));
  host.querySelector('[data-iso-action="fit"]')?.addEventListener('click', () => {
    const pts = (host.querySelector('#iso3d-canvas-host')?._isoRenderNodes ?? state.iso3d.doc.nodes).map((n) => [n.x, n.y, n.z]);
    state.iso3d = { ...state.iso3d, camera: fitCameraToPoints(pts, state.iso3d.camera, viewSize()) };
    rerender();
  });
  host.querySelectorAll('[data-iso-zoom]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.isoZoom === 'in' ? 1.2 : 0.82;
    state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, zoom: Math.max(0.01, Math.min(2.5, state.iso3d.camera.zoom * f)) } };
    rerender();
  }));
  host.querySelectorAll('[data-iso-overlay-btn]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.isoOverlayBtn;
    state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, [k]: !state.iso3d.overlay[k] } };
    rerender();
  }));
  host.querySelectorAll('[data-iso-view]').forEach((btn) => btn.addEventListener('click', () => {
    const preset = ISO_VIEW_PRESETS[btn.dataset.isoView];
    if (!preset) return;
    const pts = (host.querySelector('#iso3d-canvas-host')?._isoRenderNodes ?? state.iso3d.doc.nodes).map((n) => [n.x, n.y, n.z]);
    state.iso3d = { ...state.iso3d, camera: fitCameraToPoints(pts, { ...state.iso3d.camera, yawDeg: preset.yawDeg, pitchDeg: preset.pitchDeg }, viewSize()) };
    rerender();
  }));
  const bindBtnState = (attr, stateKey, dataKey) => host.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, [stateKey]: b.dataset[dataKey] };
    rerender();
  }));
  bindBtnState('data-iso-axis-lock', 'lockedAxis', 'isoAxisLock');
  bindBtnState('data-iso-input-mode', 'inputMode', 'isoInputMode');
  bindBtnState('data-iso-plane', 'draftPlane', 'isoPlane');
  host.querySelector('[data-iso-plane-elev]')?.addEventListener('change', (e) => {
    const v = Number(e.target.value);
    if (Number.isFinite(v)) state.iso3d = { ...state.iso3d, draftElevationMm: v };
  });
  host.querySelector('[data-iso-xyz-input]')?.addEventListener('input', (e) => { state.iso3d.xyzInput = e.target.value; });
  host.querySelector('[data-iso-range-len]')?.addEventListener('input', (e) => { state.iso3d.rangeLengthInput = e.target.value; });
  host.querySelector('[data-iso-range-unit]')?.addEventListener('change', (e) => { state.iso3d.rangeUnit = e.target.value; });
  host.querySelectorAll('[data-iso-step]').forEach((b) => b.addEventListener('click', () => {
    const stepUnit = Number(b.dataset.isoStep) / (UNIT_MM[state.iso3d.rangeUnit] ?? 1);
    const next = Math.max(1, (Number(state.iso3d.rangeLengthInput) || 0) + stepUnit);
    state.iso3d = { ...state.iso3d, rangeLengthInput: Number.isInteger(next) ? String(next) : next.toFixed(2) };
    rerender();
  }));
  host.querySelectorAll('[data-iso-open]').forEach((b) => b.addEventListener('click', () => {
    const target = b.dataset.isoOpen;
    const nextDrawer = state.iso3d.activeDrawer === target ? null : target;
    state.iso3d = { ...state.iso3d, activeDrawer: nextDrawer, drawExpanded: false };
    const specSeg = seg ?? state.iso3d.doc.segments.at(-1);
    if (nextDrawer === 'spec') void ensureIsoCatalogForSegment(state, specSeg?.type ?? state.iso3d.drawType, rerender);
    rerender();
  }));
  host.querySelector('[data-iso-close-drawer]')?.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, activeDrawer: null, drawExpanded: false };
    rerender();
  });
  bindIsoStepperBar(host, state, rerender);
  bindIsoThumbRange(host, state, seg, onMutate, rerender);
}
