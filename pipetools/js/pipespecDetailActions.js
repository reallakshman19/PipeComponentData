import {bindDrawingMenu} from './drawingMenu.js';
import {sourceDrawingLabels} from './svg/readableDrawingLabels.js';
import {downloadOffsetsJson,downloadSelectedSvg} from './svg/sourceSvgExport.js';
import { openSvgLightbox } from './svg/svgPreviewLightbox.js';
import { refreshNativeDimensionLayout, preferredDimensionTarget } from './svg/nativeDimensionLayout.js';
import { focusMountedDimension } from './svg/dimensionFocus.js';
import { refreshDimensionCallouts } from './svg/dimensionCallouts.js';
import { cycleDimensionCalloutMode, dimensionCalloutModeLabel, getDimensionCalloutMode } from './svg/dimensionCalloutModeStore.js';
import { computeAutoSourceSvgOffset } from './svg/sourceSvgAutoFit.js';
import { clearLastSvgView, clearSourceSvgOffset, exportSourceSvgOffsetsPayload, loadLastSvgView, offsetStatusText, saveLastSvgView, saveSourceSvgOffset } from './svg/sourceSvgOffsetStore.js';
import { bindTouchPinchZoom } from './svg/touchZoomHelper.js';
import { writeClipboardText } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const FIT_SCALE = 0.96;
const MIN_SCALE = 0.25;
const MAX_SCALE = 5.0;
const DEFAULT_PAN_X = '0px';
const DEFAULT_PAN_Y = '0px';

export function bindPipeSpecDetailActions(row) {
  const inspector = document.getElementById('inspector-body');
  const source = document.getElementById('source-svg-panel');
  bindDrawingMenu(source);
  if (!row || (!inspector && !source)) return;
  if(source)source.onclick=event=>{const btn=event.target.closest('[data-focus-fact]');if(!btn)return;const path=btn.dataset.focusFact;const labels=sourceDrawingLabels(sourceSvg());const index=labels.findIndex(n=>n.getAttribute('data-pipetools-fact-path')===path||n.closest('[data-reference-fact-path]')?.getAttribute('data-reference-fact-path')===path||n.closest('[data-source-sheet-fact]')?.getAttribute('data-source-sheet-fact')===path||n.getAttribute('data-section-fact')===path);if(index<0)return setStatus(source,'No visible drawing label for this source field');focusDimension(source,index);source.querySelector('[data-pipespec-source-svg-host]')?.scrollIntoView({block:'nearest'});};
  const payload = JSON.stringify(row, null, 2);
  initSourceViewport();
  bindSourcePan();
  syncCalloutModeButtons();
  const reader=source?.querySelector('[data-mobile-dimension-reader]');
  if(reader)reader.onclick=event=>{const btn=event.target.closest('[data-dimension-reader-index]');if(btn){focusDimension(source,Number(btn.dataset.dimensionReaderIndex));source.querySelector('[data-pipespec-source-svg-host]')?.scrollIntoView({block:'start',behavior:'auto'});}};
  [inspector, source].filter(Boolean).forEach((host) => {
    host.querySelectorAll('[data-detail-action]').forEach((button) => {
      button.onclick = () => runDetailAction(button.dataset.detailAction, { button, host: button.closest('.panel') ?? host, payload });
    });
  });
}

async function runDetailAction(action, context) {
  if (action?.startsWith('tab-')) return selectTab(context, action.replace('tab-', ''));
  if (action === 'svg-zoom-in') return zoomSvg(context.host, 0.12);
  if (action === 'svg-zoom-out') return zoomSvg(context.host, -0.12);
  if (action === 'svg-fit') return fitSvg(context.host);
  if (action === 'svg-focus-dimension') return focusDimension(context.host);
  if (action === 'svg-pan-home') return resetSvg(context.host);
  if (action === 'svg-fix-offset') return fixSvgOffset(context);
  if (action === 'svg-callout-mode') return toggleCalloutMode(context);
  if (action === 'copy-json') return copyJson(context);
  if (action === 'open-svg-preview') return openSvgPreview(context);
  if (action === 'download-svg') {const svg=sourceSvg();return setStatus(context.host,svg&&downloadSelectedSvg(svg)?'Selected drawing exported':'Drawing not available');}
  if (action === 'open-drawing-specs') {const dock=document.querySelector('[data-spec-dock]')??document.querySelector('.source-data-overlay');if(dock){const details=dock.matches('details')?dock:dock.querySelector('details');if(details)details.open=true;dock.scrollIntoView({block:'nearest'});}else document.querySelector('#inspector-panel')?.scrollIntoView({block:'start'});return;}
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
  ensureSourceCoordinateReadout();
  setViewport(loadLastSvgView(panel.dataset.currentSourceCode) || { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y, source:'auto-fit-measured' });
}

