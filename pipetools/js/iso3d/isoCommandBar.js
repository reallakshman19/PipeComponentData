import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { undoIsoDoc, redoIsoDoc, createEmptyIsoDoc } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { buildIsoExchange } from './isoExchangeDownload.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { importIsoUxmlFile, importRackLineIntoIso, loadWt01MockUxml, renderRackImportControl } from './isoMockLoader.js';
import { downloadText } from './isoSolverPanel.js';
import { chooseIsoDrawTool } from './isoBottomActions.js';
import { buildSampleZLoopDoc } from './state.js';
import { ISO_COMPONENT_TYPES } from './isoPresentation.js';
import { clearIsoCanvasAction, deleteIsoAction } from './isoCanvasGestureActions.js';

export function toggleIsoEditing(iso) {
  const next = { ...clearIsoCanvasAction(iso), editMode:!iso.editMode, toolMode:'PICK', errorBanner:null, infoBanner:null };
  return next.editMode && !next.doc.segments.length ? chooseIsoDrawTool(next,'PIPE') : next;
}

export function renderIso3dStripHtml(iso, sectionDesigner = null) {
  const editOn = iso.editMode === true, hasSketch = iso.doc.segments.length > 0;
  const history = iso.doc.history;
  const command = (key, label, enabled = true, short = label) => `<button type="button" class="seg-btn" data-iso-action="${key}" aria-label="${label}" title="${label}" ${enabled?'':'disabled'}>${short}</button>`;
  const toolLabel = (label,short) => `<span class="iso-tool-label-wide">${label}</span><span class="iso-tool-label-short">${short}</span>`;
  const editLabel = editOn?'Exit edit':hasSketch?'Edit sketch':'Start drawing';
  const toggle = `<button type="button" class="seg-btn iso-edit-mode-btn ${editOn ? 'is-edit-on' : 'is-edit-off'}"
    data-iso-toggle-edit-mode aria-label="${editLabel}" aria-pressed="${editOn}" title="${editOn?'Switch to read-only view':'Enable editing'}">${toolLabel(editLabel,editOn?'Done':hasSketch?'Edit':'Start')}</button>`;
  const group = (kind,label,content) => `<div class="iso-tool-group" data-iso-tool-group="${kind}" role="group" aria-label="${label}">
      <span class="iso-tool-group-label" aria-hidden="true">${label}</span>${content}</div>`;
  const modes = [['PICK','Select'],['DRAW','Extend route'],['SUPPORT','Support']].map(([key,label])=>
    `<button type="button" class="seg-btn" data-iso-mode="${key}" aria-label="${label}" aria-pressed="${editOn && iso.toolMode===key}" ${editOn?'':'disabled'}>${key==='DRAW'?toolLabel(label,'Extend'):label}</button>`).join('');
  const fittings = ISO_COMPONENT_TYPES.filter(([key])=>key!=='PIPE').map(([key,label])=>
    `<button type="button" class="seg-btn" data-iso-comp="${key}" aria-pressed="${editOn && iso.toolMode==='FITTING' && iso.drawType===key}" ${editOn?'':'disabled'}>${label}</button>`).join('');
  const edits = command('undo','Undo',editOn && Boolean(history?.past?.length))
    + command('redo','Redo',editOn && Boolean(history?.future?.length))
    + command('delete','Delete selection',editOn && Boolean(iso.doc.selectedNodeId || iso.doc.selectedSegmentId),'Delete')
    + command('clear','Clear sketch',editOn && hasSketch,'Clear');
  const files = command('sample','Sample Loop',true,'Sample')
    + command('wt01','WT01 UXML',true,'WT01') + renderRackImportControl(sectionDesigner)
    + command('import-uxml','Import UXML',true,'Import') + command('export-uxml','Export UXML',hasSketch,'Export');
  return `<section class="strip iso-strip" data-iso-strip>
    <div class="iso-strip-row" role="toolbar" aria-label="3D Iso Draw toolbar">
      ${group('mode','Mode',toggle+modes)}
      ${group('fittings','Fittings',fittings)}
      ${group('edit','Edit',edits)}
      ${group('sketch','Sketch',files)}
      <input type="file" accept=".uxml,.xml,text/xml,application/xml" data-iso-uxml-file hidden>
    </div>
  </section>`;
}

