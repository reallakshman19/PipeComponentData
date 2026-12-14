import {toggleSpecificationOverlay,syncSpecificationToggle} from './svg/specificationOverlay.js';
import {drawingSelectionSelector} from './svg/readableDrawingLabels.js';
import {bindDrawingMenu} from './drawingMenu.js';
import {bindDrawingFactSelection} from './drawingFactSelection.js';
import {downloadOffsetsJson,downloadSelectedSvg,serializeSelectedSvg} from './svg/sourceSvgExport.js';
import { openSvgLightbox } from './svg/svgPreviewLightbox.js';
import { refreshNativeDimensionLayout, preferredDimensionTarget } from './svg/nativeDimensionLayout.js';
import { focusMountedDimension, locateMountedDimension, readMountedDrawing } from './svg/dimensionFocus.js';
import { computeAutoSourceSvgOffset } from './svg/sourceSvgAutoFit.js';
import { clearLastSvgView, clearSourceSvgOffset, exportSourceSvgOffsetsPayload, loadLastSvgView, drawingSessionKey, loadLocalSvgOffset, offsetStatusText, saveLastSvgView, saveSourceSvgOffset } from './svg/sourceSvgOffsetStore.js';
import { bindTouchPinchZoom } from './svg/touchZoomHelper.js';
import { writeClipboardText } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const FIT_SCALE = 0.96;
const MIN_SCALE = 0.25;
const MAX_SCALE = 5.0;
const DEFAULT_PAN_X = '0px';
const DEFAULT_PAN_Y = '0px';

let activeRow = null;
export function bindPipeSpecDetailActions(row) {
  activeRow = row ?? null;
  const inspector = document.getElementById('inspector-body');
  const source = document.getElementById('source-svg-panel');
  bindDrawingMenu(source);
  if(source&&!source.dataset.drawingAvailabilityBound){source.dataset.drawingAvailabilityBound='true';source.addEventListener('drawing-view-mounted',syncDrawingActionAvailability);}
  if (!inspector && !source) return;
  for (const host of [inspector, source].filter(Boolean)) {
    for (const button of host.querySelectorAll('[data-detail-action]')) {
      const action = button.dataset.detailAction;
      button.disabled = !row && action !== 'open-drawing-specs' && !action.startsWith('tab-');
      if (!row) button.onclick = action === 'open-drawing-specs' ? () => toggleSpecificationOverlay(source) : null;
    }
  }
  for (const control of source?.querySelectorAll('.native-text-control select,[data-mobile-expand-drawing]') ?? []) control.disabled = !row;
  if (!row) { syncDrawingActionAvailability(); return; }
  bindDrawingFactSelection(source,{svg:sourceSvg,locate:index=>locateDimension(source,index),report:message=>setStatus(source,message)});
  initSourceViewport();
  bindSourcePan();
  syncSpecificationToggle(source);
  [inspector, source].filter(Boolean).forEach((host) => {
    host.querySelectorAll('[data-detail-action]').forEach((button) => {
      button.onclick = () => runDetailAction(button.dataset.detailAction, { button, host: button.closest('.panel') ?? host, payload: activeRow ? JSON.stringify(activeRow, null, 2) : null });
    });
  });
  syncDrawingActionAvailability();
}

const drawingActions = new Set(['download-svg','open-svg-preview','svg-fit','svg-focus-dimension','svg-read-drawing','svg-pan-home','svg-fix-offset','svg-clear-saved','svg-zoom-in','svg-zoom-out']);
export function syncDrawingActionAvailability() {
 const panel=sourcePanel();if(!panel)return;
 const ready=Boolean(sourceSvg());
 for(const b of panel.querySelectorAll('[data-detail-action]'))if(drawingActions.has(b.dataset.detailAction))b.disabled=!ready||(b.dataset.detailAction==='svg-clear-saved'&&!loadLocalSvgOffset(panel.dataset.currentSourceCode));
 for(const c of panel.querySelectorAll('.native-text-control select,[data-mobile-expand-drawing]'))c.disabled=!ready||(c.matches('[data-native-dimension-boost]')&&!['auto','uniform'].includes(panel.querySelector('[data-native-dimension-size]')?.value))||(c.matches('[data-label-spread-mode]')&&panel.querySelector('[data-native-dimension-size]')?.value==='original');
}

