import { drawingDirection } from '../../../src/iso3d/isoDrawingAxes.js';
import { isoStraightSpan } from '../../../src/iso3d/isoRouteEdits.js';
import { undoIsoDoc } from '../../../src/iso3d/isoRouteModel.js';
import { isoValveFace } from '../../../src/iso3d/isoValveFlangePlacement.js';
import { applyIsoCanvasAction, clearIsoCanvasAction, gestureDraftIsCurrent, isoCanvasSelection, isoGestureCommands, primaryIsoAction } from './isoCanvasGestureActions.js';
import { currentIsoPlacement } from './isoCatalogContext.js';
import { bindIsoGestureEditor, renderIsoGestureEditor } from './isoGestureEditor.js';
import { bindIsoPlacement, dispatchIsoCanvasCommand, renderIsoPlacement } from './isoPlacementControls.js';
import { isoBottomTarget, selectedFlexiblePipe, switchRangeMode } from './isoRangeEditHelper.js';
import { bindIsoStepperBar, renderIsoStepperBarHtml } from './isoStepperBar.js';
import { bindIsoThumbRange, renderIsoRangeBarHtml, renderIsoRouteDirection, renderIsoRouteSettings } from './isoThumbControls.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const command = (action,label,primary=false) => `<button type="button" class="${primary?'iso-apply-btn':'iso-mini-btn'}" data-iso-canvas-command="${action}">${label}</button>`;

export function isoBottomHudContext(iso) {
  const hit = iso.gestureContext ?? isoCanvasSelection(iso);
  const id = hit.node?.id ?? hit.seg?.id;
  const placement = currentIsoPlacement(iso);
  if (placement) return { mode:'placement',hit,key:`placement:${placement.segmentId ?? placement.nodeId}:${placement.type}` };
  if (gestureDraftIsCurrent(iso)) return { mode:'editor',hit,key:`editor:${iso.gestureDraft.kind}:${iso.gestureDraft.id}` };
  if (hit.choices) return { mode:'targets',hit,key:'targets' };
  if (iso.gestureContext) return { mode:'actions',hit,key:`actions:${id ?? 'canvas'}` };
  if (iso.gestureReadout) return { mode:'readout',hit,key:`readout:${iso.gestureReadout.id}` };
  if (!iso.editMode) return { mode:'view',hit,key:`view:${id ?? 'canvas'}` };
  if (iso.hudResizeId && hit.seg?.id===iso.hudResizeId && selectedFlexiblePipe(iso)) return { mode:'resize',hit,key:`resize:${id}` };
  if (iso.drawToolArmed) {
    const { node,segment,tool } = isoBottomTarget(iso);
    return { mode:tool==='PIPE'?'route':'tool',hit,key:`${tool}:${segment?.id ?? node?.id}` };
  }
  const emptyOrigin=hit.kind==='node' && iso.doc.nodes.length===1 && !iso.doc.segments.length;
  return { mode:id && !emptyOrigin?'selection':'idle',hit,key:`selection:${id ?? 'canvas'}` };
}

function titleFor({node,seg,kind,role}) {
  if (seg) return `${seg.id} · ${seg.type}`;
  if (kind==='support') return `${node.id} · ${ {rest:'Rest',guide:'Guide',stop:'Line stop'}[role] ?? 'Restraint' }`;
  if (kind==='junction') return `${node.id} · ${node.meta?.fittingKind==='OLET'?'Olet':'Tee'}`;
  return node ? `Node ${node.id}` : 'Route';
}

function primaryCommands(iso, hit) {
  if (!iso.editMode) return hit.node ? [['inspectSupport','Supports']] : hit.seg ? [['spec','Properties']] : [['fit','Fit route']];
  if (hit.kind==='support') return [['editSupport','Edit restraint']];
  if (hit.kind==='junction') return [['junctionSpec','Fitting properties'],['addSupport','Add support']];
  if (hit.node) return [['extend','Extend route'],['addSupport','Add support']];
  if (hit.seg) return [isoGestureCommands(iso,hit)[0]];
  return [['extend',iso.doc.segments.length?'Continue route':'Start route']];
}

