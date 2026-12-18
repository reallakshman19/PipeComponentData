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
  const command = (key, label, enabled = true) => `<button type="button" class="seg-btn" data-iso-action="${key}" ${enabled?'':'disabled'}>${label}</button>`;
  const toggle = `<button type="button" class="seg-btn iso-edit-mode-btn ${editOn ? 'is-edit-on' : 'is-edit-off'}"
    data-iso-toggle-edit-mode aria-pressed="${editOn}" title="${editOn?'Switch to read-only view':'Enable editing'}">${editOn?'Exit edit':hasSketch?'Edit sketch':'Start drawing'}</button>`;
  return `<section class="strip iso-strip" data-iso-strip>
    <div class="iso-strip-row" role="toolbar" aria-label="3D Iso Draw toolbar">
      ${editOn ? `<div class="iso-mode-group" role="group" aria-label="Edit tool">
        ${[['PICK','Select'],['DRAW','Extend route'],['SUPPORT','Support']].map(([key,label])=>
          `<button type="button" class="seg-btn" data-iso-mode="${key}" aria-pressed="${iso.toolMode===key}">${label}</button>`).join('')}
      </div>` : toggle}
      <div class="iso-command-group">
        ${editOn ? toggle : ''}
        ${editOn ? `<details data-iso-menu="fittings" class="iso-command-menu">
          <summary class="seg-btn">${iso.toolMode==='FITTING' ? ISO_COMPONENT_TYPES.find(([key])=>key===iso.drawType)?.[1] ?? 'Fittings' : 'Fittings'}</summary>
          <div class="iso-command-list">${ISO_COMPONENT_TYPES.filter(([key])=>key!=='PIPE').map(([key,label])=>
            `<button type="button" class="seg-btn" data-iso-comp="${key}" aria-pressed="${iso.toolMode==='FITTING' && iso.drawType===key}">${label}</button>`).join('')}</div>
        </details>` : ''}
        <details data-iso-menu="sketch" class="iso-command-menu">
          <summary class="seg-btn">Sketch</summary>
          <div class="iso-command-list">
            ${editOn ? command('undo','Undo',Boolean(history?.past?.length))+command('redo','Redo',Boolean(history?.future?.length))
              +command('delete','Delete selection',Boolean(iso.doc.selectedNodeId || iso.doc.selectedSegmentId)) : ''}
            ${command('sample','Sample Loop')}${command('wt01','WT01 UXML')}${renderRackImportControl(sectionDesigner)}
            ${command('import-uxml','Import UXML')}${command('export-uxml','Export UXML',hasSketch)}
            ${editOn && hasSketch ? command('clear','Clear sketch') : ''}
          </div>
        </details>
      </div>
      <input type="file" accept=".uxml,.xml,text/xml,application/xml" data-iso-uxml-file hidden>
    </div>
  </section>`;
}

export function bindIso3dStrip(host, state, onMutateDoc, rerender, onLoadDoc = onMutateDoc) {
  host.querySelector('[data-iso-toggle-edit-mode]')?.addEventListener('click', () => {
    const menu = host.querySelector('.iso-command-menu[open]');
    if (menu) menu.open = false;
    state.iso3d = toggleIsoEditing(state.iso3d);
    rerender();
  });
  host.querySelectorAll('[data-iso-comp]').forEach((btn) => btn.addEventListener('click', () => {
    btn.closest('details').open = false;
    state.iso3d = chooseIsoDrawTool(state.iso3d,btn.dataset.isoComp);
    rerender();
  }));
  host.querySelectorAll('[data-iso-mode]').forEach(button => button.addEventListener('click', () => {
    const iso = state.iso3d, mode = button.dataset.isoMode;
    if (!iso.editMode || mode === iso.toolMode && (mode !== 'DRAW' || iso.drawToolArmed)) return;
    state.iso3d = mode === 'DRAW' ? chooseIsoDrawTool(iso,'PIPE') : { ...clearIsoCanvasAction(iso), toolMode:mode, errorBanner:null, infoBanner:null };
    rerender();
  }));
  host.querySelectorAll('[data-iso-action]').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.isoAction, iso = state.iso3d;
    const menu = btn.closest('details');
    if (menu) menu.open = false;
    if (act === 'undo' || act === 'redo' || act === 'delete' || act === 'clear') {
      const g = assertIsoEditMode(iso, act);
      if (!g.ok) { state.iso3d = { ...iso, errorBanner: g.error }; return rerender(); }
    }
    if (act === 'undo') return onMutateDoc(undoIsoDoc(iso.doc), 'Undone last edit');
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
    e.target.closest('details').open = false;
    const lineId = e.target.value;
    e.target.value = '';
    importRackLineIntoIso(lineId, state, onLoadDoc, rerender);
  });
  host.querySelector('[data-iso-uxml-file]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    try { await importIsoUxmlFile(file, state, onLoadDoc, rerender); } finally { e.target.value = ''; }
  });
}

export function bindIsoCommandMenus(workbench) {
  const controller = new AbortController();
  const shell = workbench.closest('.app-shell');
  const menus = ()=>shell.querySelectorAll('details.iso-command-menu[open]');
  shell.addEventListener('pointerdown',event=>{
    for (const menu of menus()) if (!menu.contains(event.target)) menu.open = false;
  },{signal:controller.signal});
  shell.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented) return;
    const [menu] = menus();
    if (!menu) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  },{signal:controller.signal});
  return ()=>controller.abort();
}
