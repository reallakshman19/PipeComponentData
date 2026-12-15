import {loadFlangePlan,renderFlangePlan} from './flangePlanView.js';
import { renderDimensionCallouts, clearDimensionCallouts } from './dimensionCallouts.js';
import { renderDimensionCalloutDiagnostics, clearDimensionCalloutDiagnostics } from './dimensionCalloutDiagnostics.js';
import { fetchDxfSvgNode, parseSvgNode, getDxfSymbolKey, loadDxfSymbolManifest, resolveDxfSymbolForComponent } from './dxfManifestLookup.js';
import { computeAutoSourceSvgOffset } from './sourceSvgAutoFit.js';
import { loadLastSvgView, drawingSessionKey, loadLocalSvgOffset, loadSourceSvgOffset, offsetStatusText } from './sourceSvgOffsetStore.js';
import { loadSvgSlotBinding } from './svgSlotBindingStore.js';
import { suppressSvgSlotArtifacts } from './svgSlotArtifactCleanup.js';
import { tightenViewBox } from './sourceSvgViewBox.js';
import { populateSvgSlots, slotDiagnosticsSummary } from './svgSlotPopulator.js';
import { removeNativeWeightAnnotations } from './nativeWeightPresentation.js';
import { renderSectionDrawing } from './sectionDrawing.js';
import { includeNativeLabelBounds } from './nativeLabelBounds.js';
import { refreshNativeDimensionLayout } from './nativeDimensionLayout.js';
import { addSourceBoundDimensions } from './sourceBoundDimensions.js';
import { addButterflyWaferDimensions } from './butterflyWaferDimensions.js';
import { addBwBallLengthDimensions } from './bwBallLengthDimensions.js';
import { addPaddleReferenceDimensions } from './paddleReferenceDimensions.js';
import { addSwageReferenceDimensions } from './swageReferenceDimensions.js';
import { addNippleReferencePanel } from './nippleReferencePanel.js';
import { addRemainingReferencePanel } from './remainingReferencePanels.js';
import { renderPsvSourceSheet, renderSupportSourceSheet } from './psvSourceSheet.js';
import { attachSelectedDrawingIdentity } from './selectedDrawingIdentity.js';
import {publishMountedDrawing,clearMountedDrawing} from './mountedDrawingProvenance.js';
import {beginDrawingRequest,previousDrawing,restoreDrawing,showDrawingRequest} from './drawingRequestState.js';

const SECTION_SOURCE_CODES = new Set(['Pipe1', 'Gflt1']);

export { getDxfSymbolKey, loadDxfSymbolManifest, resolveDxfSymbolForComponent };

