// Independent member cut equilibrium and exact constant-body-load displacement.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),xyz=n=>[n.x,n.y,n.z];
export const stationKeys=['axialN','shearYN','shearZN','torsionNmm','bendingYNmm','bendingZNmm'];
export function independentCut(h,axes,x){
 const f=axes.map(row=>dot(row,h.globalEndForces.slice(0,3))),m=axes.map(row=>dot(row,h.globalEndForces.slice(3,6))),qGlobal=[0,1,2].map(i=>h.localAxes.reduce((v,row,j)=>v+row[i]*h.distributed[j],0)),q=axes.map(row=>dot(row,qGlobal));
 return [-f[0]-q[0]*x,-f[1]-q[1]*x,-f[2]-q[2]*x,-m[0],-m[1]-f[2]*x-q[2]*x*x/2,-m[2]+f[1]*x+q[1]*x*x/2];
}
export function independentDisplacedPoint(b,h,member,t,scale){
 const a=b.geometry.nodes.find(n=>n.id===member.startNodeId),c=b.geometry.nodes.find(n=>n.id===member.endNodeId),m=h.memberResults[member.id],L=m.lengthMm,R=m.localAxes,p=h.nodeResults[a.id].displacement,q=h.nodeResults[c.id].displacement;
 const local=(v,i)=>R.map(row=>dot(row,v.slice(i,i+3))),u0=local(p,0),u1=local(q,0),r0=local(p,3),r1=local(q,3),N=[1-3*t*t+2*t**3,L*(t-2*t*t+t**3),3*t*t-2*t**3,L*(-t*t+t**3)],bubble=L**4*t*t*(1-t)**2/(24*m.E*m.inertiaMm4);
 const d=[(1-t)*u0[0]+t*u1[0]+m.distributed[0]*L*L*t*(1-t)/(2*m.E*m.areaMm2),dot(N,[u0[1],r0[2],u1[1],r1[2]])+bubble*m.distributed[1],dot(N,[u0[2],-r0[1],u1[2],-r1[1]])+bubble*m.distributed[2]];
 return xyz(a).map((v,i)=>v+(xyz(c)[i]-v)*t+scale*R.reduce((s,row,j)=>s+row[i]*d[j],0));
}
export function independentRackGroups(b,h){
 const groups={};for(const n of b.geometry.nodes){if(!n.meta?.rackGroup)continue;const r=h.nodeResults[n.id].reaction,f=mul(r.slice(0,3),-1),m=add(mul(r.slice(3),-1),cross(xyz(n),f)),g=groups[n.meta.rackGroup]??=[0,0,0,0,0,0];[...f,...m].forEach((v,i)=>g[i]+=v);}
 return groups;
}
export function compareRackGroups(b,h,rows){
 const expected=independentRackGroups(b,h),checks=[];for(const [groupId,values] of Object.entries(expected)){const matches=rows.filter(r=>r.caseId===h.id&&r.groupId===groupId);const row=matches[0],required=b.geometry.nodes.some(n=>n.meta?.rackGroup===groupId&&n.restraint!=='FREE');if(!row){if(required||values.some(v=>Math.abs(v)>.05))checks.push({groupId,passed:false,reason:'Missing restrained rack group'});continue;}if(matches.length!==1||row.basis!=='PIPE_ON_RACK_AT_GLOBAL_MODEL_ORIGIN'||!Array.isArray(row.pointMm)||row.pointMm.length!==3||row.pointMm.some(v=>v!==0)||row.coverage!=='AVAILABLE'||new Set(row.contributors).size!==row.contributors.length){checks.push({groupId,passed:false,reason:'Wrong datum, coverage or duplicate group/contributor'});}const actual=[...(row.forceN??[]),...(row.momentNmm??[])];values.forEach((v,i)=>checks.push({groupId,axis:i,expected:v,actual:actual[i],passed:Number.isFinite(actual[i])&&Math.abs(v-actual[i])<=Math.max(i<3?.05:4,Math.abs(v)*2e-6)}));}return checks;
}

 // Compare a complete straight-member series, not just the points that survived recovery.
export function compareStationSeries(h,axes,key,series,intervals){
 const idx=stationKeys.indexOf(key),pts=series?.flatMap(s=>s.points??[])??[],checks=[];
 if(idx<0||!Number.isInteger(intervals)||intervals<1||pts.length!==intervals+1)return [{passed:false,reason:'Incomplete station series',expected:intervals+1,actual:pts.length}];
 for(const [i,p] of pts.entries()){const x=h.lengthMm*i/intervals,expected=independentCut(h,axes,x)[idx],error=Math.abs(p.value-expected);checks.push({stationMm:x,expected,actual:p.value,passed:Number.isFinite(p.value)&&Number.isFinite(p.positionMm)&&Math.abs(p.positionMm-x)<=1e-6&&error<=Math.max(idx<3?.02:2,Math.abs(expected)*2e-6)});}
 return checks;
}
export function compareDeformedSeries(b,h,s,points,intervals,scale=1){
 if(points?.length!==intervals+1)return [{passed:false,reason:'Incomplete displacement curve',expected:intervals+1,actual:points?.length??0}];
 return points.map((p,i)=>{const expected=independentDisplacedPoint(b,h,s,i/intervals,scale),error=Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)?Math.hypot(...p.map((v,j)=>v-expected[j])):Infinity;return {station:i,expected,actual:p,error,passed:error<=2e-5};});
}
