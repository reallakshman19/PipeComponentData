/** One range draft owner for Add/Resize, with exact units and selection reconciliation. */
import { isRigidIsoSegment, resizeIsoSegment } from '../../../src/iso3d/isoGeometryActions.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { axisVector } from '../../../src/iso3d/isoRouteModel.js';

export const UNIT_MM = { mm:1, m:1000, in:25.4, ft:304.8 };
export const toRangeUnit = (mm, unit) => String(mm / (UNIT_MM[unit] ?? 1));
export const fromRangeUnit = iso => String(iso.rangeLengthInput ?? '').trim() ? Number(iso.rangeLengthInput)*(UNIT_MM[iso.rangeUnit] ?? 1) : NaN;
const xyz = n => [n.x,n.y,n.z];

export function isoBottomTarget(iso) {
  const { doc } = iso;
  const node = doc.nodes.find(n => n.id === (doc.selectedNodeId ?? doc.activeNodeId));
  const segment = doc.selectedNodeId || iso.drawToolArmed && iso.drawType==='PIPE' ? null : doc.segments.find(s => s.id === doc.selectedSegmentId);
  return { node, segment, tool:iso.drawToolArmed ? iso.drawType : 'PIPE' };
}

export function selectedFlexiblePipe(iso) {
  const { segment,tool } = isoBottomTarget(iso);
  return tool === 'PIPE' && segment && !isRigidIsoSegment(segment) && !segment.meta?.arc ? segment : null;
}
export function pipeRangeGeometry(iso, seg=selectedFlexiblePipe(iso)) {
  if (!seg) return null;
  const end=iso.resizeFixedEnd==='end';
  const fixed=iso.doc.nodes.find(n=>n.id===(end?seg.endNodeId:seg.startNodeId));
  const moving=iso.doc.nodes.find(n=>n.id===(end?seg.startNodeId:seg.endNodeId));
  if (!fixed || !moving) return null;
  const v=xyz(moving).map((x,i)=>x-xyz(fixed)[i]), length=Math.hypot(...v);
  return length>0 ? {seg,fixed,moving,v,length} : null;
}
export const isRangeResize = iso => Boolean(iso.rangeBarMode==='resize' && pipeRangeGeometry(iso));

/** Resolve on actual selection/type transitions, not asynchronous UI-only redraws. */
export function syncIsoRangeForSelection(iso, force=false) {
  const g=pipeRangeGeometry(iso);
  const key=JSON.stringify([iso.doc.selectedSegmentId,iso.doc.selectedNodeId,isoBottomTarget(iso).tool,Boolean(iso.drawToolArmed)]);
  if (!force && key===iso.rangeSelectionKey && g?.length===iso.rangeSyncedLength) return iso;
  const addMm=(iso.rangeBarMode==='resize'||iso.rangeBarMode==null)&&Number.isFinite(iso.rangeAddLengthMm)?iso.rangeAddLengthMm:fromRangeUnit(iso);
  const resize = g && !iso.drawToolArmed;
  return {...iso,rangeSelectionKey:key,rangeSyncedLength:g?.length,rangeBarMode:resize?'resize':'add',
    rangeAddLengthMm:addMm,rangeLengthInput:resize?toRangeUnit(g.length,iso.rangeUnit):Number.isFinite(addMm)?toRangeUnit(addMm,iso.rangeUnit):iso.rangeLengthInput,
    resizeFixedEnd:iso.resizeFixedEnd??'start',dragPreview:null,reroutePreview:null};
}
export function switchRangeMode(iso, mode) {
  const g=pipeRangeGeometry(iso);
  if (mode==='resize' && g) return {...iso,rangeBarMode:'resize',rangeAddLengthMm:isRangeResize(iso)?iso.rangeAddLengthMm:fromRangeUnit(iso),
    rangeLengthInput:toRangeUnit(g.length,iso.rangeUnit),dragPreview:null,reroutePreview:null};
  if (mode==='add' && isRangeResize(iso)) return {...iso,rangeBarMode:'add',rangeLengthInput:Number.isFinite(iso.rangeAddLengthMm)?toRangeUnit(iso.rangeAddLengthMm,iso.rangeUnit):iso.rangeLengthInput,dragPreview:null,reroutePreview:null};
  return iso;
}
export function rangeBoundsMm(iso) {
  const actual=pipeRangeGeometry(iso)?.length, target=fromRangeUnit(iso);
  const values=[actual,target].filter(v=>Number.isFinite(v)&&v>1);
  return {min:Math.min(100,...values),max:Math.max(6000,Math.ceil(Math.max(0,...values)*1.5/500)*500)};
}
export function previewRangeInput(iso) {
  const len=fromRangeUnit(iso);
  if (iso.editMode!==true || !Number.isFinite(len) || len<=1) return null;
  if (isRangeResize(iso)) {
    const {seg,fixed,v,length}=pipeRangeGeometry(iso), from=xyz(fixed);
    return {kind:'resize',segmentId:seg.id,fromNodeId:fixed.id,from,to:from.map((x,i)=>x+v[i]*len/length),lengthMm:len,deltaMm:len-length,
      axis:'Resize '+seg.id};
  }
  if (iso.inputMode==='XYZ') return null;
  const { node } = isoBottomTarget(iso);
  const ax=iso.lockedAxis==='AUTO'?'+X':iso.lockedAxis, dir=axisVector(ax);
  return node && dir ? {fromNodeId:node.id,from:xyz(node),to:xyz(node).map((v,i)=>v+dir[i]*len),axis:ax,lengthMm:len}:null;
}
export function updateRangeInput(iso, value) {
  const next={...iso, rangeLengthInput:String(value),reroutePreview:null};
  return {...next,dragPreview:previewRangeInput(next)};
}
export function applyBottomResize(iso) {
  const guard=assertIsoEditMode(iso,'resize pipe');
  if (!guard.ok) return guard;
  const g=pipeRangeGeometry(iso);
  if (!isRangeResize(iso)||!g) return {ok:false,error:'Select a flexible pipe in Resize mode.'};
  return resizeIsoSegment(iso.doc,g.seg.id,{lengthMm:fromRangeUnit(iso),fixedEnd:iso.resizeFixedEnd});
}
export function reportResizeResult(state, result, segmentId, onMutate, rerender) {
  if (!result.ok) {state.iso3d={...state.iso3d,errorBanner:result.error,dragPreview:null};return rerender();}
  if (result.unchanged) {
    state.iso3d={...state.iso3d,errorBanner:null,infoBanner:`${segmentId} is already ${result.oldLen} mm`,dragPreview:null};
    return rerender();
  }
  onMutate(result.doc,`Resized ${segmentId} (${result.oldLen} → ${result.newLen} mm; shifted ${result.shiftedNodes} node(s))`);
}
