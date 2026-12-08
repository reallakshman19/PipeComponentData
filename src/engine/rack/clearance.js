import { axesTransform3d,cross,dot,mv,transpose } from '../frame/stiffness3d.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),clamp=t=>Math.max(0,Math.min(1,t)),xyz=n=>[n.x,n.y,n.z];
const finite=Number.isFinite;
export function closestSegments(a,b,c,d){
 const u=sub(b,a),v=sub(d,c),w=sub(a,c),A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w);
 const candidates=[[0,C>0?clamp(E/C):0],[1,C>0?clamp((E+B)/C):0],[A>0?clamp(-D/A):0,0],[A>0?clamp((B-D)/A):0,1]];
 const det=A*C-B*B;
 if(det>1e-14*A*C){const s=(B*E-C*D)/det,t=(A*E-B*D)/det;if(s>=0&&s<=1&&t>=0&&t<=1)candidates.push([s,t]);}
 let best=null;
 for(const [s,t] of candidates){const p=add(a,mul(u,s)),q=add(c,mul(v,t)),distanceMm=Math.hypot(...sub(p,q));if(!best||distanceMm<best.distanceMm)best={distanceMm,s,t,pointA:p,pointB:q};}
 return best;
}
export function displacedMemberPoint(a,b,ua,ub,t,member){
 const pa=xyz(a),pb=xyz(b),d=sub(pb,pa),L=Math.hypot(...d),e=mul(d,1/L);
 if(!ua||!ub||![...ua,...ub].every(finite)||!(L>0))return null;
 const u0=ua.slice(0,3),u1=ub.slice(0,3),x0=dot(u0,e),x1=dot(u1,e),v0=sub(u0,mul(e,x0)),v1=sub(u1,mul(e,x1)),r0=cross(ua.slice(3),e),r1=cross(ub.slice(3),e);
 const h00=2*t**3-3*t*t+1,h10=t**3-2*t*t+t,h01=-2*t**3+3*t*t,h11=t**3-t*t;
 let du=add(mul(e,x0+(x1-x0)*t),add(add(mul(v0,h00),mul(v1,h01)),add(mul(r0,L*h10),mul(r1,L*h11))));
 if(member?.EI>0&&Array.isArray(member.distributedLoad)){
  const {R}=axesTransform3d(d),q=mv(transpose(R),[0,member.distributedLoad[1],member.distributedLoad[2]]);
  du=add(du,mul(q,L**4*t*t*(1-t)**2/(24*member.EI)));
 }
 return add(add(pa,mul(d,t)),du);
}
export function clearanceModel(geometry,frame=null,subdivisions=8){
 const nodes=new Map((geometry.nodes??[]).map(n=>[n.id,n])),pieces=[],warnings=[];
 for(const s of geometry.segments??[]){
  const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId),od=s.meta?.od_mm??s.diameter,ins=s.meta?.insulationMm??0;
  if(!a||!b||!(od>0)||!finite(ins)||ins<0){warnings.push(s.id+': envelope unavailable.');continue;}
  const radius=od/2+ins,member=frame?.results?.elementResults?.[s.id],ua=frame?.results?.nodeResults?.[a.id]?.displacement,ub=frame?.results?.nodeResults?.[b.id]?.displacement;
  const point=t=>frame?displacedMemberPoint(a,b,ua,ub,t,member):add(xyz(a),mul(sub(xyz(b),xyz(a)),t));
  const n=frame?subdivisions:1;
  for(let i=0;i<n;i++){const p=point(i/n),q=point((i+1)/n);if(p&&q)pieces.push({a:p,b:q,radius,id:s.id,t0:i/n,t1:(i+1)/n});else warnings.push(s.id+': displacement envelope unavailable.');}
 }
 return {pieces,warnings};
}
export function minimumClearance(a,b){
 let best=null;
 for(const p of a.pieces)for(const q of b.pieces){
  const hit=closestSegments(p.a,p.b,q.a,q.b),clearanceMm=hit.distanceMm-p.radius-q.radius;
  if(!best||clearanceMm<best.clearanceMm)best={clearanceMm,criticalSegments:[p.id,q.id],points:[hit.pointA,hit.pointB],fractions:[p.t0+(p.t1-p.t0)*hit.s,q.t0+(q.t1-q.t0)*hit.t]};
 }
 return best;
}
export function rackEnvelopeWidth(layout,settings={}){
 const tiers=new Map(),gusset=settings.gussetGap_mm??100;
 for(const line of layout??[]){
  if(!tiers.has(line.tier))tiers.set(line.tier,[]);
  const pipeRadius=line.isFutureSlot?line.gapWidth_mm/2:(line.odMm??line.OD_in*25.4)/2+(line.insulationThk??0);
  const radius=line.isFutureSlot?pipeRadius:Math.max(pipeRadius,(line.flangeOdMmResolved??0)/2);
  if(finite(radius)&&finite(line.x_mm))tiers.get(line.tier).push({id:line.id,left:line.x_mm-radius,right:line.x_mm+radius});
 }
 const records=[...tiers].map(([tier,items])=>{const left=Math.min(...items.map(x=>x.left)),right=Math.max(...items.map(x=>x.right));return {tier,left,right,occupiedWidthMm:right-left,centeredWidthMm:2*Math.max(Math.abs(left),Math.abs(right))+2*gusset};}).filter(x=>finite(x.centeredWidthMm));
 return {requiredCenteredWidthMm:Math.max(1000+2*gusset,...records.map(t=>t.centeredWidthMm)),tiers:records,basis:'CONSERVATIVE_CROSS_SECTION_MAX_PIPE_INSULATION_FLANGE'};
}
