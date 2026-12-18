/** Async loader for built-in repository UXML mock topologies (WT01_C2.uxml) & UXML file imports. */

import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { buildIsoDocFromRackProject } from '../../../src/iso3d/isoRackImporter.js';
import { fromIsoUxmlXml } from '../../../src/iso3d/isoUxmlCodec.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';

const imports = new WeakMap();
const newImport = state => { const token=(imports.get(state)??0)+1; imports.set(state,token); return { token, nodes:state.iso3d.doc.nodes, segments:state.iso3d.doc.segments }; };
const currentImport = (state, request) => imports.get(state)===request.token && state.iso3d.doc.nodes===request.nodes && state.iso3d.doc.segments===request.segments;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function applyLoadedUxmlDoc(state, doc) {
  const iso = state.iso3d;
  const camera = fitCameraToPoints(
    doc.nodes.map((n) => [n.x, n.y, n.z]),
    iso.camera,
    getIsoCanvasViewport(document.getElementById('iso3d-canvas-host')),
  );
  state.iso3d = {
    ...iso,
    doc,
    camera,
    stepperMode:'seg',
    activeDrawer: iso.activeDrawer || 'solver',
    lastDrawerTab: iso.activeDrawer || 'solver',
    errorBanner: null,
    job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null },
    livePreview: null,
  };
}

export async function loadWt01MockUxml(state, onLoadDoc, rerender) {
  const request=newImport(state);
  try {
    state.iso3d = { ...state.iso3d, errorBanner: null, infoBanner: 'Loading WT01_C2.uxml sample...' };
    rerender();
    const url = new URL('../../data/samples/WT01_C2.uxml', import.meta.url).href;
    const res = await fetch(url);
    if (!res.ok) throw Error(`Failed to fetch WT01_C2.uxml (${res.status}).`);
    const doc = fromIsoUxmlXml(await res.text());
    if (!currentImport(state,request)) return;
    applyLoadedUxmlDoc(state, doc);
    onLoadDoc(doc, `Loaded WT01_C2.uxml sample (${doc.nodes.length} nodes, ${doc.segments.length} seg)`);
  } catch (err) {
    if (!currentImport(state,request)) return;
    state.iso3d = { ...state.iso3d, errorBanner: err.message, infoBanner: null };
    rerender();
  }
}

export function renderRackImportControl(sectionDesigner) {
  const lines = sectionDesigner?.lines ?? [];
  if (!lines.length) return '';
  const opts = lines.map((l) => `<option value="${esc(l.id)}">${esc(l.id)} (${esc(l.sizeNps ?? '?')}&quot; ${esc(l.service ?? 'Line')})</option>`).join('');
  const all = lines.length > 1 ? `<option value="__ALL__">All Rack Lines (${lines.length})</option>` : '';
  return `<select class="seg-btn iso-rack-select" data-iso-rack-import aria-label="Import Pipe Rack line from Section Designer" title="Import Pipe Rack geometry & process into 3D Iso Draw"><option value="">⛓ Pipe Rack…</option>${opts}${all}</select>`;
}

export function importRackLineIntoIso(lineId, state, onLoadDoc, rerender) {
  if (!lineId) return;
  newImport(state);
  try {
    const pipeRows = state.iso3d.catalog?.pipeRows?.length ? state.iso3d.catalog.pipeRows : (state.pipeCatalogRows ?? []);
    const doc = buildIsoDocFromRackProject(state.sectionDesigner ?? {}, lineId, { pipeRows, autoElbows: state.iso3d.autoFittings !== false });
    applyLoadedUxmlDoc(state, doc);
    const label = lineId === '__ALL__' ? `All ${state.sectionDesigner?.lines?.length ?? 0} Pipe Rack lines` : `Pipe Rack ${lineId}`;
    onLoadDoc(doc, `Imported ${label} (${doc.nodes.length} nodes, ${doc.segments.length} seg)`);
  } catch (err) {
    state.iso3d = { ...state.iso3d, errorBanner: err.message, infoBanner: null };
    rerender();
  }
}

export async function importIsoUxmlFile(file, state, onLoadDoc, rerender) {
  if (!file) return;
  const request=newImport(state);
  try {
    const imported = fromIsoUxmlXml(await file.text());
    if (!currentImport(state,request)) return;
    applyLoadedUxmlDoc(state, imported);
    onLoadDoc(imported, `Imported UXML (${imported.nodes.length} nodes, ${imported.segments.length} seg)`);
  } catch (err) {
    if (!currentImport(state,request)) return;
    state.iso3d = { ...state.iso3d, errorBanner: err.message, infoBanner: null };
    rerender();
  }
}