async function runDetailAction(action, context) {
  if (action?.startsWith('tab-')) return selectTab(context, action.replace('tab-', ''));
  if (action === 'copy-json' && !context.payload) return setStatus(context.host, 'No selected component');
  if (['download-svg','open-svg-preview','svg-fit','svg-focus-dimension','svg-read-drawing','svg-pan-home','svg-fix-offset','svg-clear-saved','svg-zoom-in','svg-zoom-out'].includes(action) && !sourceSvg()) return setStatus(context.host, 'Drawing not available for selected component');
  if (action === 'svg-clear-saved') return clearSavedSvg(context.host);
  if (action === 'svg-export-offsets') return exportOffsets(context.host);
  if (action === 'svg-zoom-in') return zoomSvg(context.host, 0.12);
  if (action === 'svg-zoom-out') return zoomSvg(context.host, -0.12);
  if (action === 'svg-fit') return fitSvg(context.host);
  if (action === 'svg-focus-dimension') return focusDimension(context.host);
  if (action === 'svg-read-drawing') return readDrawing(context.host);
  if (action === 'svg-pan-home') return resetSvg(context.host);
  if (action === 'svg-fix-offset') return fixSvgOffset(context);
  if (action === 'copy-json') return copyJson(context);
  if (action === 'open-svg-preview') return openSvgPreview(context);
  if (action === 'download-svg') {const svg=sourceSvg();return setStatus(context.host,svg&&downloadSelectedSvg(svg)?'Selected drawing exported':'Drawing not available');}
  if (action === 'open-drawing-specs') {toggleSpecificationOverlay(sourcePanel());return;}
}

function selectTab({ button, host }, tab) {
  host.querySelectorAll('[data-inspector-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.inspectorPanel !== tab;
  });
  host.querySelectorAll('[data-tab-target]').forEach((tabButton) => {
    tabButton.classList.toggle('active', tabButton === button);
  });
  setStatus(host, `${tab.toUpperCase()} view selected`);
}

async function copyJson({ button, host, payload }) {
  try {
    await writeClipboardText(payload);
    setStatus(host, 'Copied row JSON');
    pulseButton(button, 'Copied');
  } catch (error) {
    setStatus(host, `Copy failed: ${error.message}`);
  }
}

function initSourceViewport() {
  const panel = sourcePanel();
  if (!panel) return;
  setViewport(loadLastSvgView(drawingSessionKey(panel.dataset.currentSourceCode,activeRow?.id)) || { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y, source:'auto-fit-measured' });
}

function bindSourcePan() {
  const canvas = document.querySelector('[data-pipespec-source-svg-host]');
  if (!canvas || canvas.dataset.panBound === 'true') return;
  canvas.dataset.panBound = 'true';
  let drag = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (!sourceTarget() || event.button !== 0 || drag || canvas.dataset.pinchActive==='true') return;
    if (event.target.closest?.('.svg-loading,.svg-unavailable')||event.target.closest?.(drawingSelectionSelector)) return;
    const view = readViewport();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: toPx(view.panX, 'x'), panY: toPx(view.panY, 'y') };
    canvas.dataset.panActive = 'true';
    canvas.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if(canvas.dataset.pinchActive==='true'){drag=null;delete canvas.dataset.panActive;return;}
    if (!drag || event.pointerId !== drag.id) return;
    const view = readViewport();
    setViewport({ scale: view.scale, panX: `${drag.panX + event.clientX - drag.x}px`, panY: `${drag.panY + event.clientY - drag.y}px` });
  });
  const end = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if(canvas.hasPointerCapture?.(event.pointerId))canvas.releasePointerCapture?.(event.pointerId);
    delete canvas.dataset.panActive;
    drag = null;
    persistActiveSvgView();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  bindTouchPinchZoom(canvas, { readViewport, setViewport, onPinchEnd: persistActiveSvgView, minScale: MIN_SCALE, maxScale: MAX_SCALE });
  canvas.addEventListener('wheel', (event) => {
    if (!sourceTarget()) return;
    event.preventDefault();
    zoomSvg(sourcePanel(), event.deltaY < 0 ? 0.12 : -0.12);
  }, { passive: false });
}

function zoomSvg(host, delta) {
  if (!sourceTarget()) return setStatus(host, 'Centre SVG not ready');
  const view = readViewport();
  const next = Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale + delta)) * 100) / 100;
  setViewport({ ...view, scale: next, source:'last-session-view' });
  persistActiveSvgView();
  setStatus(host, `Centre SVG zoom ${Math.round(next * 100)}% · drag to pan`);
}

