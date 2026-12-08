import { renderDimensionCallouts, clearDimensionCallouts } from './dimensionCallouts.js';
import { renderDimensionCalloutDiagnostics, clearDimensionCalloutDiagnostics } from './dimensionCalloutDiagnostics.js';
import { fetchDxfSvgNode, getDxfSymbolKey, loadDxfSymbolManifest, resolveDxfSymbolForComponent } from './dxfManifestLookup.js';
import { computeAutoSourceSvgOffset } from './sourceSvgAutoFit.js';
import { loadLastSvgView, loadSourceSvgOffset, offsetStatusText } from './sourceSvgOffsetStore.js';
import { loadSvgSlotBinding } from './svgSlotBindingStore.js';
import { suppressSvgSlotArtifacts } from './svgSlotArtifactCleanup.js';
import { computeVisibleSvgBBox } from './svgGeometryInventory.js';
import { populateSvgSlots, slotDiagnosticsSummary } from './svgSlotPopulator.js';
import { alignPipe1IdGeometry } from './pipe1IdGeometry.js';
import { buildPipe1NativeDrawing } from '../pipe1NativeFactory.js';
import { renderSvgPreview } from './inspector.js';
import { hasSvgRenderer, resolveSvgKey } from './registry.js';

const PIPE1_SOURCE_CODE = 'Pipe1';
const PIPE1_LEGACY_VIEW_BOX = Object.freeze({ x: 5000, y: 12750, width: 5250, height: 4100 });

export { getDxfSymbolKey, loadDxfSymbolManifest, resolveDxfSymbolForComponent };

export async function mountDxfSymbolSvg(row, container) {
  if (!container) return { status: 'SVG_NOT_AVAILABLE', reason: 'No SVG host supplied', symbol: null };
  let result;
  try {
    result = await resolveDxfSymbolForComponent(row);
    if (result.status !== 'OK') {
      clearDimensionCallouts(container);
      clearDimensionCalloutDiagnostics(container);
      const schematic = mountSchematicFallback(row, container);
      if (schematic) return schematic;
      renderSvgUnavailable(container, result.reason);
      return result;
    }
    const slotPromise = loadSvgSlotBinding(result.sourceCode);
    const nativeNode = nativeSvgNodeForSource(result.sourceCode);
    const svgNode = nativeNode || await fetchDxfSvgNode(result.svgUrl);
    const slotBinding = await slotPromise;
    if (result.sourceCode === PIPE1_SOURCE_CODE) recoverPipe1LegacyViewBox(svgNode);
    const slotPopulation = populateSvgSlots(svgNode, result.sourceCode, slotBinding, row);
    suppressSvgSlotArtifacts(svgNode, slotBinding, slotPopulation);
    removePlaceholderText(svgNode);
    suppressCadColorDashPlaceholders(svgNode);
    if (result.sourceCode !== PIPE1_SOURCE_CODE && !nativeNode) {
      svgNode.removeAttribute?.('width');
      svgNode.removeAttribute?.('height');
      tightenViewBox(svgNode);
    }
    const viewport = sourceViewport(svgNode);
    const mode = renderModeForSource(result.sourceCode);
    mountMetaAndViewport(container, viewport, metaNode(result, mode));
    viewport.__pipeToolsNativeSvgSlots = slotPopulation;
    viewport.__pipeToolsSuppressedOverlayLabels = slotPopulation.suppressedOverlayLabels;
    attachSlotDiagnostics(viewport, slotPopulation);
    const callouts = renderDimensionCallouts(row, result.symbol, viewport, { suppressLabels: slotPopulation.suppressedOverlayLabels });
    renderDimensionCalloutDiagnostics(row, result.symbol, container, callouts, { slotPopulation });
    scheduleStoredOffset(container, result);
    return { ...result, renderMode: resultRenderModeForSource(result.sourceCode), slotPopulation };
  } catch (error) {
    if (result?.status === 'OK') return mountImageFallback(container, result, error.message, row);
    clearDimensionCallouts(container);
    clearDimensionCalloutDiagnostics(container);
    const failed = { status: 'SVG_NOT_AVAILABLE', reason: error.message || 'DXF symbol lookup failed', symbol: null };
    renderSvgUnavailable(container, failed.reason);
    return failed;
  }
}

async function mountImageFallback(container, result, reason, row) {
  const img = new Image();
  img.src = result.svgUrl;
  img.alt = `${result.symbol.title} DXF symbol`;
  img.loading = 'eager';
  img.dataset.dxfSymbolImg = 'true';
  img.className = 'dxf-symbol-img';
  const viewport = sourceViewport(img);
  viewport.__pipeToolsNativeSvgSlots = { populatedLabels: [], suppressedOverlayLabels: [], populatedCount: 0, slots: [] };
  attachSlotDiagnostics(viewport, viewport.__pipeToolsNativeSvgSlots);
  mountMetaAndViewport(container, viewport, metaNode(result, 'file reference'));
  img.onerror = () => {
    clearDimensionCallouts(container);
    clearDimensionCalloutDiagnostics(container);
    renderSvgUnavailable(container, reason);
  };
  const callouts = renderDimensionCallouts(row, result.symbol, viewport, { suppressLabels: [] });
  renderDimensionCalloutDiagnostics(row, result.symbol, container, callouts, { slotPopulation: viewport.__pipeToolsNativeSvgSlots });
  scheduleStoredOffset(container, result);
  return { ...result, renderMode: 'img', reason: `${result.reason}; inline parse unavailable, mounted SVG file reference` };
}