export function bindIsoUndo(button, state, onMutate) {
  if (!button) return;
  const undo = () => {
    const iso = state.iso3d;
    if (iso.editMode && iso.doc.history?.past?.length) onMutate(undoIsoDoc(iso.doc), 'Undone last edit');
  };
  button.addEventListener('click', undo);
  // Chromium can suppress the compatibility click immediately after a canvas drag.
  let start = null, startDoc = null;
  button.addEventListener('touchstart', event => {
    start = !button.disabled && event.touches.length === 1 ? event.touches[0] : null;
    startDoc = state.iso3d.doc;
  }, {passive:true});
  button.addEventListener('touchcancel', () => { start = null; });
  button.addEventListener('touchend', event => {
    const first = start;
    start = null;
    const end = event.changedTouches[0];
    if (!first || !end || first.identifier !== end.identifier || startDoc !== state.iso3d.doc) return;
    if (Math.hypot(end.clientX - first.clientX, end.clientY - first.clientY) > 7) return;
    if (!button.contains(button.ownerDocument.elementFromPoint(end.clientX, end.clientY))) return;
    event.preventDefault();
    undo();
  }, {passive:false});
}

export function bindIso3dStrip(host, state, onMutateDoc, rerender, onLoadDoc = onMutateDoc) {
  bindIsoUndo(host.querySelector('[data-iso-action="undo"]'), state, onMutateDoc);
  host.querySelector('[data-iso-toggle-edit-mode]')?.addEventListener('click', () => {
    state.iso3d = toggleIsoEditing(state.iso3d);
    rerender();
  });
  host.querySelectorAll('[data-iso-comp]').forEach((btn) => btn.addEventListener('click', () => {
    state.iso3d = chooseIsoDrawTool(state.iso3d,btn.dataset.isoComp);
    rerender();
  }));
  host.querySelectorAll('[data-iso-mode]').forEach(button => button.addEventListener('click', () => {
    const iso = state.iso3d, mode = button.dataset.isoMode;
    if (!iso.editMode || mode === iso.toolMode && (mode !== 'DRAW' || iso.drawToolArmed)) return;
    state.iso3d = mode === 'DRAW' ? chooseIsoDrawTool(iso,'PIPE') : { ...clearIsoCanvasAction(iso), toolMode:mode, errorBanner:null, infoBanner:null };
    rerender();
  }));
  host.querySelectorAll('[data-iso-action]:not([data-iso-action="undo"])').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.isoAction, iso = state.iso3d;
    if (act === 'redo' || act === 'delete' || act === 'clear') {
      const g = assertIsoEditMode(iso, act);
      if (!g.ok) { state.iso3d = { ...iso, errorBanner: g.error }; return rerender(); }
    }
    if (act === 'redo') return onMutateDoc(redoIsoDoc(iso.doc), 'Redone edit');
    if (act === 'delete') { state.iso3d = deleteIsoAction(iso); return rerender(); }
    if (act === 'sample') {
      const sample = buildSampleZLoopDoc();
      const camera = fitCameraToPoints(sample.doc.nodes.map((n) => [n.x, n.y, n.z]), sample.camera, getIsoCanvasViewport(document.getElementById('iso3d-canvas-host')));
      state.iso3d = { ...iso, doc: sample.doc, camera, job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null } };
      return onLoadDoc(sample.doc, 'Loaded Sample 3D Z-Loop (8" Sch 40, 350°F, 1.5 MPa)');
    }
    if (act === 'wt01') return void loadWt01MockUxml(state, onLoadDoc, rerender);
    if (act === 'clear') {
      const empty = createEmptyIsoDoc();
      state.iso3d = { ...iso, doc: empty, solverMode: 'AUTO', inputMode: 'AXIS', stepperMode: 'seg', job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null }, livePreview: null };
      return onMutateDoc(empty, 'Cleared 3D isometric sketch');
    }
    if (act === 'export-uxml') {
      const exchange=buildIsoExchange(iso.doc);
      downloadText('pipetools-3d-iso.uxml.xml', exchange.xml, 'application/xml');
      state.iso3d = { ...iso, errorBanner:exchange.warning, infoBanner: `Exported UXML WT01 format (${iso.doc.nodes.length} nodes, ${iso.doc.segments.length} seg)` };
      return rerender();
    }
    if (act === 'import-uxml') return host.querySelector('[data-iso-uxml-file]')?.click();
  }));
  host.querySelector('[data-iso-rack-import]')?.addEventListener('change', (e) => {
    const lineId = e.target.value;
    e.target.value = '';
    importRackLineIntoIso(lineId, state, onLoadDoc, rerender);
  });
  host.querySelector('[data-iso-uxml-file]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    try { await importIsoUxmlFile(file, state, onLoadDoc, rerender); } finally { e.target.value = ''; }
  });
}
