import {circularCenterline} from '../../../src/engine/frame/circularCenterline.js';
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function physicalPath(member,a,b){
 const p=[a.x,a.y,a.z],q=[b.x,b.y,b.z],arc=circularCenterline(p,q,member.meta?.arc);
 if(!arc)return [p,q];
 const count=Math.max(2,Math.ceil(Math.abs(arc.sweepRad)*180/Math.PI/3));return Array.from({length:count+1},(_,i)=>arc.at(i/count));
}
export function displacedPath(member,frame,scale){
 const r=frame?.results??{},m=r.componentMesh?.[member.id],children=m?.children??[member.id],ids=[];
 for(const id of children){const e=r.elementResults?.[id]??r.rigidResults?.[id];if(!e)continue;const a=e.startNodeId,b=e.endNodeId;if(a!=null&&ids.at(-1)!==a)ids.push(a);if(b!=null&&ids.at(-1)!==b)ids.push(b);}
 if(!ids.length)ids.push(member.startNodeId,member.endNodeId);
 return ids.flatMap(id=>{const n=r.nodeResults?.[id];return vec(n?.pointMm)&&n.displacement?.slice(0,3).every(Number.isFinite)?[n.pointMm.map((x,i)=>x+scale*n.displacement[i])]:[];});
}
