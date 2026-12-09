// Exact cold circular centerline, using the same Rodrigues geometry as the solver.
const sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function physicalPath(member,a,b){
 const p=[a.x,a.y,a.z],q=[b.x,b.y,b.z],arc=member.meta?.arc;
 if(!arc||!vec(arc.centerMm)||!vec(arc.normal)||!Number.isFinite(arc.sweepRad))return [p,q];
 const norm=Math.hypot(...arc.normal),u=sub(p,arc.centerMm);if(!(norm>0&&Math.hypot(...u)>0))return [p,q];
 const n=arc.normal.map(x=>x/norm),v=cross(n,u),angle=arc.sweepRad;
 const at=t=>arc.centerMm.map((x,i)=>x+u[i]*Math.cos(t*angle)+v[i]*Math.sin(t*angle));
 if(Math.hypot(...sub(at(1),q))>Math.max(1e-5,Math.hypot(...u)*1e-7))return [p,q];
 // Display tessellation only; not a mechanical mesh setting.
 const count=Math.max(2,Math.ceil(Math.abs(angle)*180/Math.PI/3));return Array.from({length:count+1},(_,i)=>at(i/count));
}
export function displacedPath(member,frame,scale){
 const r=frame?.results??{},m=r.componentMesh?.[member.id],children=m?.children??[member.id],ids=[];
 for(const id of children){const e=r.elementResults?.[id]??r.rigidResults?.[id];if(!e)continue;const a=e.startNodeId,b=e.endNodeId;if(a!=null&&ids.at(-1)!==a)ids.push(a);if(b!=null&&ids.at(-1)!==b)ids.push(b);}
 if(!ids.length)ids.push(member.startNodeId,member.endNodeId);
 return ids.flatMap(id=>{const n=r.nodeResults?.[id];return vec(n?.pointMm)&&n.displacement?.slice(0,3).every(Number.isFinite)?[n.pointMm.map((x,i)=>x+scale*n.displacement[i])]:[];});
}
