import { getThemeCanvasPalette } from '../settings/settingsStore.js';
import { loopDrawing, rackSectionDrawing, rackPlanDrawing } from './bundleDrawingView.js';

let classesPromise = null;
const activeCanvases = new Map();
let renderGeneration=0;

async function loadCanvasClasses() {
  if (!classesPromise) {
    classesPromise = Promise.all([
      import('../../../spl2-bundle/js/spl2/spl2_loop_canvas.js'),
      import('../../../spl2-bundle/js/spl2/spl2_rack_canvas.js'),
      import('../../../spl2-bundle/js/spl2/spl2_simp_canvas.js'),
    ]).then(([loopMod, rackMod, simpMod]) => ({
      LoopCanvas: loopDrawing(loopMod.LoopCanvas),
      RackSectionCanvas: rackSectionDrawing(rackMod.RackSectionCanvas),
      RackPlanCanvas: rackPlanDrawing(rackMod.RackPlanCanvas),
      SimplifiedCanvas: simpMod.SimplifiedCanvas,
    }));
  }
  return classesPromise;
}

export function clearBundleCanvases() {
  renderGeneration++;
  for (const inst of activeCanvases.values()) {
    inst?.destroy?.();
  }
  activeCanvases.clear();
}

export async function mountAndDrawBundleCanvases(subTab, solved, theme = 'dark', onCanvasEdit = null, units = 'SI') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const generation=++renderGeneration,classes = await loadCanvasClasses();
  if(generation!==renderGeneration)return;
  for(const [id,inst] of activeCanvases)if(!inst.canvas?.isConnected){inst.destroy?.();activeCanvases.delete(id);}
  const palette = getThemeCanvasPalette(theme);

  if (subTab === 'loop') {
    const inst = ensureCanvas('canvas-loop', classes.LoopCanvas, palette, onCanvasEdit, units);
    if (inst && solved?.canvasDims) inst.updateDims(solved.canvasDims.s, solved.canvasDims.g, solved.canvasDims.h, solved.canvasDims.w, solved.canvasDims.specs, solved.canvasDims.route);
    else if (inst) { inst.dims = null; inst.render(); }
    return;
  }
  if (subTab === 'rack') {
    const sec = ensureCanvas('canvas-rack-section', classes.RackSectionCanvas, palette, onCanvasEdit, units);
    const plan = ensureCanvas('canvas-rack-plan', classes.RackPlanCanvas, palette, onCanvasEdit, units);
    if (sec) sec.updatePipes(solved?.pipesForCanvas ?? []);
    if (plan) plan.updatePipes(solved?.pipesForCanvas ?? []);
    return;
  }
  if (subTab === 'simp') {
    const simp = ensureCanvas('canvas-simp-3d', classes.SimplifiedCanvas, palette, onCanvasEdit);
    if (simp && solved?.valid) {
      simp.updateRouting(solved.canvasSegments, solved.rawDx, solved.rawDy, solved.rawDz, solved.isSI, solved.geometry);
    }
  }
}

export function adjustRackPlanZoom(action,canvasId='canvas-rack-plan') {
  const plan = activeCanvases.get(canvasId);
  if (!plan) return;
  if (action === 'zoom-in') plan.transform.scale *= 1.12;
  if (action === 'zoom-out') plan.transform.scale /= 1.12;
  if (action === 'font-in') plan.fontScale = (plan.fontScale || 1) * 1.12;
  if (action === 'font-out') plan.fontScale = (plan.fontScale || 1) / 1.12;
  if (action === 'reset') {
    plan.transform = { x: 0, y: 0, scale: 1 };
    plan.fontScale = 1;
  }
  plan.render();
}

export function resetBundleCanvas(canvasId) {
  const inst = activeCanvases.get(canvasId);
  if (!inst) return;
  inst.transform = { x: 0, y: 0, scale: 1 };
  inst.fontScale = 1;
  inst.render();
}

function ensureCanvas(canvasId, CanvasClass, palette, onCanvasEdit, units) {
  const el = document.getElementById(canvasId);
  if (!el) return null;
  let inst = activeCanvases.get(canvasId);
  if (!inst || inst.canvas !== el) {
    inst?.destroy?.();
    inst = new CanvasClass(canvasId);
    patchSafeResize(inst);
    observeParentResize(inst, el);
    activeCanvases.set(canvasId, inst);
  }
  inst.colors = { ...inst.colors, ...palette };
  inst.metricUnits = units === 'SI';
  bindCanvasEdit(el, onCanvasEdit);
  inst.allowDimensionEdit = Boolean(onCanvasEdit);
  inst.resize();
  return inst;
}

function patchSafeResize(inst) {
  inst.resize = () => {
    if (!inst.canvas?.isConnected || !inst.canvas?.parentElement) return;
    const { clientWidth, clientHeight } = inst.canvas;
    if (!clientWidth || !clientHeight) return;
    if (inst.canvas.width !== clientWidth) inst.canvas.width = clientWidth;
    if (inst.canvas.height !== clientHeight) inst.canvas.height = clientHeight;
    inst.render();
  };
}

function observeParentResize(inst, el) {
  if (typeof ResizeObserver !== 'function' || !el.parentElement) return;
  const ro = new ResizeObserver(() => inst.resize());
  ro.observe(el.parentElement);
  inst.resizeObserver = ro;
}

const editCallbacks = new WeakMap();
function bindCanvasEdit(el, onCanvasEdit) {
  editCallbacks.set(el,onCanvasEdit);
  if (el.dataset.editBound === 'true') return;
  el.dataset.editBound = 'true';
  el.addEventListener('canvas-edit', (event) => {
    if (event?.detail?.id != null) editCallbacks.get(el)?.(event.detail.id, event.detail.value);
  });
}