function removePlaceholderText(svg) {
  svg.querySelectorAll?.('text, tspan').forEach((text) => {
    if (shouldPreserveTextNode(text)) return;
    const cleaned = text.dataset?.pipetoolsPlaceholderCleaned === 'true';
    const value = String(text.textContent || '').trim();
    if (cleaned && (!value || /^[-–—]+$/.test(value))) text.remove();
  });
}

function shouldPreserveTextNode(text) {
  return text.dataset?.pipetoolsSourceBacked === 'true'
    || text.dataset?.pipetoolsPipe1ValueSlot === 'true'
    || text.dataset?.pipetoolsVlfl1ValueSlot === 'true'
    || Boolean(text.dataset?.pipetoolsSlotKey)
    || Boolean(text.getAttribute?.('data-pipetools-slot-key'));
}

function sourceViewport(target) {
  const viewport = document.createElement('div');
  viewport.className = 'source-svg-viewport';
  viewport.dataset.sourceSvgViewport = 'true';
  viewport.append(target);
  return viewport;
}

function mountMetaAndViewport(container, viewport, meta) {
  const footer = container.closest?.('#source-svg-panel')?.querySelector?.('[data-source-svg-footer]');
  if (footer) {
    container.replaceChildren(viewport);
    footer.querySelector('.source-svg-meta')?.remove();
    footer.prepend(meta);
    return;
  }
  container.replaceChildren(viewport, meta);
}

function metaNode(result, mode = 'inline') {
  const meta = document.createElement('div');
  meta.className = 'source-svg-meta';
  meta.textContent = `DXF ${result.sourceCode} · ${result.symbol.family} · ${result.symbol.subtype || '—'} · ${mode}`;
  return meta;
}

function renderSvgUnavailable(container, reason) {
  const node = document.createElement('div');
  node.className = 'svg-unavailable';
  const title = document.createElement('strong');
  title.textContent = 'SVG_NOT_AVAILABLE';
  node.append(title, document.createElement('br'), document.createTextNode(String(reason || '')));
  container.replaceChildren(node);
}

function applyPanelOffset(container, offset, sourceCode) {
  const panel = container.closest?.('#source-svg-panel');
  if (!panel || !offset || !container.isConnected) return;
  panel.dataset.currentSourceCode = sourceCode || '';
  panel.dataset.svgScale = String(offset.scale);
  panel.dataset.svgPanX = String(offset.panX);
  panel.dataset.svgPanY = String(offset.panY);
  panel.style.setProperty('--source-svg-scale', String(offset.scale));
  panel.style.setProperty('--source-svg-pan-x', String(offset.panX));
  panel.style.setProperty('--source-svg-pan-y', String(offset.panY));
  container.querySelectorAll('[data-dxf-symbol-svg], img.dxf-symbol-img, .dimension-callout-layer').forEach((t) => t.style.removeProperty('transform'));
  panel.querySelector('[data-detail-status]')?.replaceChildren(document.createTextNode(offsetStatusText(sourceCode, offset)));
  const readout = panel.querySelector('[data-source-svg-coordinates]');
  const canvasRect = panel.querySelector('.source-svg-canvas')?.getBoundingClientRect?.();
  if (readout && canvasRect) {
    readout.textContent = `zoom ${Math.round(Number(offset.scale || 1) * 100)}% · pan ${parseInt(offset.panX, 10) || 0},${parseInt(offset.panY, 10) || 0} · canvas ${Math.round(canvasRect.width)}×${Math.round(canvasRect.height)}`;
  }
}

let drawingResizeObserver;
function scheduleStoredOffset(container, result) {
  drawingResizeObserver?.disconnect();
  if (typeof ResizeObserver === 'function') {
    let previous = null;
    drawingResizeObserver = new ResizeObserver(([entry]) => {
      const {width,height} = entry.contentRect;
      if (!container.isConnected || width < 2 || height < 2) return;
      const size = width + ':' + height;
      if (previous && previous !== size) applyPanelOffset(container, computeAutoSourceSvgOffset(container), result.sourceCode);
      previous = size;
    });
    drawingResizeObserver.observe(container);
  }
  const panel = container.closest?.('#source-svg-panel');
  if (panel) panel.dataset.currentSourceCode = result.sourceCode || '';
  let ran = false;
  const apply = async () => {
    if (ran || !container.isConnected) return;
    ran = true;
    const lastView = loadLastSvgView(result.sourceCode);
    if (lastView) {
      applyPanelOffset(container, lastView, result.sourceCode);
      return;
    }
    if (result.sourceCode === PIPE1_SOURCE_CODE) {
      applyPanelOffset(container, computeAutoSourceSvgOffset(container), result.sourceCode);
      return;
    }
    const stored = await loadSourceSvgOffset(result.sourceCode);
    const measured = stored?.source === 'built-in-default' ? computeAutoSourceSvgOffset(container) : null;
    const offset = measured || stored;
    if (offset) applyPanelOffset(container, offset, result.sourceCode);
  };
  setTimeout(apply, 60);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(apply));
}

