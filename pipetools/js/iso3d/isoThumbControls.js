/** Auto-Collapsing Draw Console, Length Slider, Detents, Auto-1.5D Elbow toggle & 6-Axis D-Pad. */

import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { computeNtsNodePositions } from '../../../src/iso3d/isoNtsLayout.js';
import { axisVector, extricateRouteFromNode, insertInlineComponent } from '../../../src/iso3d/isoRouteModel.js';
import { parseTypedXYZ, extricateRouteToPoint } from '../../../src/iso3d/isoDraftingCoords.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { finalizeRouteWithAutoFittings } from './state.js';
export { renderIsoStepperBarHtml } from './isoStepperBar.js';
import { bindIsoStepperBar } from './isoStepperBar.js';

export const AXIS_PILLS = ['AUTO', '+X', '-X', '+Y', '-Y', '+Z', '-Z'];
export const PLANE_PILLS = ['3D', 'XY', 'XZ', 'YZ'];
export const UNIT_MM = { mm: 1, m: 1000, in: 25.4, ft: 304.8 };
const DETENT_MM = [400, 1000, 1500, 2000, 2500, 3000];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function previewLegForInput(iso) {
  const activeNode = iso.doc.nodes.find((n) => n.id === iso.doc.activeNodeId);
  const lenMm = Number(iso.rangeLengthInput) * (UNIT_MM[iso.rangeUnit] ?? 1);
  if (!activeNode || !Number.isFinite(lenMm) || lenMm <= 0) return null;
  const ax = iso.lockedAxis === 'AUTO' ? '+X' : iso.lockedAxis;
  const dir = axisVector(ax);
  if (!dir) return null;
  const from = [activeNode.x, activeNode.y, activeNode.z];
  return { fromNodeId: activeNode.id, from, to: from.map((v, i) => v + dir[i] * lenMm), axis: ax, lengthMm: Math.round(lenMm) };
}