export async function mountDxfSymbolSvg(row, container, profileCode) {
  if (!container) return { status: 'SVG_NOT_AVAILABLE', reason: 'No SVG host supplied', symbol: null };
  const current = beginDrawingRequest(container);
  const previous = previousDrawing(container,row,profileCode);
  if(profileCode)showDrawingRequest(container,'Loading '+profileCode+(previous?' · showing '+previous.profile:'')+'…');
  const superseded = () => ({status:'SUPERSEDED',renderMode:'superseded',symbol:null});
  let result;
  try {
    result = await resolveDxfSymbolForComponent(row, profileCode);
    if (!current()) return superseded();
    if (result.status !== 'OK') {
      if(previous)throw Error(result.reason || 'Selected profile unavailable');
      clearDimensionCallouts(container);
      clearDimensionCalloutDiagnostics(container);
      const factSheet = renderPsvSourceSheet(row);
      if (factSheet) return mountSourceFactSheet(row, container, factSheet, {sourceCode:'PSV_SOURCE_FACTS',family:'VALVE',subtype:'PRESSURE_SAFETY',referenceOnly:true,referenceReason:'Original PSV outline and dimension endpoints unavailable; source facts only.'});
      const supportSheet=renderSupportSourceSheet(row);
      if(supportSheet)return mountSourceFactSheet(row,container,supportSheet,{sourceCode:'SUPPORT_PROJECT_FACTS',family:'SUPPORT',subtype:row.supportKind,referenceOnly:true,referenceReason:'Original support drawing unavailable; existing project data only.'});
      renderSvgUnavailable(container, result.reason);
      renderDimensionCalloutDiagnostics(row, {sourceCode:'No matching symbol',family:row.componentType}, container, []);
      return result;
    }
    const plan=await loadFlangePlan(row);
    if(!current())return superseded();
    if(profileCode==='FLANGE_PLAN'&&!plan)throw Error('Source-dimensioned bolt layout unavailable');
    if(profileCode&&profileCode!=='FLANGE_PLAN'&&result.sourceCode!==profileCode)throw Error('Selected source profile unavailable: '+profileCode);
    const planSelected=profileCode==='FLANGE_PLAN'&&plan;
    // Keep plan preference only for the selected row; changing row cannot reuse its witness.
    const activeCode=planSelected?'FLANGE_PLAN':result.sourceCode;
    const isSection = SECTION_SOURCE_CODES.has(result.sourceCode);
    let svgNode, slotPopulation;
    if(planSelected){const drawing=renderFlangePlan(plan);svgNode=parseSvgNode(drawing.markup);if(!svgNode)throw Error('Invalid flange plan SVG');slotPopulation=drawing.slotPopulation;}
    else if (isSection) {
      const section = renderSectionDrawing(row, result.sourceCode);
      svgNode = parseSvgNode(section.markup);
      if (!svgNode) throw Error('Source-dimensioned section could not be constructed');
      slotPopulation = section.slotPopulation;
    } else {
      const slotPromise = result.symbol.referenceOnly ? Promise.resolve(null) : loadSvgSlotBinding(result.sourceCode);
      svgNode = await fetchDxfSvgNode(result.svgUrl);
      const slotBinding = await slotPromise;
      slotPopulation = populateSvgSlots(svgNode, result.sourceCode, slotBinding, row);
      suppressSvgSlotArtifacts(svgNode, slotBinding, slotPopulation);
      removeNativeWeightAnnotations(svgNode,row,slotPopulation);
      removePlaceholderText(svgNode);
      suppressCadColorDashPlaceholders(svgNode);
      addSourceBoundDimensions(svgNode, result.sourceCode, slotPopulation);
      addButterflyWaferDimensions(svgNode,row,result.sourceCode,slotPopulation);
      addBwBallLengthDimensions(svgNode,row,result.sourceCode,slotPopulation);
      addPaddleReferenceDimensions(svgNode,row,result.sourceCode,slotPopulation);
      addSwageReferenceDimensions(svgNode,row,result.sourceCode,slotPopulation);
      addNippleReferencePanel(svgNode,row,result.sourceCode);
      addRemainingReferencePanel(svgNode,row,result.sourceCode);
      if (!svgNode.hasAttribute('data-original-dxf')) tightenViewBox(svgNode);
    }
    if (!current()) return superseded();
    const viewport = sourceViewport(svgNode);
    viewport.__pipeToolsNativeOnly = true; // All unbound DB facts belong in the separate specification dock, not on invented arrows.
    const mode = planSelected ? 'source-dimensioned bolt layout · illustrative clocking' : isSection ? 'source-dimensioned section' : result.symbol.referenceOnly ? 'reference drawing · NTS' : 'source dimensions · NTS';
    const meta = metaNode(result, mode);
    if (result.symbol.sourceAlternatives?.length || plan) attachProfilePicker(meta, result, row, container,plan,planSelected);
    container.replaceChildren(viewport);
    includeNativeLabelBounds(svgNode);
    if(!attachSelectedDrawingIdentity(svgNode,row,mode))throw Error('Drawing identity could not be attached');
    const sheet=svgNode.viewBox?.baseVal;
    if(sheet?.width>0&&sheet?.height>0)container.style.setProperty('--native-drawing-aspect',sheet.width+' / '+sheet.height);
    else container.style.removeProperty('--native-drawing-aspect');
    viewport.__pipeToolsNativeSvgSlots = slotPopulation;
    viewport.__pipeToolsSuppressedOverlayLabels = slotPopulation.suppressedOverlayLabels;
    attachSlotDiagnostics(viewport, slotPopulation);
    const callouts = renderDimensionCallouts(row, result.symbol, viewport, { suppressLabels: slotPopulation.suppressedOverlayLabels });
    refreshNativeDimensionLayout(container);
    renderDimensionCalloutDiagnostics(row, result.symbol, container, callouts, { slotPopulation });
    viewport.__pipeToolsDrawingReceipt={row,symbol:result.symbol,callouts,slotPopulation};
    publishMountedDrawing(container,meta,activeCode);
    scheduleStoredOffset(container,{...result,sourceCode:activeCode});
    return { ...result, activeDrawingProfile:activeCode, renderMode: planSelected?'source-dimensioned-flange-plan':isSection ? 'source-dimensioned-section' : 'inline', slotPopulation };
  } catch (error) {
    if (!current()) return superseded();
    const reason=error.message || 'DXF symbol lookup failed';
    const retry=()=>{
      if(!current())return;
      showDrawingRequest(container,'Retrying '+(profileCode||'source drawing')+'…');
      void mountDxfSymbolSvg(row,container,profileCode);
    };
    if(previous){
      restoreDrawing(container,previous);
      const receipt=previous.viewport.__pipeToolsDrawingReceipt;
      let diagnosticWarning='';
      try{if(receipt)renderDimensionCalloutDiagnostics(receipt.row,receipt.symbol,container,receipt.callouts,{slotPopulation:receipt.slotPopulation});}
      catch(diagnosticError){diagnosticWarning=' · Callout refresh: '+diagnosticError.message;}
      showDrawingRequest(container,'Could not load '+profileCode+' · showing '+previous.profile+' · '+reason+diagnosticWarning,retry);
      return {status:'PROFILE_RETAINED',reason,activeDrawingProfile:previous.profile,symbol:receipt?.symbol??null};
    }
    // Never substitute an inaccurate schematic on render failure.
    clearDimensionCallouts(container);
    clearDimensionCalloutDiagnostics(container);
    const failed = { status: 'SVG_NOT_AVAILABLE', reason: error.message || 'DXF symbol lookup failed', symbol: null };
    renderSvgUnavailable(container, failed.reason);
    let diagnosticWarning='';
    try{renderDimensionCalloutDiagnostics(row,result?.symbol||{sourceCode:'No matching symbol',family:row.componentType},container,[]);}
    catch(diagnosticError){diagnosticWarning=' · Callout refresh: '+diagnosticError.message;}
    showDrawingRequest(container,'Could not load source drawing · '+reason+diagnosticWarning,retry);
    return failed;
  }
}

