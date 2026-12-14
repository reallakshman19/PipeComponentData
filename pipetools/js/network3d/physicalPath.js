import {recoverPhysicalStation} from '../../../src/engine/flexibility/recovery.js';
import {displacedMemberPoint} from '../../../src/engine/rack/clearance.js';
import {circularCenterline} from '../../../src/engine/frame/circularCenterline.js';
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function physicalPath(member,a,b){
 const p=[a.x,a.y,a.z],q=[b.x,b.y,b.z],arc=circularCenterline(p,q,member.meta?.arc);
 if(!arc)return [p,q];
 const count=Math.max(2,Math.ceil(Math.abs(arc.sweepRad)*180/Math.PI/3));return Array.from({length:count+1},(_,i)=>arc.at(i/count));
}
export function displacedPath(member,frame,scale,samples=1){
 const r=frame?.results??{},physical=r.memberResults?.[member.id];
 if(physical?.recovery){const count=Math.max(1,Math.floor(samples)),positions=[...new Set([...Array.from({length:count+1},(_,i)=>physical.lengthMm*i/count),...physical.stations.map(s=>s.stationMm)])].sort((a,b)=>a-b);return positions.map(s=>recoverPhysicalStation(physical,s)).filter(Boolean).map(s=>s.pointMm.map((v,i)=>v+scale*s.displacement[i]));}
 const m=r.componentMesh?.[member.id],stations=m?.stations??(m?.children??[member.id]).map(childId=>({childId,reversed:false})),points=[];
 for(const st of stations){const e=r.elementResults?.[st.childId],rigid=r.rigidResults?.[st.childId],record=e??rigid;if(!record)continue;
  const a=r.nodeResults?.[record.startNodeId],b=r.nodeResults?.[record.endNodeId];if(!vec(a?.pointMm)||!vec(b?.pointMm)||!a.displacement?.every(Number.isFinite)||!b.displacement?.every(Number.isFinite))continue;
  const count=e?Math.max(1,Math.floor(samples)):1;
  for(let i=0;i<=count;i++){const t=st.reversed?1-i/count:i/count,arc=e?.curveRecord?recoverPhysicalStation(e.curveRecord,e.curveRecord.lengthMm*t):null,cold=arc?.pointMm??a.pointMm.map((v,k)=>v+(b.pointMm[k]-v)*t);
   const p=arc?arc.pointMm.map((v,k)=>v+arc.displacement[k]):e?displacedMemberPoint({x:a.pointMm[0],y:a.pointMm[1],z:a.pointMm[2]},{x:b.pointMm[0],y:b.pointMm[1],z:b.pointMm[2]},a.displacement,b.displacement,t,e):cold.map((v,k)=>v+(1-t)*a.displacement[k]+t*b.displacement[k]);
   if(!vec(p))continue;const scaled=cold.map((v,k)=>v+scale*(p[k]-v));if(!points.length||Math.hypot(...scaled.map((x,k)=>x-points.at(-1)[k]))>1e-9)points.push(scaled);
  }
 }
 return points;
}