function bindSourcePan() {
  const canvas = document.querySelector('[data-pipespec-source-svg-host]');
  if (!canvas || canvas.dataset.panBound === 'true') return;
  canvas.dataset.panBound = 'true';
  ensureSourceCoordinateReadout(canvas);
  let drag = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (!sourceTarget() || event.button !== 0 || drag || canvas.dataset.pinchActive==='true') return;
    if (event.target.closest?.('.source-data-overlay,.source-svg-meta,.source-coordinate-readout,.svg-loading,.svg-unavailable')) return;
    const view = readViewport();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: toPx(view.panX, 'x'), panY: toPx(view.panY, 'y') };
    canvas.dataset.panActive = 'true';
    canvas.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if(canvas.dataset.pinchActive==='true'){drag=null;delete canvas.dataset.panActive;return;}
    if (!drag || event.pointerId !== drag.id) { updateSourceCoordinateReadout(event); return; }
    const view = readViewport();
    setViewport({ scale: view.scale, panX: `${drag.panX + event.clientX - drag.x}px`, panY: `${drag.panY + event.clientY - drag.y}px` });
    updateSourceCoordinateReadout(event);
  });
  const end = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if(canvas.hasPointerCapture?.(event.pointerId))canvas.releasePointerCapture?.(event.pointerId);
    delete canvas.dataset.panActive;
    drag = null;
    persistActiveSvgView();
    updateSourceCoordinateReadout(event);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  bindTouchPinchZoom(canvas, { readViewport, setViewport, onPinchEnd: persistActiveSvgView, minScale: MIN_SCALE, maxScale: MAX_SCALE });
  canvas.addEventListener('wheel', (event) => {
    if (!sourceTarget()) return;
    event.preventDefault();
    zoomSvg(sourcePanel(), event.deltaY < 0 ? 0.12 : -0.12);
  }, { passive: false });
  updateSourceCoordinateReadout();
}

function zoomSvg(host, delta) {
  if (!sourceTarget()) return setStatus(host, 'Centre SVG not ready');
  const view = readViewport();
  const next = Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale + delta)) * 100) / 100;
  setViewport({ ...view, scale: next, source:'last-session-view' });
  persistActiveSvgView();
  setStatus(host, `Centre SVG zoom ${Math.round(next * 100)}% · drag to pan`);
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
 setStatus(host,'Dimension '+(result.index+1)+'/'+result.count+' · '+result.label.textContent.trim()+' · '+Math.round(result.height)+' px'+(result.height+0.5<target?' (zoom limit)':'')+' · Fit restores overview');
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
  if (code) { clearSourceSvgOffset(code); clearLastSvgView(code); }
  const container = document.querySelector('[data-pipespec-source-svg-host]');
  const offset = container ? (computeAutoSourceSvgOffset(container) || { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y }) : { scale: FIT_SCALE, panX: DEFAULT_PAN_X, panY: DEFAULT_PAN_Y };
  setViewport({...offset,source:'auto-fit-measured'});
  refreshNativeDimensionLayout(container);
  setStatus(host, `Reset view · ${Math.round(offset.scale * 100)}% centered`);
}

async function fixSvgOffset({ host }) {
  const panel = sourcePanel();
  const sourceCode = panel?.dataset.currentSourceCode;
  if (!sourceCode || !sourceTarget()) return setStatus(host, 'DXF symbol not ready for offset fix');
  const view = readViewport();
  const saved = saveSourceSvgOffset(sourceCode, view);
  saveLastSvgView(sourceCode, view);
  const payload = JSON.stringify(exportSourceSvgOffsetsPayload(), null, 2);
  let exportStatus = 'offset JSON copied';
  try {
    await writeClipboardText(payload);
  } catch {
    downloadOffsetsJson(payload);
    exportStatus = 'offset JSON downloaded';
  }
  setStatus(host, `Fixed offset saved locally · ${offsetStatusText(sourceCode, saved)} · ${exportStatus}`);
  updateSourceCoordinateReadout();
}

function toggleCalloutMode({ host, button }) {
  const mode = cycleDimensionCalloutMode();
  const count = refreshDimensionCallouts(sourcePanel() || document);
  syncCalloutModeButtons(mode);
  pulseButton(button, dimensionCalloutModeLabel(mode));
  setStatus(host, `${dimensionCalloutModeLabel(mode)} · ${count} visible DB callouts`);
}

function syncCalloutModeButtons(mode = getDimensionCalloutMode()) {
  document.querySelectorAll('[data-detail-action="svg-callout-mode"] span').forEach((span) => {
    span.textContent = dimensionCalloutModeLabel(mode);
  });
  const panel = sourcePanel();
  if (panel) panel.dataset.dimensionCalloutMode = mode;
}