function locateDimension(host,labelIndex) {
 const svg=sourceSvg(),canvas=document.querySelector('[data-pipespec-source-svg-host]'),viewport=canvas?.querySelector('.source-svg-viewport');
 const result=locateMountedDimension({svg,canvas,viewport,view:readViewport(),applyView:setViewport,panPixels:v=>({x:toPx(v.panX,'x'),y:toPx(v.panY,'y')}),labelIndex});
 if(!result)return setStatus(host,'No visible dimension text to locate');
 // A selection/locate action must not persist a new zoom or overwrite the saved view.
 setStatus(host,'Selected '+result.label.textContent.trim(),true);
}
function focusDimension(host,labelIndex) {
 const svg=sourceSvg(),canvas=document.querySelector('[data-pipespec-source-svg-host]'),viewport=canvas?.querySelector('.source-svg-viewport');
 const control=sourcePanel()?.querySelector('[data-native-dimension-size]');
 if(!svg||!viewport||!control)return setStatus(host,'Drawing or source text not available');
 const target=preferredDimensionTarget(sourcePanel(),control.value)??parseFloat(getComputedStyle(control).fontSize);
 const view=readViewport();
 const result=focusMountedDimension({svg,canvas,viewport,view,target,maxScale:MAX_SCALE,labelIndex,applyView:setViewport,panPixels:v=>({x:toPx(v.panX,'x'),y:toPx(v.panY,'y')})});
 if(!result)return setStatus(host,'No visible dimension text to focus');
 persistActiveSvgView();
 setStatus(host,'Dimension '+(result.index+1)+'/'+result.count+' · '+result.label.textContent.trim()+' · '+Math.round(result.height)+' px'+(result.height+0.5<target?' (zoom limit)':'')+' · Fit restores overview',true);
}

function readDrawing(host) {
 const panel=sourcePanel(),svg=sourceSvg(),canvas=document.querySelector('[data-pipespec-source-svg-host]'),viewport=canvas?.querySelector('.source-svg-viewport');
 const control=panel?.querySelector('[data-native-dimension-size]');
 if(!svg||!viewport||!control)return setStatus(host,'Drawing or source text not available');
 const target=preferredDimensionTarget(panel,control.value)??parseFloat(getComputedStyle(control).fontSize);
 const result=readMountedDrawing({svg,canvas,viewport,view:readViewport(),target,maxScale:MAX_SCALE,applyView:setViewport,panPixels:v=>({x:toPx(v.panX,'x'),y:toPx(v.panY,'y')})});
 if(!result)return setStatus(host,'No visible dimension text to read');
 persistActiveSvgView();
 setStatus(host,'Read drawing · '+result.count+' labels · minimum '+result.height.toFixed(1)+' px'+(result.height+.01<target?' (zoom limit)':'')+' · drag to pan · Fit restores overview',true);
}

function fitSvg(host) {
  const container = document.querySelector('[data-pipespec-source-svg-host]');
  if (!sourceTarget() || !container) return setStatus(host, 'Centre SVG not ready');
  const offset = computeAutoSourceSvgOffset(container) || { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y, source: 'manual-fit-fallback' };
  setViewport(offset);
  refreshNativeDimensionLayout(container);
  persistActiveSvgView();
  setStatus(host, `Centre SVG auto-fit · ${offsetStatusText(sourcePanel()?.dataset.currentSourceCode, offset)}`);
}

function resetSvg(host) {
  const code = sourcePanel()?.dataset.currentSourceCode;
  if (code) clearLastSvgView(drawingSessionKey(code,activeRow?.id));
  const container = document.querySelector('[data-pipespec-source-svg-host]');
  const offset = container ? (computeAutoSourceSvgOffset(container) || { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y }) : { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y };
  const saved = loadLocalSvgOffset(code);
  const preferred = saved || {...offset,source:'auto-fit-measured'};
  setViewport(preferred);
  refreshNativeDimensionLayout(container);
  setStatus(host, `Reset view · ${Math.round(preferred.scale * 100)}%${saved?' saved':' centered'}`);
}

async function fixSvgOffset({ host }) {
  const panel = sourcePanel();
  const sourceCode = panel?.dataset.currentSourceCode;
  if (!sourceCode || !sourceTarget()) return setStatus(host, 'DXF symbol not ready for offset fix');
  const view = readViewport();
  let saved;
  try { saved = saveSourceSvgOffset(sourceCode, view); }
  catch (error) { return setStatus(host, 'View remains active; local storage save failed: '+error.message); }
  clearLastSvgView(drawingSessionKey(sourceCode,activeRow?.id));
  syncDrawingActionAvailability();
  setStatus(host, `View saved locally · ${offsetStatusText(sourceCode, saved)}`);
}

function clearSavedSvg(host) {
  const code=sourcePanel()?.dataset.currentSourceCode;
  try { if (code) clearSourceSvgOffset(code); }
  catch (error) { return setStatus(host, 'Saved view could not be cleared: '+error.message); }
  resetSvg(host);
  syncDrawingActionAvailability();
}

async function exportOffsets(host) {
  const payload = JSON.stringify(exportSourceSvgOffsetsPayload(), null, 2);
  let exportStatus = 'offset JSON copied';
  try {
    await writeClipboardText(payload);
  } catch {
    downloadOffsetsJson(payload);
    exportStatus = 'offset JSON downloaded';
  }
  setStatus(host, exportStatus);
}