/** Auto-collapsing Draw Console: Length Slider, metric detents, Auto-1.5D Elbow toggle & XYZ mode. */
export function renderIsoRangeBarHtml(iso, seg) {
  const desktopSide = typeof window !== 'undefined' && window.innerWidth >= 960;
  const collapsed = Boolean(iso.activeDrawer) && (desktopSide ? iso.drawExpanded === 'closed' : iso.drawExpanded !== true);
  const editOn = iso.editMode === true;
  const dis = editOn ? '' : 'disabled';
  const axLbl = iso.lockedAxis === 'AUTO' ? '+X' : iso.lockedAxis;
  if (collapsed) {
    return `<div class="iso-range-collapsed">
      <button type="button" class="iso-mini-btn" data-iso-toggle-draw>▸ Draw (${esc(iso.rangeLengthInput)} ${esc(iso.rangeUnit)} · ${esc(axLbl)})</button>
      ${editOn ? '' : `<button type="button" class="iso-mini-btn iso-unlock-pill" data-iso-toggle-edit-mode>🔒 Unlock Edit</button>`}
      <button type="button" class="iso-apply-btn" data-iso-add-leg ${dis}>+ Add ${esc(iso.drawType)}</button>
    </div>`;
  }

  const isXyz = iso.inputMode === 'XYZ';
  const curMm = Math.max(100, Math.min(6000, Number(iso.rangeLengthInput) * (UNIT_MM[iso.rangeUnit] ?? 1) || 2000));
  const autoOn = iso.autoFittings !== false;
  const ratio = iso.elbowRatioD ?? 1.5;
  return `<div class="iso-plane-row">
      <div class="iso-axis-pills" role="group" aria-label="Entry mode">
        ${iso.activeDrawer ? `<button type="button" class="iso-mini-btn" data-iso-toggle-draw title="Collapse Draw Bar">▾ Hide</button>` : ''}
        ${!editOn ? `<button type="button" class="iso-mini-btn iso-unlock-pill" data-iso-toggle-edit-mode>🔒 View · Unlock Edit</button>` : ''}
        <button type="button" class="iso-ax-btn ${!isXyz ? 'active' : ''}" data-iso-input-mode="AXIS">Axis</button>
        <button type="button" class="iso-ax-btn ${isXyz ? 'active' : ''}" data-iso-input-mode="XYZ">XYZ</button>
        <button type="button" class="iso-ax-btn ${iso.toolMode === 'PICK' ? 'active' : ''}" data-iso-toggle-tool title="Toggle canvas tap/orbit vs active-node drag">${iso.toolMode === 'PICK' ? 'Orbit/Pick' : 'Drag Draw'}</button>
        <button type="button" class="iso-ax-btn ${autoOn ? 'active' : ''}" data-iso-toggle-autofit title="Auto-add ${ratio}D Elbow on turns & Tee/Weldolet on branches">${autoOn ? `Auto ${ratio}D` : 'Miter'}</button>
        ${autoOn ? `<button type="button" class="iso-mini-btn" data-iso-toggle-ratio title="Toggle Elbow radius 1.5D (LR) vs 1.0D (SR)">${ratio === 1 ? '1.0D' : '1.5D'}</button>` : ''}
      </div>
      <div class="iso-axis-pills" role="group" aria-label="Working plane">
        ${PLANE_PILLS.map((pl) => `<button type="button" class="iso-ax-btn ${(iso.draftPlane ?? '3D') === pl ? 'active' : ''}" data-iso-plane="${pl}">${pl}</button>`).join('')}
        ${(iso.draftPlane ?? '3D') !== '3D' ? `<input type="number" step="50" data-iso-plane-elev value="${esc(iso.draftElevationMm ?? 0)}" aria-label="Plane offset mm">` : ''}
      </div>
    </div>
    ${!isXyz ? `
      <div class="iso-slider-row">
        <input type="range" min="100" max="6000" step="100" data-iso-len-slider value="${Math.round(curMm)}" aria-label="Leg length slider (mm)">
        <button type="button" class="iso-mini-btn" data-iso-step="-100">−100</button>
        <button type="button" class="iso-mini-btn" data-iso-step="100">+100</button>
      </div>
      <div class="iso-axis-pills" role="group" aria-label="Preset lengths">
        ${DETENT_MM.map((mm) => `<button type="button" class="iso-ax-btn ${Math.round(curMm) === mm ? 'active' : ''}" data-iso-detent="${mm}">${mm >= 1000 ? `${mm / 1000}m` : '0.4m'}</button>`).join('')}
      </div>
      <div class="iso-axis-pills" role="group" aria-label="Draw axis lock">${AXIS_PILLS.map((ax) => `<button type="button" class="iso-ax-btn ${iso.lockedAxis === ax ? 'active' : ''}" data-iso-axis-lock="${ax}">${ax}</button>`).join('')}</div>` : ''}
    <div class="iso-range-inputs">
      ${isXyz
        ? `<input type="text" class="iso-xyz-field" data-iso-xyz-input value="${esc(iso.xyzInput ?? '2000, 0, 0')}" placeholder="X, Y, Z (mm)" aria-label="Target XYZ mm" ${dis}><button type="button" class="iso-apply-btn" data-iso-add-xyz ${dis}>+ Route XYZ</button>`
        : `<input type="number" step="any" min="1" data-iso-range-len value="${esc(iso.rangeLengthInput)}" aria-label="Segment length" ${dis}><select data-iso-range-unit aria-label="Length unit">${Object.keys(UNIT_MM).map((u) => `<option value="${u}" ${iso.rangeUnit === u ? 'selected' : ''}>${u}</option>`).join('')}</select><button type="button" class="iso-apply-btn" data-iso-add-leg ${dis}>+ Add ${esc(iso.drawType)}</button>${seg && iso.drawType !== 'PIPE' ? `<button type="button" class="iso-mini-btn" data-iso-splice-inline ${dis}>Splice ${esc(iso.drawType)}</button>` : ''}`}
    </div>`;
}

