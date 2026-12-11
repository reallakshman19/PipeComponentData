import {circularSection} from '../../../src/engine/props/sectionProps.js';
import {memberMomentPolynomial,memberStation} from '../../../src/engine/screening/beamIntervals.js';
// Nominal station recovery from the solved equilibrium moment field.
const lerp=(a,b,t)=>a+(b-a)*t;
export function geometryAt(s,x){
 const t=(x-s.startMm)/(s.endMm-s.startMm),a=s.startCalculation,b=s.endCalculation;
 const D=a&&b?lerp(a.row.odMm,b.row.odMm,t):s.odMm;
 const wall=a&&b?lerp(a.row.thicknessMm,b.row.thicknessMm,t):s.wallMm;
 const effective=a&&b?lerp(a.engineering.effectiveWallMm,b.engineering.effectiveWallMm,t):s.effectiveWallMm??wall;
 const section=circularSection({od:D,wall:effective});
 return {odMm:D,wallMm:wall,effectiveWallMm:effective,I_mm4:section?.inertia??null,Z_mm3:section?.sectionModulus??null};
}
const mul=(a,b)=>{const c=Array(a.length+b.length-1).fill(0);a.forEach((v,i)=>b.forEach((w,j)=>c[i+j]+=v*w));return c;};
const sub=(a,b)=>Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]??0)-(b[i]??0));
const derivative=a=>a.slice(1).map((v,i)=>v*(i+1));
const evalPoly=(a,t)=>a.reduceRight((v,c)=>v*t+c,0);
function roots01(a){
 const scale=Math.max(...a.map(Math.abs));if(!(scale>0))return [];
 a=a.map(x=>x/scale);while(a.length>1&&Math.abs(a.at(-1))<1e-14)a.pop();
 if(a.length===1)return [];
 if(a.length===2){const t=-a[0]/a[1];return t>0&&t<1?[t]:[];}
 const cuts=[0,...roots01(derivative(a)),1],roots=[];
 for(const t of cuts.slice(1,-1))if(Math.abs(evalPoly(a,t))<1e-10)roots.push(t);
 for(let i=1;i<cuts.length;i++){let l=cuts[i-1],r=cuts[i],fl=evalPoly(a,l);if(fl*evalPoly(a,r)>=0)continue;
  for(let j=0;j<55;j++){const m=(l+r)/2,f=evalPoly(a,m);if(fl*f<=0)r=m;else{l=m;fl=f;}}
  roots.push((l+r)/2);
 }
 return [...new Set(roots)].sort((x,y)=>x-y);
}
const power4=a=>mul(mul(a,a),mul(a,a));
export function recoverTaperStations(s,el){
 const L=el.endMm-el.startMm;
 if(!(L>0)||(!el.displacementPolynomial&&!el.momentPolynomialNmm)||s.kind!=='REDUCER')return [];
 const a=geometryAt(s,el.startMm),b=geometryAt(s,el.endMm),D=[a.odMm,b.odMm-a.odMm];
 const inner=[a.odMm-2*a.effectiveWallMm,b.odMm-2*b.effectiveWallMm-(a.odMm-2*a.effectiveWallMm)];
 const den=sub(power4(D),power4(inner)),moment=memberMomentPolynomial(el),num=mul(moment,D);
 return [0,...roots01(sub(mul(derivative(num),den),mul(num,derivative(den)))),1].map(t=>{
 const chainageMm=el.startMm+t*L,g=geometryAt(s,chainageMm),station=memberStation(el,chainageMm);
 return {...station,stressMPa:station.momentNmm/g.Z_mm3,sectionModulusMm3:g.Z_mm3,stationBasis:'TAPER_NOMINAL_CRITICAL'};});
}
// Sample endpoints, interior and applicability/class boundaries. Not an
// analytic maximum or a local reducer-turbulence calculation.
export function fitStationPositions(s,lo,hi,spanM){
 if(s.kind!=='REDUCER')return [(lo+hi)/2];
 const a=geometryAt(s,lo).odMm,b=geometryAt(s,hi).odMm,points=Array.from({length:9},(_,i)=>lo+(hi-lo)*i/8),ds=[60,219,273,762];
 for(const [A,B,C] of [[-.000012346,.02,2.0563],[-.000011886,.025262,3.3601],[-.000015968,.033583,4.429]]){
  const d=B*B-4*A*(C-spanM);if(d>=0)ds.push((-B+Math.sqrt(d))/(2*A),(-B-Math.sqrt(d))/(2*A));
 }
 if(a!==b)for(const D of ds){const t=(D-a)/(b-a);if(t>0&&t<1){const x=lo+(hi-lo)*t,eps=Math.max(1e-8,(hi-lo)*1e-9);points.push(x,Math.max(lo,x-eps),Math.min(hi,x+eps));}}
 return [...new Set(points)].sort((a,b)=>a-b);
}

// Critical stations of N/A(x) +/- M(x)/Z(x) for the solved equilibrium
// moment field, restricted to the axial cell and beam member intersection.
export function recoverCombinedTaperStations(s,el,lo,hi,N){
 if(!(hi>lo)||s.kind!=='REDUCER')return [];
 const a=geometryAt(s,lo),b=geometryAt(s,hi),D=[a.odMm,b.odMm-a.odMm],di=[a.odMm-2*a.effectiveWallMm,b.odMm-2*b.effectiveWallMm-(a.odMm-2*a.effectiveWallMm)];
 const add=(a,b)=>Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]??0)+(b[i]??0));
 const scale=(a,k)=>a.map(v=>v*k),den=sub(power4(D),power4(di)),L=hi-lo;
 const moment=memberMomentPolynomial(el,lo,hi);
 const axial=scale(add(mul(D,D),mul(di,di)),4*N/Math.PI),bend=scale(mul(moment,D),32/Math.PI);
 const ts=[0,1];for(const sign of [-1,1]){const num=add(axial,scale(bend,sign));ts.push(...roots01(sub(mul(derivative(num),den),mul(num,derivative(den)))));}
 return [...new Set(ts)].sort((a,b)=>a-b).map(t=>{const chainageMm=lo+t*L,g=geometryAt(s,chainageMm);return {chainageMm,stressMPa:evalPoly(moment,t)/g.Z_mm3};});
}

// One-sided identity belongs to a physical section and actual solved interval.
export function memberStationIdentity(section,member,x){
 return {sectionId:section?.id??null,physicalUid:section?.physicalUid??null,memberStartMm:member.startMm,memberEndMm:member.endMm,side:x===member.endMm?'LEFT':x===member.startMm?'RIGHT':'INTERIOR'};
}
export function recoverSectionStation(section,member,x,point=memberStation(member,x)){
 const z=section?.sectionModulusMm3>0?(section.kind==='REDUCER'?geometryAt(section,x).Z_mm3:section.sectionModulusMm3):null;
 const stressMPa=z>0?point.momentNmm/z:null,allowableMPa=section?.allowableStressMPa??null;
 return {...point,...memberStationIdentity(section,member,x),stressMPa,sectionModulusMm3:z,stressBasis:section?.stiffnessBasis==='COMPONENT_USER_EI'?'NOMINAL_PIPE_SCREEN':'PIPE_SECTION',allowableMPa,utilization:Number.isFinite(stressMPa)&&allowableMPa>0?Math.abs(stressMPa)/allowableMPa:null};
}
