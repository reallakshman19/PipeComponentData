/** Compact canvas controls and inspector actions for 3D Iso Draw. */
import { ISO_VIEW_PRESETS, fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { resolveSelectionColor } from '../../../src/iso3d/isoEditGuard.js';
import { ISO_COLOR_MODES } from '../../../src/iso3d/isoOverlayModes.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { scheduleIsoCanvasRedraw } from './isoCanvasHandlers.js';
import { closeIsoDrawer, hasIsoDesktopPanel, openIsoDrawer } from './isoPresentation.js';
import { drawingPlane } from '../../../src/iso3d/isoDrawingAxes.js';
import { toggleIsoEditing } from './isoCommandBar.js';
export { bindIso3dStrip, renderIso3dStripHtml } from './isoCommandBar.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderIsoCanvasHudHtml(iso) {
  const mode = iso.overlay.colorMode ?? 'stress';
  const selCol = resolveSelectionColor(iso);
  const viewPreset = Object.entries(ISO_VIEW_PRESETS).find(([,p])=>p.yawDeg===iso.camera.yawDeg && p.pitchDeg===iso.camera.pitchDeg)?.[0];
  return `<div class="iso-view-controls" role="group" aria-label="Drawing view">
    <div class="iso-zoom-controls">
      <button type="button" class="iso-hud-btn" data-iso-zoom="out" aria-label="Zoom out">−</button>
      <button type="button" class="iso-hud-btn" data-iso-zoom="in" aria-label="Zoom in">+</button>
      <button type="button" class="iso-hud-btn" data-iso-action="fit">Fit</button>
    </div>
    <select class="iso-hud-select" data-iso-color-mode aria-label="Color heatmap overlay">${ISO_COLOR_MODES.map(([k, lbl]) =>
      `<option value="${k}" ${mode === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select>
    <details class="iso-command-menu iso-view-menu" data-iso-menu="view">
      <summary class="iso-hud-btn">View</summary>
      <div class="iso-command-list">
        <label>Camera<select data-iso-view aria-label="3D view angle"><option value="">Custom angle</option>
          ${Object.entries(ISO_VIEW_PRESETS).map(([key, p]) => `<option value="${key}" ${viewPreset===key?'selected':''}>${esc(p.label.replace(/(XY|XZ|YZ)$/, plane => drawingPlane(plane, iso.drawingUpAxis)))}</option>`).join('')}</select></label>
        <button type="button" class="iso-hud-btn ${iso.overlay.nts ? 'is-on' : ''}" data-iso-overlay-btn="nts" aria-pressed="${Boolean(iso.overlay.nts)}">Not to scale</button>
        <button type="button" class="iso-hud-btn ${iso.overlay.labels ? 'is-on' : ''}" data-iso-overlay-btn="labels" aria-pressed="${iso.overlay.labels}">Labels</button>
        <label>Selection color<input type="color" data-iso-sel-color value="${esc(selCol)}" aria-label="Selection highlight color"></label>
      </div>
    </details>
    <small class="iso-view-count">${esc(iso.doc.activeNodeId)} · ${iso.doc.segments.length} seg</small>
  </div>`;
}

export function bindIsoStageControls(host, state, rerender) {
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
  host.querySelector('[data-iso-view]')?.addEventListener('change', event => {
    const preset = ISO_VIEW_PRESETS[event.currentTarget.value];
    if (!preset) return;
    event.currentTarget.closest('details').open = false;
    const pts = (host.querySelector('#iso3d-canvas-host')?._isoRenderNodes ?? state.iso3d.doc.nodes).map((n) => [n.x, n.y, n.z]);
    state.iso3d = { ...state.iso3d, camera: fitCameraToPoints(pts, { ...state.iso3d.camera, yawDeg: preset.yawDeg, pitchDeg: preset.pitchDeg }, viewSize()) };
    redrawCanvas();
  });
  host.querySelectorAll('[data-iso-open]').forEach((b) => b.addEventListener('click', () => {
    const target = b.dataset.isoOpen;
    const iso=state.iso3d;
    const nextDrawer = !hasIsoDesktopPanel() && iso.activeDrawer === target ? null : target;
    state.iso3d = nextDrawer ? openIsoDrawer(iso, nextDrawer) : closeIsoDrawer(iso);
    if (nextDrawer === 'support') void ensureIsoCatalogForSegment(state, 'SUPPORT', rerender);
    rerender();
    if (nextDrawer && !hasIsoDesktopPanel()) host.querySelector('[data-iso-drawer-tabs]')?.scrollIntoView({block:'nearest'});
  }));
  host.querySelectorAll('[data-iso-toggle-edit-mode]').forEach((b) => { b.onclick = () => {
    state.iso3d = toggleIsoEditing(state.iso3d);
    rerender();
  }; });
  host.querySelector('[data-iso-close-drawer]')?.addEventListener('click', () => {
    state.iso3d = closeIsoDrawer(state.iso3d);
    rerender();
  });
  host.querySelector('[data-iso-side-toggle]')?.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, sidePanelHidden: !state.iso3d.sidePanelHidden };
    rerender();
    host.querySelector('[data-iso-side-toggle]')?.focus({ preventScroll: true });
  });
}
