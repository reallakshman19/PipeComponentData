// Native rack datum, signed transverse coordinates in mm; unlisted lines are fixed.
import {targetedPositions,minimumOpeningPositions} from './rackTargetedSpacing.js';
import {calculateRackPipeSpacing} from '../../../src/engine/rack/spacing.js';
import {buildRackProjectGeometry} from '../../../src/engine/rack/rackProject.js';
const finite=Number.isFinite;
export function spacingBounds(project,text){
 const out={};for(const [i,raw] of String(text??'').split(/\r?\n/).entries()){
  if(!raw.trim()||raw.trim().startsWith('#'))continue;
  const [id,a,b,...extra]=raw.split(',').map(x=>x.trim()),lo=Number(a),hi=Number(b);
  if(extra.length||!id||!a||!b||!finite(lo)||!finite(hi)||lo>hi)throw Error('Spacing bound row '+(i+1)+': line,min mm,max mm.');
  if(!project.lines?.some(l=>l.id===id&&!l.physicalRoute)||Object.hasOwn(out,id))throw Error('Unknown or duplicate schematic spacing source '+id);
  out[id]={lo,hi};
 }return out;
}
export function applySpacingPositions(project,positions={}){
 for(const [id,x] of Object.entries(positions))if(!finite(x)||!project.lines.some(l=>l.id===id&&!l.physicalRoute))throw Error('Invalid schematic spacing position '+id);
 return {...project,lines:project.lines.map(l=>Object.hasOwn(positions,l.id)?{...l,spacing_override:positions[l.id]}:l)};
}
export function spacingViolations(bays,positions={}){
 const errors=[];for(const [id,x] of Object.entries(positions)){
  const lines=bays.flatMap(b=>b.lines.filter(l=>l.id===id));
  if(!lines.length||lines.some(l=>!finite(l.baselineMm)||Math.abs(l.baselineMm-x)>1e-6))errors.push(id+': requested transverse position not realized');
 }return errors;
}
// Solve ordered 1D position constraints, without changing existing line order.
// A forward lower envelope and backward upper envelope expose infeasibility.
export function spreadWithinBounds(rows,extra,bounds){
 if(!finite(extra)||extra<=0||rows.length<2)return null;
 const xs=rows.map(r=>r.x_mm),lo=rows.map(r=>bounds[r.id]?.lo??r.x_mm),hi=rows.map(r=>bounds[r.id]?.hi??r.x_mm);
 const gap=xs.slice(1).map((x,i)=>x-xs[i]+extra),earliest=lo.slice(),latest=hi.slice();
 for(let i=1;i<xs.length;i++)earliest[i]=Math.max(lo[i],earliest[i-1]+gap[i-1]);
 for(let i=xs.length-2;i>=0;i--)latest[i]=Math.min(hi[i],latest[i+1]-gap[i]);
 if(earliest.some((v,i)=>v>latest[i]+1e-8))return null;
 const result={};let prev=null;
 for(let i=0;i<xs.length;i++){
  const lower=Math.max(earliest[i],prev==null?-Infinity:prev+gap[i-1]),target=xs[i]+extra*(i-(xs.length-1)/2);
  const x=Math.min(latest[i],Math.max(lower,target));result[rows[i].id]=x;prev=x;
 }
 return result;
}
export function spacingMovementSummary(baselineRows,currentRows,positions){
 const baseline=new Map(baselineRows.filter(r=>!r.isFutureSlot).map(r=>[r.id,r.x_mm])),current=new Map(currentRows.filter(r=>!r.isFutureSlot).map(r=>[r.id,r.x_mm]));
 const summarize=from=>{let totalMovementMm=0;const moved=[],missing=[];for(const [id,x] of Object.entries(positions)){const a=from.get(id);if(!Number.isFinite(a)||!Number.isFinite(x)){missing.push(id);continue;}const d=Math.abs(x-a);if(d>1e-9)moved.push(id);totalMovementMm+=d;}return {moved,totalMovementMm:missing.length?null:totalMovementMm,missing};};
 return {baseline:summarize(baseline),increment:summarize(current)};
}
export function spacingPatch(project,assets,seed,step,limits,bounds,apply,mode='tier'){
 const pair=seed?.decision?.clearance;if(!pair||!finite(pair.minimumClearanceMm))return {reason:'No native governing clearance pair.'};
 const goal=Math.max(limits.clearance??0,pair.requestedClearanceMm??0,project.structuralSettings?.rackSpacingMargin??0);
 if(pair.minimumClearanceMm>=goal)return {reason:'Native clearance already meets requested margin.'};
 const current=apply(project,seed.patch),built=buildRackProjectGeometry(current,assets),layout=built.layout?.layout??[],a=layout.find(l=>l.id===pair.a),b=layout.find(l=>l.id===pair.b);
 if(!a||!b||a.tier!==b.tier)return {reason:'Governing pair is not in the same resolved tier; use explicit route design.'};
 const rows=layout.filter(l=>l.tier===a.tier&&!l.isFutureSlot).sort((x,y)=>x.x_mm-y.x_mm||x.id.localeCompare(y.id));
 if(rows.some(l=>!finite(l.x_mm)||current.lines.find(v=>v.id===l.id)?.physicalRoute))return {reason:'Tier contains actual physical routes or unresolved positions; author explicit physical edits.'};
 const extra=goal-pair.minimumClearanceMm+step,required=[...(built.layout?.spacingBreakdowns??[])];
 if(built.layout?.schemaVersion==='piperack-layout-v1')for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const left=rows[i],right=rows[j],gap=calculateRackPipeSpacing(left,right,built.layout.clearanceMm,built.layout.bowingMultiplier).spacing;
  if(finite(gap))required.push({leftId:left.id,rightId:right.id,spacing:gap});
 }
 const target=mode==='pair'?(required.length?minimumOpeningPositions(rows,pair.a,pair.b,extra,bounds,required):targetedPositions(rows,pair.a,pair.b,extra,bounds)):null,positions=mode==='pair'?target?.positions:spreadWithinBounds(rows,extra,bounds);
 if(!positions)return {reason:'No ordered tier spread fits owner position limits; revise entered bounds or geometry.'};
 // Freeze all realized positions in the affected tier, including fixed lines.
 const combined={...seed.patch.spacingPositions,...positions},original=buildRackProjectGeometry(project,assets).layout?.layout??[];
 const movement=spacingMovementSummary(original,layout,combined);
 return {patch:{...seed.patch,spacingPositions:combined,spacingFrom:seed.id,spacingPair:{a:pair.a,b:pair.b,caseId:pair.caseId,clearanceMm:pair.minimumClearanceMm},spacingStepMm:step,spacingIncreaseMm:extra,spacingMode:mode,spacingMoved:movement.baseline.moved,spacingMovementMm:movement.baseline.totalMovementMm,spacingIncrementMoved:movement.increment.moved,spacingIncrementMovementMm:movement.increment.totalMovementMm,spacingMovementMissing:movement.baseline.missing}};
}
export const describeSpacing=p=>Object.entries(p??{}).map(([id,x])=>id+': transverse '+Number(x.toPrecision(9))+' mm');


// Explicit independent named positions; no clearance trigger or inferred movement bound.
export function parseSpacingProfiles(project,text,bounds={}){
 const profiles=new Map();
 for(const [i,raw] of String(text??'').split(/\r?\n/).entries()){
  if(!raw.trim()||raw.trim().startsWith('#'))continue;
  const [name,id,value,...extra]=raw.split(',').map(x=>x.trim()),x=Number(value);
  if(extra.length||!name||!id||!value||!finite(x)||!project.lines?.some(l=>l.id===id&&!l.physicalRoute))throw Error('Position profile row '+(i+1)+': name, existing schematic line, signed mm.');
  const b=bounds[id];if(b&&(x<b.lo||x>b.hi))throw Error(id+': position outside entered owner bounds.');
  const profile=profiles.get(name)??{id:name,positions:{}};
  if(Object.hasOwn(profile.positions,id))throw Error(name+': duplicate position for '+id);
  profile.positions[id]=x;profiles.set(name,profile);
 }
 return [...profiles.values()];
}
