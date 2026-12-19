import { isRigidIsoSegment } from '../../../src/iso3d/isoGeometryActions.js';
import { isoSupportPresentation } from '../../../src/iso3d/isoSupportPresentation.js';
import { isoValveFace } from '../../../src/iso3d/isoValveFlangePlacement.js';
import { applyIsoCanvasAction, selectIsoCanvasTarget } from './isoCanvasGestureActions.js';
import { isoBubbleOrigin } from './isoNodeBubbles.js';
import { beginIsoPlacement, beginIsoRouteComponent } from './isoPlacementControls.js';
import { resolveIsoRouteAxis } from './isoRangeEditHelper.js';

export function bindIsoBubbleActions(canvas,state,rerender,view) {
  const layer=canvas.querySelector('[data-iso-node-bubbles]');
  const toggle=()=>layer.querySelector('[data-iso-bubble="rigids"]');
  const close=()=>{canvas._isoBubbleMenu=null;};
  const show=(menu,focus)=>{
    canvas._isoBubbleMenu=menu;
    rerender();
    if (focus) layer.querySelector('#iso-rigid-choices button')?.focus({preventScroll:true});
  };
  function activate(button,keyboard) {
    const data=button?.dataset;
    if (!data || layer.hidden) return;
    const iso=state.iso3d, doc=iso.doc, nodeId=isoBubbleOrigin(iso);
    const node=doc.nodes.find(item=>item.id===nodeId);
    if (!node) return;
    const hit={kind:'node',node}, menu=canvas._isoBubbleMenu;
    const menuBase={nodeId,nodes:doc.nodes,segments:doc.segments};
    if (data.isoBubble==='pipe') {
      if (!keyboard) return;
      close();
      state.iso3d=applyIsoCanvasAction(iso,hit,'extend',view());
      return rerender();
    }
    if (data.isoBubble==='support') {
      close();
      const action=isoSupportPresentation(node,iso.drawingUpAxis).kind==='FREE'?'addSupport':'editSupport';
      const next=applyIsoCanvasAction(iso,hit,action,view());
      state.iso3d={...next,gestureDraft:{...next.gestureDraft,bubble:true}};
      return rerender();
    }
    if (data.isoBubble==='rigids') {
      show(menu?null:menuBase,!menu && keyboard);
      if (menu) toggle()?.focus({preventScroll:true});
      return;
    }
    if (!menu || menu.nodeId!==nodeId || menu.nodes!==doc.nodes || menu.segments!==doc.segments) return;
    const type=data.isoBubbleType ?? menu.type;
    const incident=doc.segments.filter(s=>s.startNodeId===nodeId || s.endNodeId===nodeId);
    if (data.isoBubbleType && incident.length>1 && !(type==='FLANGE' && isoValveFace(doc,nodeId))) {
      const spans=incident.filter(s=>!isRigidIsoSegment(s) && !s.meta?.arc && !s.meta?.rigid);
      return show({...menuBase,type,spans},keyboard);
    }
    const span=data.isoBubbleSpan && menu.spans?.find(s=>s.id===data.isoBubbleSpan);
    if (!data.isoBubbleType && !span) return;
    close();
    state.iso3d=selectIsoCanvasTarget(iso,hit);
    if (span) return beginIsoPlacement(state,{kind:'inline',type,segmentId:span.id,bubble:true},rerender);
    return beginIsoRouteComponent(state,{nodeId,type,bubble:true,axis:resolveIsoRouteAxis(iso,nodeId)},rerender);
  }
  layer.addEventListener('click',event=>activate(event.target.closest('button'),event.detail===0));
  // Touch activation stays reliable immediately after a captured canvas drag.
  let touchStart;
  layer.addEventListener('touchstart',event=>{
    const button=event.target.closest('button:not([data-iso-bubble="pipe"])');
    if (event.touches.length!==1 || !button) { touchStart=null; return; }
    const {identifier,clientX,clientY}=event.changedTouches[0];
    touchStart={button,identifier,clientX,clientY};
  },{passive:true});
  layer.addEventListener('touchcancel',()=>{touchStart=null;});
  layer.addEventListener('touchend',event=>{
    const start=touchStart;
    touchStart=null;
    const touch=event.changedTouches[0];
    if (!start || !touch || touch.identifier!==start.identifier ||
        Math.hypot(touch.clientX-start.clientX,touch.clientY-start.clientY)>8 ||
        !start.button.contains(layer.ownerDocument.elementFromPoint(touch.clientX,touch.clientY))) return;
    event.preventDefault();
    activate(start.button,false);
  },{passive:false});
  canvas.addEventListener('pointerdown',event=>{
    if (canvas._isoBubbleMenu && !event.target.closest('[data-iso-node-bubbles]')) {
      close();
      const choices=layer.querySelector('#iso-rigid-choices');
      if (choices) choices.hidden=true;
      toggle()?.setAttribute('aria-expanded','false');
      layer._isoBubbleKey=null;
    }
  },true);
  canvas.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || !canvas._isoBubbleMenu) return;
    event.preventDefault(); event.stopImmediatePropagation();
    show(null,false);
    toggle()?.focus({preventScroll:true});
  });
}