function attachProfilePicker(meta,result,row,container,plan,planSelected){
 const label=document.createElement('label');label.className='source-profile-picker';label.textContent='Drawing view ';
 const select=document.createElement('select');select.setAttribute('aria-label','Drawing view');
 for(const profile of result.symbol.sourceAlternatives??[{code:result.symbol.sourceCode,path:'Original CAD drawing'}]){
  const option=document.createElement('option');option.value=profile.code;option.textContent=profile.path.split('/').at(-1);select.append(option);
 }
 if(plan){const option=document.createElement('option');option.value='FLANGE_PLAN';option.textContent='Source-dimensioned bolt layout';select.append(option);}
 select.value=planSelected?'FLANGE_PLAN':result.sourceCode;label.append(select);meta.append(label);
 select.addEventListener('change',()=>{if(container.isConnected&&select.isConnected)void mountDxfSymbolSvg(row,container,select.value);});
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

function metaNode(result, mode = 'inline') {
  const meta = document.createElement('div');
  meta.className = 'source-svg-meta';
  meta.textContent = `${result.status==='SOURCE_FACT_SHEET'?'Data sheet':'DXF'} ${result.sourceCode} · ${result.symbol.family} · ${result.symbol.subtype || '—'} · ${mode}`;
  if(result.symbol.referenceReason){meta.title=result.symbol.referenceReason;meta.append(' · source alternatives / see DB specs');}
  if (result.svgUrl) {
    const link = document.createElement('a');
    link.href = result.svgUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = 'Original DXF SVG'; link.className = 'original-source-svg-link';
    meta.append(' · ', link);
  }
  return meta;
}

function renderSvgUnavailable(container, reason) {
  clearMountedDrawing(container);
  const node = document.createElement('div');
  node.className = 'svg-unavailable';
  const title = document.createElement('strong');
  title.textContent = 'SVG_NOT_AVAILABLE';
  node.append(title, document.createElement('br'), document.createTextNode(String(reason || '')));
  container.replaceChildren(node);
  const kicker=container.closest('#source-svg-panel')?.querySelector('#source-svg-kicker');
  if(kicker)kicker.textContent='SVG_NOT_AVAILABLE · '+String(reason||'');
}

function applyPanelOffset(container, offset, sourceCode) {
  const panel = container.closest?.('#source-svg-panel');
  if (!panel || !offset || !container.isConnected) return;
  panel.dataset.currentSourceCode = sourceCode || '';
  panel.dataset.svgViewMode = String(offset.source||'').startsWith('auto-fit')?'auto':'manual';
  panel.dataset.svgScale = String(offset.scale);
  panel.dataset.svgPanX = String(offset.panX);
  panel.dataset.svgPanY = String(offset.panY);
  panel.style.setProperty('--source-svg-scale', String(offset.scale));
  panel.style.setProperty('--source-svg-pan-x', String(offset.panX));
  panel.style.setProperty('--source-svg-pan-y', String(offset.panY));
  container.querySelectorAll('[data-dxf-symbol-svg], img.dxf-symbol-img, .dimension-callout-layer').forEach((t) => t.style.removeProperty('transform'));
  panel.querySelector('[data-detail-status]')?.replaceChildren(document.createTextNode(offsetStatusText(sourceCode, offset)));

}

let drawingResizeObserver;
function scheduleStoredOffset(container, result) {
  drawingResizeObserver?.disconnect();
  const mountedViewport=container.querySelector('.source-svg-viewport');
  const isCurrent=()=>container.isConnected&&container.contains(mountedViewport);
  if (typeof ResizeObserver === 'function') {
    let previous = null;
    drawingResizeObserver = new ResizeObserver(([entry]) => {
      const {width,height} = entry.contentRect;
      if (!isCurrent() || width < 2 || height < 2) return;
      const size = width + ':' + height;
      if (previous !== size) {
        const activePanel=container.closest('#source-svg-panel');
        if(activePanel?.dataset.svgViewMode!=='manual')applyPanelOffset(container, computeAutoSourceSvgOffset(container), result.sourceCode);
        refreshNativeDimensionLayout(container);
      }
      previous = size;
    });
    drawingResizeObserver.observe(container);
  }
  const panel = container.closest?.('#source-svg-panel');
  if (panel) {panel.dataset.currentSourceCode = result.sourceCode || '';panel.dataset.svgViewMode='auto';}
  container.dispatchEvent(new Event('drawing-view-mounted',{bubbles:true}));
  let ran = false;
  const apply = async () => {
    if (ran || !isCurrent()) return;
    ran = true;
    if(panel?.dataset.svgViewMode==='manual')return;
    const explicitView = loadLocalSvgOffset(result.sourceCode);
    if (explicitView) {
      applyPanelOffset(container, explicitView, result.sourceCode);
      refreshNativeDimensionLayout(container);
      return;
    }
    const lastView = loadLastSvgView(drawingSessionKey(result.sourceCode,mountedViewport?.querySelector('svg')?.dataset.selectedRowId));
    if (lastView) {
      applyPanelOffset(container, String(lastView.source||'').startsWith('auto-fit')?computeAutoSourceSvgOffset(container):lastView, result.sourceCode);
      refreshNativeDimensionLayout(container);
      return;
    }
    const stored = await loadSourceSvgOffset(result.sourceCode);
    if(!isCurrent()||panel?.dataset.svgViewMode==='manual')return;
    const measured = stored?.source === 'built-in-default' ? computeAutoSourceSvgOffset(container) : null;
    const offset = measured || stored;
    if (offset) applyPanelOffset(container, offset, result.sourceCode);
    refreshNativeDimensionLayout(container);
  };
  setTimeout(apply, 60);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(apply));
}

