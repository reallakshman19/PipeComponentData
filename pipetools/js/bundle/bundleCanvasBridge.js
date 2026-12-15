import { getThemeCanvasPalette } from '../settings/settingsStore.js';
import { loopDrawing, rackSectionDrawing, rackPlanDrawing } from './bundleDrawingView.js';

let classesPromise = null;
const activeCanvases = new Map();
let renderGeneration=0;
const viewMemory=new Map();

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

// Dispose the old drawing owner before workspace markup is replaced.
export function prepareBundleCanvasRender(){
 renderGeneration++;
 for(const [id,inst] of activeCanvases){
  viewMemory.set(id,inst.readViewState());
  inst.destroy();
 }
 activeCanvases.clear();
}
export function clearBundleCanvases(){
 prepareBundleCanvasRender();
 viewMemory.clear();
}

export async function mountAndDrawBundleCanvases(subTab,solved,theme='dark',onCanvasEdit=null,units='SI',host=document){
 const generation=++renderGeneration;
 const classes=await loadCanvasClasses();
 if(generation!==renderGeneration)return;
 const palette=getThemeCanvasPalette(theme);
 const mount=(id,C)=>ensureCanvas(id,C,palette,onCanvasEdit,units,host);
 const finish=(inst,available)=>{
  if(!inst)return;
  inst.canvas.dataset.bundleCanvasReady='true';
  inst.canvas.dataset.bundleDrawingState=available?'ready':'unavailable';
 };
 if(subTab==='loop'){
  const inst=mount('canvas-loop',classes.LoopCanvas),d=solved?.canvasDims;
  if(inst&&d)inst.updateDims(d.s,d.g,d.h,d.w,d.specs,d.route);
  else if(inst){inst.dims=null;inst.specs=null;inst.route=null;inst.render();}
  finish(inst,Boolean(d));return;
 }
 if(subTab==='rack'){
  const sec=mount('canvas-rack-section',classes.RackSectionCanvas),plan=mount('canvas-rack-plan',classes.RackPlanCanvas);
  const pipes=solved?.pipesForCanvas??[];
  if(sec)sec.updatePipes(pipes);
  if(plan)plan.updatePipes(pipes);
  finish(sec,pipes.length>0);finish(plan,pipes.length>0);return;
 }
 if(subTab==='simp'){
  const inst=mount('canvas-simp-3d',classes.SimplifiedCanvas);
  if(inst&&solved?.valid)inst.updateRouting(solved.canvasSegments??[],solved.rawDx,solved.rawDy,solved.rawDz,solved.isSI,solved.geometry);
  else if(inst)inst.updateRouting([],null,null,null,units==='SI',null);
  finish(inst,Boolean(solved?.valid));return;
 }
}

export function adjustRackPlanZoom(action,canvasId){
 const inst=activeCanvases.get(canvasId);
 if(!inst?.canvas?.isConnected)return false;
 return inst.applyViewAction(action);
}
export function resetBundleCanvas(canvasId){return adjustRackPlanZoom('reset',canvasId);}

function ensureCanvas(canvasId,CanvasClass,palette,onCanvasEdit,units,host){
 const el=host.querySelector('#'+canvasId);
 if(!el?.isConnected)return null;
 let inst=activeCanvases.get(canvasId);
 if(!inst||inst.canvas!==el){
  inst?.destroy();
  inst=new CanvasClass(canvasId);
  patchSafeResize(inst);
  observeParentResize(inst,el);
  activeCanvases.set(canvasId,inst);
  const view=viewMemory.get(canvasId);if(view)inst.restoreViewState(view);
  el.addEventListener('canvas-edit',event=>{
   if(activeCanvases.get(canvasId)===inst&&el.isConnected&&event.detail?.id!=null)onCanvasEdit?.(event.detail.id,event.detail.value);
  },{signal:inst.eventController.signal});
 }
 inst.colors={...inst.colors,...palette};
 inst.metricUnits=units==='SI';
 inst.allowDimensionEdit=Boolean(onCanvasEdit);
 inst.resize();
 return inst;
}

function patchSafeResize(inst) {
  inst.resize = () => {
    if (inst.eventController.signal.aborted || !inst.canvas?.isConnected || !inst.canvas?.parentElement) return;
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

