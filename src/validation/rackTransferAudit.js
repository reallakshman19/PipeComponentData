// Independent comparison of emitted rack contributors and group resultants
// against the selected line's actual reactions. Coordinates are global mm.
const finite=Number.isFinite,vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite),zero=()=>[0,0,0];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const close=(a,b,abs)=>finite(a)&&finite(b)&&Math.abs(a-b)<=Math.max(abs,1e-7*Math.max(Math.abs(a),Math.abs(b)));
const same=(a,b)=>vec(a,6)&&vec(b,6)&&a.every((v,i)=>close(v,b[i],i<3?1e-4:1e-2));
export function auditRackTransfer({geometry,frame,lineId,groups,allFrames,allGeometries}={}){
 const nodes=geometry?.nodes??[],reactions=frame?.results?.nodeResults??{},issues=[],failures=[];
 const mapped=nodes.filter(n=>n.meta?.rackGroup),unmapped=nodes.filter(n=>!n.meta?.rackGroup&&vec(reactions[n.id]?.reaction,6)&&reactions[n.id].reaction.some(x=>Math.abs(x)>1e-6));
 for(const n of unmapped)issues.push(n.id+': nonzero reaction has no assigned rack support ID.');
 const values={mappedNodes:mapped.length,unmappedNodes:unmapped.length,verifiedGroups:0,verifiedContributors:0,checks:[]};
 if(!groups||lineId==null)return {status:issues.length?'WARNING':'NOT_RUN',issues:[...issues,'Emitted rack transfer groups unavailable.'],values};
 const expected=new Map();
 const addExpected=(id,g,f)=>{for(const n of g?.nodes??[]){const group=n.meta?.rackGroup,r=f?.results?.nodeResults?.[n.id]?.reaction;if(group&&vec(r,6)){const key=JSON.stringify([id,n.id]);expected.set(key,{group,id,node:n,reaction:r});}}};
 if(allFrames&&allGeometries)for(const [id,f] of Object.entries(allFrames))addExpected(id,allGeometries[id],f);
 addExpected(lineId,geometry,frame); // independent workspace reaction supersedes rack result for selected line
 const seen=new Set(),selectedGroups=new Set(mapped.map(n=>n.meta.rackGroup));
 for(const [id,g] of Object.entries(groups)){
  if(!selectedGroups.has(id)&&!(g.contributors??[]).some(c=>c.lineId===lineId))continue;
  const f=zero(),m=zero(),sf=zero(),sm=zero();let valid=true;
  if(!finite(g.stationMm)||!finite(g.elevationMm)){failures.push(id+': invalid group reference point.');valid=false;}
  for(const c of g.contributors??[]){
   const key=JSON.stringify([c.lineId,c.nodeId]),e=expected.get(key);
   if(seen.has(key)){failures.push(id+': duplicate contributor '+c.lineId+'/'+c.nodeId);valid=false;}seen.add(key);
   if(!e){failures.push(id+': unexpected contributor '+c.lineId+'/'+c.nodeId);valid=false;continue;}
   if(e.group!==id||!same(c.reaction,e.reaction)||![c.x_mm,c.y_mm,c.z_mm].every((x,i)=>close(x,[e.node.x,e.node.y,e.node.z][i],1e-6))){failures.push(id+': contributor differs from actual node/group reaction '+c.lineId+'/'+c.nodeId);valid=false;}
   if(!vec(e.reaction,6)||!finite(g.stationMm)||!finite(g.elevationMm))continue;
   const R=e.reaction,arm=[e.node.x-g.stationMm,e.node.y,e.node.z-g.elevationMm],shift=cross(arm,R.slice(0,3));
   for(let i=0;i<3;i++){f[i]+=R[i];m[i]+=R[i+3]+shift[i];sf[i]+=Math.abs(R[i]);sm[i]+=Math.abs(R[i+3])+Math.abs(shift[i]);}
   values.verifiedContributors++;
  }
  for(let i=0;i<6;i++){
   const force=i<3,k=i%3,expected=-(force?f[k]:m[k]),actual=(force?g.pipeOnRackForceN:g.pipeOnRackMomentNmm)?.[k],support=(force?g.forceN:g.momentNmm)?.[k],limit=Math.max(force?1e-4:1e-2,1e-7*(force?sf[k]:sm[k])),passed=finite(actual)&&finite(support)&&Math.abs(actual-expected)<=limit&&Math.abs(support+expected)<=limit;
   values.checks.push({groupId:id,component:['Fx','Fy','Fz','Mx','My','Mz'][i],unit:force?'N':'Nmm',expected,actual:actual??null,support: support??null,limit,passed});
   if(!passed){failures.push(id+': '+values.checks.at(-1).component+' transferred resultant differs.');valid=false;}
  }
  if(valid)values.verifiedGroups++;
 }
 for(const [key,e] of expected)if((e.id===lineId||selectedGroups.has(e.group))&&!seen.has(key))failures.push(e.group+': missing contributor '+e.id+'/'+e.node.id);
 for(const n of mapped)if(!vec(reactions[n.id]?.reaction,6))failures.push(n.id+': mapped node reaction unavailable.');
 return {status:failures.length?'FAIL':issues.length?'WARNING':'PASS',issues:[...failures,...issues],values};
}