function tightenViewBox(svg) {
  const box = sourceContentBox(svg);
  if (!box) return;
  const pad = Math.max(450, Math.max(box.width, box.height) * 0.055);
  const r = (v) => Math.round(Number(v) * 1000) / 1000;
  svg.setAttribute('viewBox', `${r(box.x - pad)} ${r(box.y - pad)} ${r(box.width + pad * 2)} ${r(box.height + pad * 2)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.dataset.pipetoolsTightViewBox = 'source-geometry';
}

function recoverPipe1LegacyViewBox(svg) {
  if (!svg?.setAttribute) return;
  const b = PIPE1_LEGACY_VIEW_BOX;
  svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.width} ${b.height}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.dataset.pipetoolsTightViewBox = svg.dataset.pipetoolsPipe1RecoveredSvg === 'true' ? 'pipe1-native-recovered' : 'pipe1-legacy-recovered';
}

function sourceContentBox(svg) {
  const inv = normalizeBox(computeVisibleSvgBBox(svg));
  if (inv && inv.width > 1 && inv.height > 1) return inv;
  if (typeof svg?.getBBox !== 'function') return null;
  try {
    const measured = normalizeBox(svg.getBBox());
    return measured && measured.width > 1 && measured.height > 1 ? measured : null;
  } catch {
    return null;
  }
}

function normalizeBox(box) {
  if (!box) return null;
  const [x, y, width, height] = [Number(box.x), Number(box.y), Number(box.width), Number(box.height)];
  return [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0 ? { x, y, width, height } : null;
}

function attachSlotDiagnostics(viewport, slotPopulation) {
  const summary = slotDiagnosticsSummary(slotPopulation);
  viewport.__pipeToolsSvgSlotDiagnostics = summary;
  viewport.dataset.svgSlotDiagnostics = JSON.stringify(summary);
}

function nativeSvgNodeForSource(sourceCode) {
  if (sourceCode === PIPE1_SOURCE_CODE) return alignPipe1IdGeometry(buildPipe1NativeDrawing(document));
  return null;
}

function mountSchematicFallback(row, container) {
  const key = resolveSvgKey({ ...row, svgKey: undefined });
  if (!hasSvgRenderer(key) || typeof document === 'undefined') return null;
  const wrap = document.createElement('div');
  wrap.innerHTML = renderSvgPreview({ ...row, svgKey: key });
  const svg = wrap.querySelector?.('svg');
  if (!svg) return null;
  svg.classList?.add('pipespec-schematic-svg');
  const meta = document.createElement('div');
  meta.className = 'source-svg-meta';
  meta.textContent = `Schematic SVG · ${row.componentType || 'COMPONENT'} · ${row.subtype || key}`;
  mountMetaAndViewport(container, sourceViewport(svg), meta);
  renderDimensionCalloutDiagnostics(row, { sourceCode: key, family: row.componentType }, container, [], { slotPopulation: { slots: [] } });
  scheduleStoredOffset(container, { sourceCode: key, symbol: { id: key } });
  return { status: 'OK', reason: 'Schematic preview', sourceCode: key, renderMode: 'schematic-fallback', symbol: { id: key, sourceCode: key, family: row.componentType || 'SUPPORT', standard: row.standard || row.subtype || 'Schematic' } };
}

function suppressCadColorDashPlaceholders(svg) {
  svg?.querySelectorAll?.('line').forEach((line) => {
    const stroke = String(line.getAttribute('stroke') || '').replace(/\s+/g, '').toLowerCase();
    const isYellow = stroke === 'rgb(255,255,0)' || stroke === '#ffff00' || stroke === 'yellow';
    const isMagenta = stroke === 'rgb(255,0,255)' || stroke === '#ff00ff' || stroke === 'magenta';
    if (!isYellow && !isMagenta) return;
    const dx = Math.abs(Number(line.getAttribute('x2') || 0) - Number(line.getAttribute('x1') || 0));
    const dy = Math.abs(Number(line.getAttribute('y2') || 0) - Number(line.getAttribute('y1') || 0));
    if ((isYellow && dy <= 15 && dx <= 900) || (isMagenta && Math.hypot(dx, dy) <= 250)) {
      line.setAttribute('display', 'none');
      line.dataset.pipetoolsCadPlaceholder = isYellow ? 'yellow' : 'magenta';
    }
  });
}

function renderModeForSource(sourceCode) {
  if (sourceCode === PIPE1_SOURCE_CODE) return 'native recovered';
  return 'inline';
}

function resultRenderModeForSource(sourceCode) {
  if (sourceCode === PIPE1_SOURCE_CODE) return 'native-recovered';
  return 'inline';
}
