/** Auto-Collapsing Draw Console, Length Slider, Detents, Auto-1.5D Elbow toggle & 6-Axis D-Pad. */

import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { computeNtsNodePositions } from '../../../src/iso3d/isoNtsLayout.js';
import { extricateRouteFromNode, insertInlineComponent } from '../../../src/iso3d/isoRouteModel.js';
import { parseTypedXYZ, extricateRouteToPoint } from '../../../src/iso3d/isoDraftingCoords.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { finalizeRouteWithAutoFittings } from './state.js';
export { renderIsoStepperBarHtml } from './isoStepperBar.js';
import { bindIsoStepperBar } from './isoStepperBar.js';

export const AXIS_PILLS = ['AUTO', '+X', '-X', '+Y', '-Y', '+Z', '-Z'];
export const PLANE_PILLS = ['3D', 'XY', 'XZ', 'YZ'];
import { UNIT_MM, toRangeUnit, fromRangeUnit, isRangeResize, pipeRangeGeometry, rangeBoundsMm, switchRangeMode, updateRangeInput, applyBottomResize, reportResizeResult, previewRangeInput } from './isoRangeEditHelper.js';
export { UNIT_MM } from './isoRangeEditHelper.js';
const DETENT_MM = [400, 1000, 1500, 2000, 2500, 3000];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Auto-collapsing Draw Console: Length Slider, metric detents, Auto-1.5D Elbow toggle & XYZ mode. */
export function renderIsoRangeBarHtml(iso, seg) {
  if(iso.editMode!==true){
    return iso.doc.segments.length ? '' : '<button type="button" class="iso-apply-btn" data-iso-add-leg disabled>+ Add PIPE</button>';
  }
  const desktopSide = typeof window !== 'undefined' && window.innerWidth >= 960;
  const collapsed = Boolean(iso.activeDrawer) && (desktopSide ? iso.drawExpanded === 'closed' : iso.drawExpanded !== true);
  const editOn = iso.editMode === true;
  const dis = editOn ? '' : 'disabled';
  const g=pipeRangeGeometry(iso), resizing=isRangeResize(iso);
  const action=resizing?`<button type="button" class="iso-apply-btn" data-iso-bottom-resize>Resize ${esc(g.seg.id)}</button>`:`<button type="button" class="iso-apply-btn" data-iso-add-leg ${dis}>+ Add ${esc(iso.drawType)}</button>`;
  const modePills=g?`<div class="iso-axis-pills" role="group" aria-label="Length operation"><button type="button" class="iso-ax-btn ${resizing?'active':''}" data-iso-range-mode="resize" aria-pressed="${resizing}">Edit ${esc(g.seg.id)}</button><button type="button" class="iso-ax-btn ${resizing?'':'active'}" data-iso-range-mode="add" aria-pressed="${!resizing}">+ Add PIPE</button></div>`:'';
  const axLbl = iso.lockedAxis === 'AUTO' ? '+X' : iso.lockedAxis;
  if (collapsed) {
    return `<div class="iso-range-collapsed">
      <button type="button" class="iso-mini-btn" data-iso-toggle-draw>▸ ${resizing?'Resize '+esc(g.seg.id):'Draw'} (${esc(iso.rangeLengthInput)} ${esc(iso.rangeUnit)}${resizing?'':' · '+esc(axLbl)})</button>

      ${action}
    </div>`;
  }

  const isXyz = !resizing && iso.inputMode === 'XYZ';
  const bounds=rangeBoundsMm(iso), curMm=Number.isFinite(fromRangeUnit(iso))?fromRangeUnit(iso):bounds.min;
  const autoOn = iso.autoFittings !== false;
  const ratio = iso.elbowRatioD ?? 1.5;
  return `${modePills}${resizing?`<div class="iso-axis-pills">${iso.activeDrawer?`<button type="button" class="iso-mini-btn" data-iso-toggle-draw>▾ Hide</button>`:''}<button type="button" class="iso-mini-btn" data-iso-resize-anchor>⚓ ${esc(g.fixed.id)} fixed ⇄</button><span data-iso-range-delta>Current ${g.length.toFixed(1)} mm → ${curMm.toFixed(1)} mm</span></div>`:`<div class="iso-plane-row">
      <div class="iso-axis-pills" role="group" aria-label="Entry mode">
        ${iso.activeDrawer ? `<button type="button" class="iso-mini-btn" data-iso-toggle-draw title="Collapse Draw Bar">▾ Hide</button>` : ''}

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
    </div>`}
    ${!isXyz ? `
      <div class="iso-slider-row">
        <input type="range" min="${bounds.min}" max="${bounds.max}" step="any" data-iso-len-slider value="${curMm}" aria-label="${resizing?'Pipe resize':'Leg length'} slider (mm)">
        <button type="button" class="iso-mini-btn" data-iso-step="-100">−100</button>
        <button type="button" class="iso-mini-btn" data-iso-step="100">+100</button>
      </div>
      <div class="iso-axis-pills" role="group" aria-label="Preset lengths">
        ${DETENT_MM.map((mm) => `<button type="button" class="iso-ax-btn ${Math.round(curMm) === mm ? 'active' : ''}" data-iso-detent="${mm}">${mm >= 1000 ? `${mm / 1000}m` : '0.4m'}</button>`).join('')}
      </div>
      ${resizing?'':`<div class="iso-axis-pills" role="group" aria-label="Draw axis lock">${AXIS_PILLS.map((ax) => `<button type="button" class="iso-ax-btn ${iso.lockedAxis === ax ? 'active' : ''}" data-iso-axis-lock="${ax}">${ax}</button>`).join('')}</div>`}` : ''}
    <div class="iso-range-inputs">
      ${isXyz
        ? `<input type="text" class="iso-xyz-field" data-iso-xyz-input value="${esc(iso.xyzInput ?? '2000, 0, 0')}" placeholder="X, Y, Z (mm)" aria-label="Target XYZ mm" ${dis}><button type="button" class="iso-apply-btn" data-iso-add-xyz ${dis}>+ Route XYZ</button>`
        : `<input type="number" step="any" min="0" data-iso-range-len value="${esc(iso.rangeLengthInput)}" aria-label="Segment length" ${dis}><select data-iso-range-unit aria-label="Length unit">${Object.keys(UNIT_MM).map((u) => `<option value="${u}" ${iso.rangeUnit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>${action}${seg && iso.drawType !== 'PIPE' ? `<button type="button" class="iso-mini-btn" data-iso-splice-inline ${dis}>Splice ${esc(iso.drawType)}</button>` : ''}`}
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

  const fitDocCam = (next) => fitCameraToPoints((state.iso3d.overlay.nts ? computeNtsNodePositions(next) : next.nodes).map((n) => [n.x, n.y, n.z]), state.iso3d.camera, viewSize());
  const setInput=(str, source)=>{
    state.iso3d=updateRangeInput(state.iso3d,str);
    const num=host.querySelector('[data-iso-range-len]'), slider=host.querySelector('[data-iso-len-slider]'), delta=host.querySelector('[data-iso-range-delta]');
    const mm=fromRangeUnit(state.iso3d), geom=pipeRangeGeometry(state.iso3d);
    if(num && source!=='number')num.value=str;
    if(slider && source!=='slider' && Number.isFinite(mm)){const b=rangeBoundsMm(state.iso3d);slider.min=b.min;slider.max=b.max;slider.value=mm;}
    if(delta && geom)delta.textContent=Number.isFinite(mm)?`Current ${geom.length.toFixed(1)} mm → ${mm.toFixed(1)} mm (${(mm-geom.length).toFixed(1)})`:'Enter length';
    const ch=host.querySelector('#iso3d-canvas-host');if(ch)ch._isoProj=renderIsoCanvasSvg(ch,state.iso3d);
  };
  host.querySelectorAll('[data-iso-range-mode]').forEach(b=>b.addEventListener('click',()=>{state.iso3d=switchRangeMode(state.iso3d,b.dataset.isoRangeMode);rerender();}));
  host.querySelector('[data-iso-resize-anchor]')?.addEventListener('click',()=>{const iso=state.iso3d;state.iso3d={...iso,resizeFixedEnd:iso.resizeFixedEnd==='end'?'start':'end'};state.iso3d.dragPreview=previewRangeInput(state.iso3d);rerender();});
  host.querySelector('[data-iso-len-slider]')?.addEventListener('input',e=>setInput(toRangeUnit(Number(e.target.value),state.iso3d.rangeUnit),'slider'));
  host.querySelector('[data-iso-range-len]')?.addEventListener('input',e=>setInput(e.target.value,'number'));
  host.querySelector('[data-iso-range-unit]')?.addEventListener('change',e=>{
    const iso=state.iso3d,mm=fromRangeUnit(iso);state.iso3d=updateRangeInput({...iso,rangeUnit:e.target.value},Number.isFinite(mm)?toRangeUnit(mm,e.target.value):iso.rangeLengthInput);rerender();
  });
  host.querySelectorAll('[data-iso-step]').forEach(b=>b.addEventListener('click',()=>{const iso=state.iso3d;setInput(toRangeUnit(Math.max(2,(fromRangeUnit(iso)||0)+Number(b.dataset.isoStep)),iso.rangeUnit));rerender();}));
  host.querySelectorAll('[data-iso-detent]').forEach(b=>b.addEventListener('click',()=>{setInput(toRangeUnit(Number(b.dataset.isoDetent),state.iso3d.rangeUnit));rerender();}));
  host.querySelector('[data-iso-bottom-resize]')?.addEventListener('click',()=>{
    const iso=state.iso3d,result=applyBottomResize(iso);
    reportResizeResult(state,result,iso.doc.selectedSegmentId,onMutate,rerender);
  });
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
