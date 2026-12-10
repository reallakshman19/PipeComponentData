// One named candidate owns its entire layout: positions, bay centers and nested dimensions.
import {buildRackProjectGeometry} from '../../../src/engine/rack/rackProject.js';
import {buildNestingProfiles} from './rackNestingProfiles.js';
import {spreadWithinBounds} from './rackSpacingDesign.js';
const finite=Number.isFinite;
export function parseCoordinatedProfiles(raw,bayProfiles,dimensionProfiles=[]){
 const names=new Set(),out=[],byId=new Map(bayProfiles.map(p=>[p.id,p])),byDim=new Map(dimensionProfiles.map(p=>[p.id,p]));
 for(const [i,row] of String(raw??'').split(/\r?\n/).entries()){
  if(!row.trim()||row.trim().startsWith('#'))continue;
  const [id,bayId,nest,spread,dimensionId,...extra]=row.split(',').map(x=>x.trim());
  const margin=nest===''||nest==null?null:Number(nest),increment=spread===''||spread==null?null:Number(spread);
  if(!id||names.has(id)||extra.length||dimensionId&&!byDim.has(dimensionId)||bayId&&!byId.has(bayId)||margin!==null&&(!finite(margin)||margin<0)||increment!==null&&(!finite(increment)||increment<=0))throw Error('Coordinated profile row '+(i+1)+': unique name, existing bay profile (or blank), nesting margin mm (>=0 or blank), spacing increment mm (>0 or blank).');
  if(!bayId&&!dimensionId&&margin===null&&increment===null)throw Error(id+': no requested geometry change.');
  names.add(id);out.push({id,bayId:bayId||null,bayCenters:byId.get(bayId)?.centers??{},bayDimensionProfile:dimensionId||null,bayDimensions:byDim.get(dimensionId)?.dimensions??{},margin,increment});
 }return out;
}
export function coordinatedRackPatch(project,assets,profile,bounds,limits,apply){
 const patch={lineIds:[],height:null,width:null,scale:null,coordinatedProfile:profile.id,bayProfile:profile.bayId,bayCenters:profile.bayCenters,bayDimensionProfile:profile.bayDimensionProfile,bayDimensions:profile.bayDimensions};
 try{
  let candidate=apply(project,patch);
  if(profile.increment!==null){
   const layout=buildRackProjectGeometry(candidate,assets).layout?.layout??[],groups=new Map();
   for(const row of layout){if(row.isFutureSlot)continue;const g=groups.get(row.tier)??[];g.push(row);groups.set(row.tier,g);}
   const positions={};let count=0;
   for(const group of groups.values()){
    if(!group.some(r=>Object.hasOwn(bounds,r.id)))continue;
    if(group.some(r=>!finite(r.x_mm)||candidate.lines.find(l=>l.id===r.id)?.physicalRoute))throw Error('Tier contains actual routes or unresolved positions; use explicit physical node profiles.');
    const ordered=group.slice().sort((a,b)=>a.x_mm-b.x_mm||a.id.localeCompare(b.id)),p=spreadWithinBounds(ordered,profile.increment,bounds);
    if(!p)throw Error('Requested spacing increment does not fit owner bounds on tier '+group[0].tier+'.');
    Object.assign(positions,p);count++;
   }
   if(!count)throw Error('No eligible tier with explicit owner position bounds.');
   patch.spacingPositions=positions;candidate=apply(project,patch);
  }
  if(profile.margin!==null){
   const nest=buildNestingProfiles(candidate,assets,[profile.margin],limits.clearance)[0];
   patch.individual=nest.individual;patch.nestingProfile=nest.id;patch.nestingNotes=nest.notes;
  }
  return {patch};
 }catch(e){return {patch,reason:e.message};}
}