function attachSlotDiagnostics(viewport, slotPopulation) {
  const summary = slotDiagnosticsSummary(slotPopulation);
  viewport.__pipeToolsSvgSlotDiagnostics = summary;
  viewport.dataset.svgSlotDiagnostics = JSON.stringify(summary);
}

function mountSourceFactSheet(row,container,markup,symbol){
 const svg=parseSvgNode(markup);
 if(!svg)throw Error('Source sheet could not be constructed');
 const result={status:'SOURCE_FACT_SHEET',sourceCode:symbol.sourceCode,symbol,reason:symbol.referenceReason};
 container.replaceChildren(sourceViewport(svg));
 attachSelectedDrawingIdentity(svg,row,'Source facts only · no geometry');
 container.style.setProperty('--native-drawing-aspect',svg.viewBox.baseVal.width+' / '+svg.viewBox.baseVal.height);
 refreshNativeDimensionLayout(container);
 renderDimensionCalloutDiagnostics(row,symbol,container,[]);
 publishMountedDrawing(container,metaNode(result,'source facts only · no original geometry'),symbol.sourceCode);
 scheduleStoredOffset(container,result);
 return result;
}

function suppressCadColorDashPlaceholders(svg) {
  svg?.querySelectorAll?.('line').forEach((line) => {
    const stroke = String(line.getAttribute('stroke') || '').replace(/\s+/g, '').toLowerCase();
    const isBlue = stroke === 'rgb(0,0,255)' || stroke === '#0000ff' || stroke === 'blue';
    const isYellow = stroke === 'rgb(255,255,0)' || stroke === '#ffff00' || stroke === 'yellow';
    const isMagenta = stroke === 'rgb(255,0,255)' || stroke === '#ff00ff' || stroke === 'magenta';
    if (!isYellow && !isMagenta && !isBlue) return;
    const dx = Math.abs(Number(line.getAttribute('x2') || 0) - Number(line.getAttribute('x1') || 0));
    const dy = Math.abs(Number(line.getAttribute('y2') || 0) - Number(line.getAttribute('y1') || 0));
    if ((isBlue && dy <= 15 && dx <= 900) || (isYellow && dy <= 15 && dx <= 900) || (isMagenta && Math.hypot(dx, dy) <= 250)) {
      line.setAttribute('display', 'none');
      line.dataset.pipetoolsCadPlaceholder = isBlue ? 'blue' : isYellow ? 'yellow' : 'magenta';
    }
  });
}