export function bindIsoThumbRange(host, state, seg, onMutate, rerender) {
  bindIsoStepperBar(host, state, onMutate, rerender);
  const viewSize = () => getIsoCanvasViewport(host.querySelector('#iso3d-canvas-host'));
  host.querySelector('[data-iso-toggle-draw]')?.addEventListener('click', () => {
    const desktopSide = typeof window !== 'undefined' && window.innerWidth >= 960;
    const isCollapsed = Boolean(state.iso3d.activeDrawer) && (desktopSide ? state.iso3d.drawExpanded === 'closed' : state.iso3d.drawExpanded !== true);
    state.iso3d = { ...state.iso3d, drawExpanded: isCollapsed ? true : (desktopSide ? 'closed' : false) };
    rerender();
  });
  host.querySelector('[data-iso-toggle-tool]')?.addEventListener('click', () => {
    const next = state.iso3d.toolMode === 'PICK' ? 'DRAW' : 'PICK';
    state.iso3d = { ...state.iso3d, toolMode: next, infoBanner: next === 'PICK' ? 'Canvas: Orbit & Pick only' : 'Canvas: Tap-drag active node enabled' };
    rerender();
  });
  host.querySelector('[data-iso-toggle-autofit]')?.addEventListener('click', () => {
    const next = state.iso3d.autoFittings === false;
    state.iso3d = { ...state.iso3d, autoFittings: next, infoBanner: next ? `Auto-Fittings ON (${state.iso3d.elbowRatioD ?? 1.5}D Elbows + Tee/Weldolet)` : 'Auto-Fittings OFF (straight miter corners)' };
    rerender();
  });
  host.querySelector('[data-iso-toggle-ratio]')?.addEventListener('click', () => {
    const next = (state.iso3d.elbowRatioD ?? 1.5) === 1.5 ? 1.0 : 1.5;
    state.iso3d = { ...state.iso3d, elbowRatioD: next, infoBanner: `Default auto-elbow radius set to ${next}D` };
    rerender();
  });

  const toUnitStr = (mm) => { const v = mm / (UNIT_MM[state.iso3d.rangeUnit] ?? 1); return Number.isInteger(v) ? String(v) : v.toFixed(2); };
  const fitDocCam = (next) => fitCameraToPoints((state.iso3d.overlay.nts ? computeNtsNodePositions(next) : next.nodes).map((n) => [n.x, n.y, n.z]), state.iso3d.camera, viewSize());

  host.querySelector('[data-iso-len-slider]')?.addEventListener('input', (e) => {
    const str = toUnitStr(Number(e.target.value));
    state.iso3d = { ...state.iso3d, rangeLengthInput: str, dragPreview: previewLegForInput({ ...state.iso3d, rangeLengthInput: str }) };
    const numBox = host.querySelector('[data-iso-range-len]');
    if (numBox) numBox.value = str;
    const ch = host.querySelector('#iso3d-canvas-host');
    if (ch) ch._isoProj = renderIsoCanvasSvg(ch, state.iso3d);
  });
  host.querySelectorAll('[data-iso-detent]').forEach((b) => b.addEventListener('click', () => {
    const str = toUnitStr(Number(b.dataset.isoDetent));
    state.iso3d = { ...state.iso3d, rangeLengthInput: str, dragPreview: previewLegForInput({ ...state.iso3d, rangeLengthInput: str }) };
    rerender();
  }));
  const commitRoute = (build, refit = true) => {
    const g = assertIsoEditMode(state.iso3d, 'add geometry');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; rerender(); return; }
    try {
      const { doc: next, msg } = build();
      if (refit) state.iso3d.camera = fitDocCam(next);
      state.iso3d.stepperMode = 'seg';
      onMutate(next, msg);
    } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message }; rerender(); }
  };

  host.querySelector('[data-iso-add-leg]')?.addEventListener('click', () => {
    const rawStr = host.querySelector('[data-iso-range-len]')?.value?.trim() ?? state.iso3d.rangeLengthInput;
    const lenMm = (rawStr ? Number(rawStr) : NaN) * (UNIT_MM[state.iso3d.rangeUnit] ?? 1);
    const axis = state.iso3d.lockedAxis === 'AUTO' ? '+X' : state.iso3d.lockedAxis;
    const originId = state.iso3d.doc.activeNodeId;
    commitRoute(() => finalizeRouteWithAutoFittings(state.iso3d, extricateRouteFromNode(state.iso3d.doc, { axis, lengthMm: lenMm, type: state.iso3d.drawType }), originId, `Added ${axis} ${Math.round(lenMm)} mm ${state.iso3d.drawType}`));
  });
  host.querySelector('[data-iso-splice-inline]')?.addEventListener('click', () => seg && commitRoute(() => {
    const res = insertInlineComponent(state.iso3d.doc, seg.id, { type: state.iso3d.drawType, lengthMm: 300 });
    return { doc: res.doc, msg: `Spliced inline ${state.iso3d.drawType} (${res.componentSegmentId})` };
  }, false));
  host.querySelector('[data-iso-add-xyz]')?.addEventListener('click', () => {
    const pt = parseTypedXYZ(host.querySelector('[data-iso-xyz-input]')?.value ?? state.iso3d.xyzInput);
    if (!pt) { state.iso3d = { ...state.iso3d, errorBanner: 'Enter X, Y, Z coordinates (mm), e.g. 3000, 0, 2000.' }; rerender(); return; }
    const originId = state.iso3d.doc.activeNodeId;
    commitRoute(() => finalizeRouteWithAutoFittings(state.iso3d, extricateRouteToPoint(state.iso3d.doc, pt, { type: state.iso3d.drawType, plane: state.iso3d.draftPlane, elevationMm: state.iso3d.draftElevationMm ?? 0 }), originId, `Routed ${state.iso3d.drawType} to [${pt.join(', ')}]`));
  });
}