function setViewport({ scale, panX, panY, source='last-session-view' }) {
  const panel = sourcePanel();
  if (!panel) return;
  Object.assign(panel.dataset, { svgScale: String(scale), svgPanX: String(panX), svgPanY: String(panY), svgViewMode:String(source).startsWith('auto-fit')?'auto':'manual' });
  panel.style.setProperty('--source-svg-scale', String(scale));
  panel.style.setProperty('--source-svg-pan-x', String(panX));
  panel.style.setProperty('--source-svg-pan-y', String(panY));
  document.querySelectorAll('[data-dxf-symbol-svg], img.dxf-symbol-img, .dimension-callout-layer').forEach((n) => n.style.removeProperty('transform'));
}

function readViewport() {
  const p = sourcePanel();
  return { scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(p?.dataset.svgScale ?? FIT_SCALE) || FIT_SCALE)), panX: p?.dataset.svgPanX || DEFAULT_PAN_X, panY: p?.dataset.svgPanY || DEFAULT_PAN_Y, source:p?.dataset.svgViewMode==='auto'?'auto-fit-measured':'last-session-view' };
}

function toPx(value, axis) {
  const text = String(value ?? '0').trim();
  const number = parseFloat(text);
  if (!Number.isFinite(number)) return 0;
  if (text.endsWith('vw')) return window.innerWidth * number / 100;
  if (text.endsWith('vh')) return window.innerHeight * number / 100;
  if (text.endsWith('%')) {
    const canvas = document.querySelector('[data-pipespec-source-svg-host]');
    const size = axis === 'x' ? canvas?.clientWidth : canvas?.clientHeight;
    return (size ?? 0) * number / 100;
  }
  return number;
}

function openSvgPreview({ host }) {
  const svg = sourceSvg();
  if (!svg) return setStatus(host, 'Centre SVG not ready');
  const url = typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(new Blob([previewHtml(serializeSelectedSvg(svg))], { type: 'text/html;charset=utf-8' })) : '';
  const popup = url && typeof window?.open === 'function' ? window.open(url, '_blank') : null;
  if (popup) { setTimeout(() => URL.revokeObjectURL(url), 10000); return setStatus(host, 'Opened centre SVG preview'); }
  if (url) URL.revokeObjectURL(url);
  if (openSvgLightbox(svg)) return setStatus(host, 'Opened inline SVG preview');
  setStatus(host, 'SVG preview unavailable');
}

const sourcePanel = () => document.getElementById('source-svg-panel');
const sourceTarget = () => sourceSvg()?.closest('.source-svg-viewport') ?? null;
const sourceSvg = () => {
  const svg = document.querySelector('[data-pipespec-source-svg-host] .source-svg-viewport > svg[data-selected-row-id]');
  return svg && activeRow && svg.dataset.selectedRowId === String(activeRow.id ?? '') ? svg : null;
};

function persistActiveSvgView() {
  const code = sourcePanel()?.dataset.currentSourceCode;
  if (code) saveLastSvgView(drawingSessionKey(code,activeRow?.id), readViewport());
}
const previewHtml = (svg) => `<!doctype html><html><head><meta charset="utf-8"><title>PipeSpec SVG Preview</title><style>body{margin:0;background:#0b1120;color:#e5f0ff;font:14px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}.wrap{background:#f8fafc;border-radius:18px;padding:18px;width:min(94vw,1080px);height:min(90vh,860px);display:grid;place-items:center}svg{width:100%;height:100%;max-height:100%;transform:none!important}svg [stroke="rgb(0,255,0)"]{stroke:#15803d;vector-effect:non-scaling-stroke;stroke-width:1.4px}svg [stroke="rgb(0,255,255)"]{stroke:#0284c7;vector-effect:non-scaling-stroke;stroke-width:1px}svg [stroke="rgb(15,15,15)"]{vector-effect:non-scaling-stroke;stroke-width:1.8px}</style></head><body><div class="wrap">${svg}</div></body></html>`;
function pulseButton(button, label) {
  const s = button?.querySelector?.('span');
  if (!s) return;
  const p = s.textContent; s.textContent = label;
  setTimeout(() => { s.textContent = p; }, 1100);
}
let statusTimer;
let activeFeedback;
function setStatus(host, text, showReadout=false) {
 const s=host?.querySelector?.('[data-detail-status]')??document.querySelector('[data-detail-status]');
 const message=String(text??'');
 clearTimeout(statusTimer);
 if(activeFeedback)delete activeFeedback.dataset.actionFeedback;
 activeFeedback=null;
 if(s){s.textContent=message;if(!showReadout&&message){s.dataset.actionFeedback='true';activeFeedback=s;statusTimer=setTimeout(()=>{delete s.dataset.actionFeedback;},2400);}}
 const output=sourcePanel()?.querySelector('[data-drawing-readout]');
 if(output){output.hidden=!showReadout;output.textContent=showReadout?message:'';}
}
