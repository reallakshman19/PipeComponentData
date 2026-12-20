import { beginDraft, beginFillDown, beginTablePropertyEdit, bindTableSubmit, currentSelection, draftIsCurrent, syncEditor } from './isoModelTableDraft.js';
import { computeNtsNodePositions } from '../../../src/iso3d/isoNtsLayout.js';
import { isRigidIsoSegment } from '../../../src/iso3d/isoGeometryActions.js';
import { hasDesktopHud } from './isoDesktopHud.js';
import { applyIsoCanvasAction, selectIsoCanvasTarget } from './isoCanvasGestureActions.js';
import { getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { openIsoDrawer } from './isoPresentation.js';
import { isoModelTableRows } from './isoModelTableRows.js';
import { filteredTableRows, tableViewHtml } from './isoModelTableView.js';
import { refreshIsoSavedFields } from './isoSavedFields.js';

const byPane = new WeakMap();
const pane = host => host.querySelector('[data-iso-model-table]');
const keepCanvas = (host,find) => host.querySelector(find)?.focus({preventScroll:true});

function stateFor(panel) {
  if (!byPane.has(panel)) byPane.set(panel,{
    open:false,full:false,width:52,view:'pieces',group:'geometry',query:'',line:'',type:'',
    marked:new Set(),sort:{key:'id',descending:false}, scroll:{top:0,left:0},
  });
  return byPane.get(panel);
}

export const isIsoModelTableOpen = host => stateFor(pane(host)).open;
const isHardware = seg=>['VALVE','FLANGE','REDUCER'].includes(seg.type) && !seg.meta?.terminalKind;

function rowHit(row, view) {
  if (row?.seg) return { kind:'segment',seg:row.seg,t:.5 };
  if (row?.node) return { kind:view==='restraints'?'support':'node',node:row.node };
  return null;
}

function tableAction(host,state,ui,row,action) {
  const hit=rowHit(row,ui.view);
  if (!hit) return;
  const { iso3d:iso }=state;
  if (action==='show') {
    const source=iso.overlay.nts ? computeNtsNodePositions(iso.doc) : iso.doc.nodes;
    const ids=hit.seg ? [hit.seg.startNodeId,hit.seg.endNodeId] : [hit.node.id];
    const points=source.filter(node=>ids.includes(node.id));
    if (!points.length) return;
    const target=['x','y','z'].map(axis=>points.reduce((sum,n)=>sum+n[axis],0)/points.length);
    ui.full=false;
    if (!hasDesktopHud()) ui.open=false;
    state.iso3d={...selectIsoCanvasTarget(iso,hit),camera:{...iso.camera,target,panX:0,panY:0}};
    return;
  }
  let command=action;
  if (action==='geometry') command=hit.seg ?
    isHardware(hit.seg)?'hardware':isRigidIsoSegment(hit.seg)||hit.seg.meta?.arc?'geometry':'length':
    hit.kind==='support'?'editSupport':'node';
  if (command==='spec' || !hasDesktopHud()) ui.open=false;
  ui.full=false;
  const viewport=getIsoCanvasViewport(host.querySelector('#iso3d-canvas-host'));
  const next=applyIsoCanvasAction(iso,hit,command,viewport);
  if (command==='editSupport' && row.status==='Stiffness unset') next.gestureDraft=null;
  state.iso3d=command==='editSupport' && row.status==='Stiffness unset' ? openIsoDrawer(next,'support') : next;
  if (state.iso3d.activeDrawer==='spec' && command==='geometry') ui.open=false;
}

function reveal(panel,id,field) {
  const scroller=panel.querySelector('[data-iso-table-grid]');
  const row=[...scroller.querySelectorAll('[data-iso-table-row]')].find(r=>r.dataset.isoTableRow===id || r.hasAttribute('aria-current'));
  if (!row) return;
  const grid=scroller.getBoundingClientRect(), selected=row.getBoundingClientRect();
  const header=scroller.querySelector('thead')?.offsetHeight ?? 0;
  if (selected.top<grid.top+header) scroller.scrollTop+=selected.top-grid.top-header;
  else if (selected.bottom>grid.bottom) scroller.scrollTop+=selected.bottom-grid.bottom;
  const cell=field && [...row.cells].find(item=>item.dataset.field===field);
  if (cell) {
    const rect=cell.getBoundingClientRect(), stickyEdge=row.cells[0].getBoundingClientRect().right;
    if (rect.left<stickyEdge || rect.right>grid.left+scroller.clientWidth) scroller.scrollLeft+=rect.left-stickyEdge;
  }
}

export function renderIsoModelTable(host,state,commit,refresh) {
  const panel=pane(host), ui=stateFor(panel), iso=state.iso3d, doc=iso.doc;
  const selection=currentSelection(iso);
  const movedSelection=selection!==ui.selection;
  const stored=iso.tableEditDraft;
  if (!ui.nodes && draftIsCurrent(iso,stored)) {
    Object.assign(ui,{open:true,view:stored.view,group:stored.group});
    beginDraft(iso,ui,stored.ids,stored.kind,stored.field);
    if (ui.draft) ui.draft.values=stored.values;
  }
  if (!draftIsCurrent(iso,ui.draft)) ui.draft=null;
  const trackDraft=()=>{
    const draft=ui.draft;
    state.iso3d.tableEditDraft=draft && {...draft, view:ui.view, group:ui.group};
  };
  const rerender=()=>{trackDraft();refresh();};
  if (ui.nodes && ui.nodes!==doc.nodes) ui.marked.clear();
  ui.nodes=doc.nodes;
  ui.selection=selection;
  const workbench=panel.parentElement;
  const tableButton=host.querySelector('[data-iso-table-toggle]');
  const editInTable=request=>{
    const current=state.iso3d;
    if (!beginTablePropertyEdit(current,ui,request)) return;
    if (current.processPick) state.iso3d={...current,processPick:null,infoBanner:null};
    rerender();
  };
  host.querySelectorAll('[data-iso-edit-in-table]').forEach(button=>button.onclick=()=>editInTable(button.dataset.isoEditInTable));
  tableButton.onclick=()=>{
    ui.open=!ui.open;
    if (!ui.open) ui.draft=null;
    else { ui.selection=undefined; ui.reveal=true; if (state.iso3d.processPick) state.iso3d={...state.iso3d,processPick:null,infoBanner:null}; }
    rerender();
  };
  const mode=ui.open?(hasDesktopHud() && !ui.full?'split':'full'):'closed';
  workbench.dataset.isoTable=mode;
  workbench.style.setProperty('--iso-table-width',ui.width+'%');
  panel.hidden=!ui.open;
  if (!ui.open) return;

  const projected=isoModelTableRows(iso);
  if (movedSelection && doc.selectedSegmentId) ui.view='pieces';
  if (movedSelection && doc.selectedNodeId && !(ui.view==='restraints' && projected.restraints.some(r=>r.node?.id===selection))) ui.view='nodes';
  const rows=projected[ui.view];
  const lookup=id=>rows.find(row=>row.id===id);
  const selected=()=>rows.find(row=>row.id===selection || row.node?.id===selection);
  const grid=panel.querySelector('[data-iso-table-grid]');
  const scroll=grid?{top:grid.scrollTop,left:grid.scrollLeft}:ui.scroll;
  const focus=document.activeElement;
  const queryWasFocused=panel.contains(focus) && focus.matches('[data-iso-table-query]');
  const cursor=queryWasFocused?focus.selectionStart:null;
  const html=tableViewHtml(ui,iso,projected,selection);
  if (panel._isoMarkup!==html) {
    panel.innerHTML=html;
    panel._isoMarkup=html;
    const updated=panel.querySelector('[data-iso-table-grid]');
    updated.scrollTop=scroll.top;
    updated.scrollLeft=scroll.left;
    if (movedSelection || ui.reveal) reveal(panel,selection,ui.draft?.fill?ui.draft.field:null);
    if (queryWasFocused) {
      const query=panel.querySelector('[data-iso-table-query]');
      query.focus({preventScroll:true}); query.setSelectionRange(cursor,cursor);
    }
  }
  refreshIsoSavedFields(panel);
  if (ui.focus) keepCanvas(panel,ui.focus);
  ui.focus=null;
  ui.reveal=false;
  syncEditor(panel,iso,ui);
  panel.onclick=event=>{
    const button=event.target.closest('button'), row=lookup(event.target.closest('[data-iso-table-row]')?.dataset.isoTableRow);
    const d=button?.dataset ?? {};
    if (Object.hasOwn(d,'isoTableClose')) { ui.open=false; ui.draft=null; rerender(); return keepCanvas(host,'[data-iso-table-toggle]'); }
    if (Object.hasOwn(d,'isoTableExpand')) ui.full=!ui.full;
    if (d.isoTableView || d.isoTableGroup) {
      ui.view=d.isoTableView ?? ui.view; ui.group=d.isoTableGroup ?? ui.group;
      ui.sort={key:'id',descending:false}; ui.draft=null; ui.reveal=true;
    }
    if (d.isoTableSort) {
      ui.sort={key:d.isoTableSort,descending:ui.sort.key===d.isoTableSort && !ui.sort.descending};
      if (ui.draft?.fill) ui.draft=null;
    }
    if (Object.hasOwn(d,'isoTableCancel')) { ui.draft=null; ui.focus='[data-iso-table-row].is-selected [data-iso-table-select]'; }
    if (Object.hasOwn(d,'isoTableBulk')) beginDraft(state.iso3d,ui,[...ui.marked],'process',ui.group==='wall'?'corrosionMm':'tOperate');
    if (Object.hasOwn(d,'isoTableClearMarked')) { ui.marked.clear(); ui.draft=null; }
    if (d.isoTableAction==='properties') return editInTable(ui.group);
    if (d.isoTableAction) tableAction(host,state,ui,selected(),d.isoTableAction);
    const hit=rowHit(row,ui.view);
    if (hit && (d.isoTableSelect || d.isoTableCell || d.isoTableFill || !button && !event.target.closest('input'))) {
      state.iso3d=selectIsoCanvasTarget(state.iso3d,hit);
      ui.draft=null;
      if (d.isoTableFill) {
        beginFillDown(state.iso3d,ui,filteredTableRows(ui,rows),row.id,d.kind,d.isoTableFill);
        ui.reveal=Boolean(ui.draft);
      } else if (['section','process','designation','nodeName'].includes(d.kind)) beginDraft(state.iso3d,ui,[row.id],d.kind,d.isoTableCell);
      if (['geometry','hardware'].includes(d.kind)) tableAction(host,state,ui,row,'geometry');
    }
    if (!event.target.matches('[data-iso-table-include], [data-iso-table-input], [data-iso-table-query], [data-iso-table-width], select, [data-iso-table-apply]')) rerender();
  };
  panel.oninput=event=>{
    if (event.target.matches('[data-iso-table-width]')) {
      ui.width=Number(event.target.value);
      workbench.style.setProperty('--iso-table-width',ui.width+'%');
    } else if (event.target.matches('[data-iso-table-query]')) {
      ui.query=event.target.value;
      if (ui.draft?.fill) ui.draft=null;
      rerender();
    } else if (ui.draft && event.target.matches('[data-iso-table-input]')) {
      ui.draft.values={...ui.draft.values,[ui.draft.field]:event.target.value};
      trackDraft();
      syncEditor(panel,state.iso3d,ui);
    }
  };
  panel.onchange=event=>{
    const target=event.target;
    if (target.dataset.isoTableInclude) {
      const id=target.dataset.isoTableInclude;
      if (target.checked) ui.marked.add(id); else ui.marked.delete(id);
      ui.draft=null;
    } else if (target.matches('[data-iso-table-field]') && ui.draft) {
      ui.draft.field=target.value; ui.focus='[data-iso-table-input]';
    } else if (target.matches('[data-iso-table-line], [data-iso-table-type]')) {
      ui[target.matches('[data-iso-table-line]')?'line':'type']=target.value;
      if (ui.draft?.fill) ui.draft=null;
    } else return;
    rerender();
  };
  bindTableSubmit(panel,state,ui,(doc,msg)=>{trackDraft();commit(doc,msg);},rerender);
}
