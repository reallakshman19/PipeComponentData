const poly = (c, t) => c.reduceRight((sum, v) => sum * t + v, 0);
const deriv = (c) => c.slice(1).map((v, i) => v * (i + 1));
const addPoly = (a, b) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + (b[i] ?? 0));

function mulPoly(a, b) {
  const c = Array(a.length + b.length - 1).fill(0);
  a.forEach((v, i) => b.forEach((w, j) => { c[i + j] += v * w; }));
  return c;
}

function roots01(coeffs) {
  const scale = Math.max(...coeffs.map(Math.abs));
  if (!scale) return [];
  const c = coeffs.map((v) => v / scale);
  while (c.length > 1 && Math.abs(c.at(-1)) < 1e-14) c.pop();
  if (c.length === 1) return [];
  if (c.length === 2) {
    const t = -c[0] / c[1];
    return t >= 0 && t <= 1 ? [t] : [];
  }
  const cuts = [0, ...roots01(deriv(c)).filter((t) => t > 0 && t < 1), 1].sort((a, b) => a - b);
  const out = [];
  for (const t of cuts) if (Math.abs(poly(c, t)) < 1e-11) out.push(t);
  for (let i = 1; i < cuts.length; i += 1) {
    let a = cuts[i - 1];
    let b = cuts[i];
    let fa = poly(c, a);
    if (fa * poly(c, b) >= 0) continue;
    for (let j = 0; j < 60; j += 1) {
      const m = (a + b) / 2;
      const fm = poly(c, m);
      if (fm === 0) { a = b = m; break; }
      if (fa * fm <= 0) b = m;
      else { a = m; fa = fm; }
    }
    out.push((a + b) / 2);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

export function recoverMemberSections({lengthMm:L,endForces:f,distributedLoad:q,section:sec,bendingStressFactor=1,inPlaneSif=bendingStressFactor,outOfPlaneSif=bendingStressFactor,pointLoads=[],indexed=null}){
  if(!(L>0&&sec.A>0&&sec.Z>0&&[inPlaneSif,outOfPlaneSif].every(v=>Number.isFinite(v)&&v>0)))throw Error('Invalid section recovery inputs.');
  if(indexed&&![indexed.axial,indexed.inPlane,indexed.outOfPlane,indexed.torsion].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid stress indices.');
  const points=[...pointLoads].sort((a,b)=>a.positionMm-b.positionMm);
  if(points.some(p=>!(p.positionMm>=0&&p.positionMm<=L)||![...p.forceN,...p.momentNmm].every(Number.isFinite)))throw Error('Invalid member point load.');
  const cuts=[...new Set([0,...points.map(p=>p.positionMm/L),1])].sort((a,b)=>a-b);
  const sections=[];
  for(let i=1;i<cuts.length;i++){
    const lo=cuts[i-1],hi=cuts[i];
    const n=[-f[0],-q[0]*L],my=[-f[4],-f[2]*L,-q[2]*L*L/2],mz=[-f[5],f[1]*L,q[1]*L*L/2];
    let T=-f[3],vy=-f[1],vz=-f[2];
    for(const p of points.filter(p=>p.positionMm/L<=lo)){
      const [Fx,Fy,Fz]=p.forceN,[Mx,My,Mz]=p.momentNmm,x=p.positionMm;
      n[0]-=Fx;vy-=Fy;vz-=Fz;T-=Mx;
      my[0]+=Fz*x-My;my[1]-=Fz*L;mz[0]-=Fy*x+Mz;mz[1]+=Fy*L;
    }
    const na=indexed?[n[0]+(indexed.axialOffsetN??0),n[1]]:n;
    const candidates=[lo,hi,...roots01(n),...roots01(na),...roots01(deriv(my)),...roots01(deriv(mz))];
    for(const [iy,iz,ax] of [[1,1,1],[outOfPlaneSif,inPlaneSif,1],...(indexed?[[indexed.outOfPlane,indexed.inPlane,indexed.axial]]:[])]){
      const b2=addPoly(mulPoly(my,my).map(v=>v*iy*iy),mulPoly(mz,mz).map(v=>v*iz*iz));
      const halfSlope=deriv(b2).map(v=>v/2),slope=ax*n[1]*sec.Z/sec.A;
      const stationary=addPoly(mulPoly(halfSlope,halfSlope),b2.map(v=>-slope*slope*v));
      candidates.push(...roots01(halfSlope),...roots01(stationary));
    }
    for(const t of [...new Set(candidates)].filter(t=>t>=lo&&t<=hi).sort((a,b)=>a-b)){
      const x=L*t,N=poly(n,t),My=poly(my,t),Mz=poly(mz,t),bending=Math.hypot(My,Mz),torsion=Math.abs(T)/(2*sec.Z);
      const nominal=Math.abs(N)/sec.A+bending/sec.Z,intensified=Math.abs(N)/sec.A+Math.hypot(outOfPlaneSif*My,inPlaneSif*Mz)/sec.Z;
      const indexedAxial=indexed?indexed.axial*Math.abs(poly(na,t))/sec.A:null;
      const indexedBending=indexed?Math.hypot(indexed.outOfPlane*My,indexed.inPlane*Mz)/sec.Z:null;
      const indexedTorsion=indexed?indexed.torsion*torsion:null;
      sections.push({positionMm:x,side:t===lo?'RIGHT':t===hi?'LEFT':'INTERIOR',axialN:N,shearYN:vy-q[1]*x,shearZN:vz-q[2]*x,torsionNmm:T,
        bendingYNmm:My,bendingZNmm:Mz,bendingResultantNmm:bending,nominalEquivalentStressMPa:Math.hypot(nominal,Math.sqrt(3)*torsion),
        intensifiedEquivalentStressMPa:Math.hypot(intensified,Math.sqrt(3)*torsion),...(indexed?{indexedAxialMPa:indexedAxial,indexedBendingMPa:indexedBending,indexedTorsionMPa:indexedTorsion,indexedStressMPa:Math.hypot(indexedAxial+indexedBending,2*indexedTorsion)}:{})});
    }
  }
  const max=key=>sections.reduce((a,b)=>b[key]>a[key]?b:a);
  return {sections,governing:max('nominalEquivalentStressMPa'),maxBending:max('bendingResultantNmm'),intensifiedGoverning:max('intensifiedEquivalentStressMPa'),...(indexed?{indexedGoverning:max('indexedStressMPa')}:{ }),
    stressBasis:'Nominal and separately intensified extreme-fiber axial + biaxial bending + torsion; no pressure membrane or code stress-range check.',bendingStressFactor,inPlaneSif,outOfPlaneSif};
}