function setViewport({ scale, panX, panY, source='last-session-view' }) {
  const panel = sourcePanel();
  if (!panel) return;
  Object.assign(panel.dataset, { svgScale: String(scale), svgPanX: String(panX), svgPanY: String(panY), svgViewMode:String(source).startsWith('auto-fit')?'auto':'manual' });
  panel.style.setProperty('--source-svg-scale', String(scale));
  panel.style.setProperty('--source-svg-pan-x', String(panX));
  panel.style.setProperty('--source-svg-pan-y', String(panY));
  document.querySelectorAll('[data-dxf-symbol-svg], img.dxf-symbol-img, .dimension-callout-layer').forEach((n) => n.style.removeProperty('transform'));
  updateSourceCoordinateReadout();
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

function ensureSourceCoordinateReadout(canvas = document.querySelector('[data-pipespec-source-svg-host]')) {
  const host = document.querySelector('#source-svg-panel [data-source-svg-footer]') || canvas;
  if (!host) return null;
  let readout = host.querySelector('[data-source-svg-coordinates]');
  if (!readout) {
    readout = document.createElement('div');
    readout.className = 'source-coordinate-readout';
    readout.dataset.sourceSvgCoordinates = 'true';
    readout.textContent = 'zoom 96% · pan 0,0';
    host.appendChild(readout);
  }
  return readout;
}

function updateSourceCoordinateReadout(event) {
  const canvas = document.querySelector('[data-pipespec-source-svg-host]');
  const readout = ensureSourceCoordinateReadout(canvas);
  if (!canvas || !readout) return;
  const rect = canvas.getBoundingClientRect();
  const view = readViewport();
  const panX = Math.round(toPx(view.panX, 'x'));
  const panY = Math.round(toPx(view.panY, 'y'));
  const svgInfo = sourceSvgInfo();
  const cursor = event ? ` · cursor ${Math.round(event.clientX - rect.left)},${Math.round(event.clientY - rect.top)}` : '';
  readout.textContent = `zoom ${Math.round(view.scale * 100)}% · pan ${panX},${panY} · canvas ${Math.round(rect.width)}×${Math.round(rect.height)}${svgInfo ? ` · ${svgInfo}` : ''}${cursor}`;
}

function sourceSvgInfo() {
  const svg = sourceSvg();
  if (!svg) return '';
  const viewBox = svg.getAttribute('viewBox') || '';
  const box = svgBBox(svg);
  return [viewBox ? `vb ${compactNumbers(viewBox)}` : '', box ? `bbox ${box}` : ''].filter(Boolean).join(' · ');
}

function svgBBox(svg) {
  try {
    const b = svg.getBBox?.();
    return b && Number.isFinite(b.width) && Number.isFinite(b.height) ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)}×${Math.round(b.height)}` : '';
  } catch { return ''; }
}
function compactNumbers(text) { return String(text).trim().split(/\s+/).slice(0, 4).map((n) => String(Math.round(Number(n) || 0))).join(','); }

function openSvgPreview({ host }) {
  const svg = sourceSvg();
  if (!svg) return setStatus(host, 'Centre SVG not ready');
  const url = typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(new Blob([previewHtml(svg.outerHTML)], { type: 'text/html;charset=utf-8' })) : '';
  const popup = url && typeof window?.open === 'function' ? window.open(url, '_blank') : null;
  if (popup) { setTimeout(() => URL.revokeObjectURL(url), 10000); return setStatus(host, 'Opened centre SVG preview'); }
  if (url) URL.revokeObjectURL(url);
  if (openSvgLightbox(svg)) return setStatus(host, 'Opened inline SVG preview');
  setStatus(host, 'SVG preview unavailable');
}

const sourcePanel = () => document.getElementById('source-svg-panel');
const sourceTarget = () => document.querySelector('[data-pipespec-source-svg-host] .source-svg-viewport, [data-pipespec-source-svg-host] [data-dxf-symbol-svg], [data-pipespec-source-svg-host] img.dxf-symbol-img');
const sourceSvg = () => document.querySelector('[data-pipespec-source-svg-host] [data-dxf-symbol-svg], [data-pipespec-source-svg-host] svg');

function persistActiveSvgView() {
  const code = sourcePanel()?.dataset.currentSourceCode;
  if (code) saveLastSvgView(code, readViewport());
}
const previewHtml = (svg) => `<!doctype html><html><head><meta charset="utf-8"><title>PipeSpec SVG Preview</title><style>body{margin:0;background:#0b1120;color:#e5f0ff;font:14px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}.wrap{background:#f8fafc;border-radius:18px;padding:18px;width:min(94vw,1080px);height:min(90vh,860px);display:grid;place-items:center}svg{width:100%;height:100%;max-height:100%;transform:none!important}svg [stroke="rgb(0,255,0)"]{stroke:#15803d;vector-effect:non-scaling-stroke;stroke-width:1.4px}svg [stroke="rgb(0,255,255)"]{stroke:#0284c7;vector-effect:non-scaling-stroke;stroke-width:1px}svg [stroke="rgb(15,15,15)"]{vector-effect:non-scaling-stroke;stroke-width:1.8px}</style></head><body><div class="wrap">${svg}</div></body></html>`;
function pulseButton(button, label) {
  const s = button?.querySelector?.('span');
  if (!s) return;
  const p = s.textContent; s.textContent = label;
  setTimeout(() => { s.textContent = p; syncCalloutModeButtons(); }, 1100);
}
function setStatus(host, text) { const s = host?.querySelector?.('[data-detail-status]') ?? document.querySelector('[data-detail-status]'); if (s) s.textContent = esc(text); }