function renderMore(iso,{mode,hit},primary) {
  const selection = ['selection','editor','view','actions'].includes(mode);
  const commands = selection ? isoGestureCommands(iso,hit).filter(([key])=>!primary.some(([shown])=>key===shown) && key!==iso.gestureDraft?.kind) : [];
  const extra = iso.editMode && selection && hit.seg ? `<button type="button" class="iso-mini-btn" data-iso-bottom-continue="${esc(hit.seg.endNodeId)}">Continue from ${esc(hit.seg.endNodeId)}</button>
    ${selectedFlexiblePipe(iso)?'<button type="button" class="iso-mini-btn" data-iso-hud-slider>Length slider</button>':''}` : '';
  const route = mode==='route' ? renderIsoRouteSettings(iso) : '';
  const target = isoBottomTarget(iso);
  const direction = mode==='tool' && !target.segment && !(target.tool==='FLANGE' && isoValveFace(iso.doc,target.node?.id))
    ? `<div class="iso-range-inputs">${renderIsoRouteDirection(iso)}</div>` : '';
  const stepper = renderIsoStepperBarHtml(iso);
  return `<div class="iso-hud-more-panel" id="iso-hud-more-panel" aria-label="${mode==='actions'?'Context actions':'More drawing actions'}">
    ${commands.length || extra ? `<div class="iso-hud-actions">${commands.map(([action,label])=>command(action,label)).join('')}${extra}</div>`:''}
    ${route}${direction}${stepper}</div>`;
}

export function renderIsoBottomHud(iso, context=isoBottomHudContext(iso)) {
  const {mode,hit,key}=context;
  const close = `<button type="button" class="iso-mini-btn" data-iso-hud-close>${mode==='route'?'Done':mode==='tool'?'Cancel tool':'Close'}</button>`;
  const undo = mode==='route' && iso.doc.history?.past?.length ? '<button type="button" class="iso-mini-btn" data-iso-hud-undo aria-label="Undo last edit" title="Undo last edit">↶</button>' : '';
  const moreOpen = mode==='actions' || iso.hudMoreKey===key;
  const more = `<button type="button" class="iso-mini-btn iso-hud-more-toggle" data-iso-hud-more aria-expanded="${moreOpen}" ${moreOpen?'aria-controls="iso-hud-more-panel"':''}>More</button>`;
  const primary = mode==='idle' ? [['extend',iso.doc.segments.length?'Continue route':'Start route']] :
    ['selection','view'].includes(mode) ? primaryCommands(iso,hit) : [];
  const row = (content,controls=more)=>`<div class="iso-hud-row">${content}<div class="iso-hud-actions iso-hud-row-end">${controls}</div></div>`;
  let main;
  if (mode==='placement') return renderIsoPlacement(iso);
  if (mode==='editor') main=renderIsoGestureEditor(iso,more);
  else if (mode==='targets') return row(`<div class="iso-hud-actions" aria-label="Overlapping targets"><strong>Choose a target</strong>${hit.choices.map((choice,index)=>
    `<button type="button" class="iso-mini-btn" data-iso-choose-target="${index}">${esc(titleFor(choice))}</button>`).join('')}</div>`,close);
  else if (mode==='readout') {
    const {id,readout,action,loadCase,label}=iso.gestureReadout;
    main=row(`<div class="iso-hud-identity"><strong>${esc(id)}</strong><small>${esc(readout)}${loadCase?` · ${esc(loadCase)}`:''}</small></div>`,`${command(action,label??'Details',true)}${more}`);
  } else if (mode==='route' || mode==='tool') main=row(`<div class="iso-range-bar" data-iso-range-bar>${renderIsoRangeBarHtml(iso)}</div>`,`${undo}${close}${more}`);
  else if (mode==='resize') return `${row(`<strong>Length slider · ${esc(hit.seg.id)}</strong>`,close)}<div class="iso-range-bar iso-hud-resize" data-iso-range-bar>${renderIsoRangeBarHtml(iso)}</div>`;
  else if (mode==='selection' && hit.seg && !selectedFlexiblePipe(iso)) main=row(renderIsoRangeBarHtml(iso));
  else {
    const span = hit.seg && isoStraightSpan(iso.doc,hit.seg.id);
    const origin = mode==='idle' ? isoBottomTarget(iso).node?.id : null;
    const info = span ? `${Math.round(span.lengthMm*1000)/1000} mm` : origin;
    const heading = mode==='idle' ? 'Route' : mode==='view' && !hit.seg && !hit.node ? 'View mode' : titleFor(hit);
    main=row(`<div class="iso-hud-identity"><strong>${esc(heading)}</strong>${info?`<small>${esc(info)}</small>`:''}</div>`,
      `${primary.map(([action,label],i)=>command(action,label,i===0)).join('')}${mode==='actions'?close:more}`);
  }
  return `${main}${moreOpen ? renderMore(iso,context,primary) : ''}`;
}

