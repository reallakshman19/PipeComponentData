// Construct coordinated schematic U-loop profiles from owner geometry, not a second solver.
import {buildRackProjectGeometry} from '../../../src/engine/rack/rackProject.js';
const FT=304.8,finite=Number.isFinite;
export function nestingMargins(raw){
 const s=String(raw??'').trim();if(!s)return [];
 return [...new Set(s.split(/[,;\s]+/).filter(Boolean).map(t=>{const n=Number(t);if(!finite(n)||n<0)throw Error('Nesting additional clearance must be a nonnegative mm value.');return n;}))];
}
export function buildNestingProfiles(project,assets,margins,clearanceLimit){
 if(!margins.length)return [];
 const built=buildRackProjectGeometry(project,assets),byId=new Map(project.lines.map(l=>[l.id,l])),groups=new Map(),issues=[];
 const clearance=Math.max(0,built.clearance??0,clearanceLimit??0);
 for(const pos of built.layout?.layout??[]){
  const l=byId.get(pos.id);if(!l||l.physicalRoute||pos.isFutureSlot)continue;
  const dims=built.bayResults.flatMap(b=>b.lines.filter(x=>x.id===l.id));
  const radius=Number(pos.OD_in)*12.7+Number(l.insulationThk??0);
  if(!dims.length||!finite(radius)||radius<=0||!finite(pos.x_mm)||dims.some(d=>!finite(d.heightMm)||!finite(d.widthMm))){issues.push(l.id+': owner dimensions or section unavailable');continue;}
  const dir=l.loopDir==='South'?1:-1,key=JSON.stringify([pos.tier,dir]);
  const centers=Object.fromEntries(dims.map(d=>{const bay=built.bayResults.find(b=>b.id===d.bayId);return [d.bayId,bay.startMm+bay.spanFt*FT*d.centerFraction];}));
  const item={id:l.id,base:pos.x_mm,dir,radius,h:Math.max(...dims.map(d=>d.heightMm)),w:Math.max(...dims.map(d=>d.widthMm)),centers};
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);
 }
 return margins.map(extra=>{
  const individual={},notes=[...issues];
  for(const group of groups.values()){
   // Order from inner (away from loop direction) to outer. Every outer
   // side-leg clears the previous side-leg, and the apex encloses its neighbor.
   const sorted=group.slice().sort((a,b)=>a.dir*a.base-b.dir*b.base||a.id.localeCompare(b.id));
   let prior=null;
   for(const line of sorted){
    let h=line.h,w=line.w;
    if(prior){const gap=line.radius+prior.radius+clearance+extra;const offset=Math.max(0,...Object.keys(line.centers).filter(id=>finite(prior.centers[id])&&finite(line.centers[id])).map(id=>Math.abs(line.centers[id]-prior.centers[id])));w=Math.max(w,prior.w+2*(gap+offset));h=Math.max(h,prior.h+line.dir*(prior.base-line.base)+gap);}
    individual[line.id]={H_ft:h/FT,W_ft:w/FT};prior={...line,h,w};
   }
  }
  if(!Object.keys(individual).length)notes.push('No schematic source lines eligible for nesting.');
  return {id:'NEST+'+extra+'mm',individual,notes,groups:[...groups.values()].map(g=>g.map(l=>l.id)),extraClearanceMm:extra};
 });
}