export function renderIsoHudNotice(iso) {
  const message = iso.errorBanner ?? iso.infoBanner;
  return `${message ? `<div class="iso-banner ${iso.errorBanner?'is-err':'is-info'}" role="${iso.errorBanner?'alert':'status'}"><span>${esc(message)}</span>${iso.errorBanner && !iso.editMode && /View Mode/i.test(message)?' <button type="button" class="iso-mini-btn" data-iso-toggle-edit-mode>Enable Edit Mode</button>':''}</div>`:''}
    ${iso.doc.importWarnings?.length ? `<details class="iso-hud-warnings"><summary>${iso.doc.importWarnings.length} source/engineering warnings</summary><ul>${iso.doc.importWarnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></details>`:''}`;
}

export function updateIsoHudDrag(hud, iso, preview) {
  const readout=hud?.querySelector('[data-iso-hud-drag]');
  if (!readout) return;
  readout.hidden=!preview;
  if (!preview) return;
  readout.dataset.blocked=String(Boolean(preview.error));
  readout.textContent=`${preview.kind==='move'?'Move':'Route from'} ${preview.fromNodeId} · ${drawingDirection(preview.axis,iso.drawingUpAxis)} · ${preview.lengthMm} mm${preview.error?` · ${preview.error}`:''}`;
}

function bindRouteUndo(button,state,onMutate) {
  if (!button) return;
  const undo=()=>{
    const iso=state.iso3d;
    if (iso.editMode && iso.doc.history?.past?.length) onMutate(undoIsoDoc(iso.doc),'Undone last edit');
  };
  button.addEventListener('click',undo);
  // Chromium can suppress the compatibility click immediately after a canvas drag.
  let start=null, startDoc=null;
  button.addEventListener('touchstart',event=>{
    start=event.touches.length===1 ? event.touches[0] : null;
    startDoc=state.iso3d.doc;
  },{passive:true});
  button.addEventListener('touchcancel',()=>{ start=null; });
  button.addEventListener('touchend',event=>{
    const first=start;
    start=null;
    const end=event.changedTouches[0];
    if (!first || !end || first.identifier!==end.identifier || startDoc!==state.iso3d.doc) return;
    if (Math.hypot(end.clientX-first.clientX,end.clientY-first.clientY)>7) return;
    if (!button.contains(button.ownerDocument.elementFromPoint(end.clientX,end.clientY))) return;
    event.preventDefault();
    undo();
  },{passive:false});
}

export function bindIsoBottomHud(host, body, state, onMutate, rerender, redraw, view) {
  const send=(hit,action)=>dispatchIsoCanvasCommand(state,hit,action,view(),rerender);
  const listen = (selector,handler) => body.querySelectorAll(selector).forEach(button=>button.addEventListener('click',()=>handler(button,state.iso3d)));
  listen('[data-iso-canvas-command]',(button,iso)=>{
    const hit = iso.gestureContext ?? isoCanvasSelection(iso);
    const start = button.dataset.isoCanvasCommand==='extend' && hit.kind==='canvas' && isoBottomTarget(iso).node;
    send(start ? {kind:'node',node:start} : hit,button.dataset.isoCanvasCommand);
  });
  listen('[data-iso-choose-target]',(button,iso)=>{
    const hit=iso.gestureContext?.choices?.[Number(button.dataset.isoChooseTarget)];
    if (hit) send(hit,primaryIsoAction(iso,hit));
  });
  listen('[data-iso-hud-more]',(button,iso)=>{
    state.iso3d={ ...iso,hudMoreKey:button.getAttribute('aria-expanded')==='true'?null:isoBottomHudContext(iso).key };
    rerender();
    body.querySelector('[data-iso-hud-more]')?.focus({preventScroll:true});
  });
  listen('[data-iso-bottom-continue]',(button,iso)=>{
    const node=iso.doc.nodes.find(n=>n.id===button.dataset.isoBottomContinue);
    if (node) send({kind:'node',node},'extend');
  });
  listen('[data-iso-bottom-place]',(button,iso)=>{
    const {node,segment:seg}=isoBottomTarget(iso);
    send(seg?{kind:'segment',seg}:{kind:'node',node},'place');
  });
  listen('[data-iso-hud-slider]',(button,iso)=>{
    const hit=isoCanvasSelection(iso);
    const next=applyIsoCanvasAction(iso,hit,'inspect');
    state.iso3d={ ...switchRangeMode(next,'resize'),hudResizeId:hit.seg.id };
    rerender();
  });
  listen('[data-iso-hud-close]',(button,iso)=>{
    state.iso3d={ ...clearIsoCanvasAction(iso),errorBanner:null };
    rerender();
  });
  listen('[data-iso-gesture-close]',(button,iso)=>{
    state.iso3d={ ...iso,gestureDraft:null,supportGapDraft:null,hudMoreKey:null };
    rerender();
  });
  bindIsoGestureEditor(body,state,onMutate,rerender,redraw);
  bindIsoStepperBar(body,state,onMutate,rerender);
  bindIsoThumbRange(host,state,onMutate,rerender);
  bindIsoPlacement(host,state,onMutate,rerender);
  bindRouteUndo(body.querySelector('[data-iso-hud-undo]'),state,onMutate);
}
