// Hand-calculation oracle: no imports from the production calculation or FE solver.
import {readFileSync} from 'node:fs';
const E=210000,g=9.81,pi=Math.PI;
const source=JSON.parse(readFileSync(new URL('../data/normalized/pipes.json',import.meta.url),'utf8')).rows.filter(r=>r.id==='PIPE|NPS12|SCH40');
const constants={material:'CS',service:'WATER',insulation:'BARE',steelDensityGcm3:7.85,waterDensityKgM3:1000,vapourDensityKgM3:0,insulationDensityKgM3:150,youngsModulusNmm2:E,modulusBasis:'USER_ENTERED',corrosionMm:0,millTolerancePct:0,allowableStressNmm2:40,allowableDeflectionMm:10,bearingLengthMm:100,bearingBaseMmFor42In:16.5,bearingBaseOdMm:1067,allowableIndentationStressNmm2:67,gravityCase:'OPERATING',beamMethod:'SIMPLY',overhangM:0};
function section(D,t,ins=0,ca=0,mill=0,fluid=1000){
  const d=D-2*t,te=t*(1-mill/100)-ca,de=D-2*te;
  const metal=pi/4*(D*D-d*d)*7850*g/1e6;
  const water=pi/4*d*d*fluid*g/1e6;
  const insulation=pi/4*((D+2*ins)**2-D**2)*150*g/1e6;
  const I=pi/64*(D**4-de**4),Z=2*I/D;
  return {D,t,te,metal,water,insulation,w:metal+water+insulation,I,Z,EI:E*I};
}
const A=section(200,10),B=section(100,5),C=section(323.8,10.31,50,1,12.5);
const q=A.w/1000,qb=B.w/1000,qc=C.w/1000;
const common={...constants,customRow:{nps:8,schedule:'CUSTOM',odMm:200,thicknessMm:10,insulationMm:0}};
const L=6000,h=3000,a=4000,b=2000,P=200*g,rb=(q*h*(h/2)+qb*h*(3*h/2))/L,ra=(q+qb)*h-rb;
const part=(start,end,s,V,M)=>({start,end,s,V,M});
export const handSamples=[
 {id:'HC01',name:'Source-backed NPS 12 Sch 40, insulated, corrosion and mill tolerance',input:{...constants,nps:12,schedule:'40',geometrySource:'DB',continuousSpansCsv:'6',insulation:'INSULATED',insulationThicknessMm:50,corrosionMm:1,millTolerancePct:12.5},assets:{pipeRows:source,componentRows:[]},reactions:[qc*L/2,qc*L/2],parts:[part(0,L,C,qc*L/2,0)],boundary:L,formula:'R=qL/2; M=qL²/8; δmid=−5qL⁴/(384EI)'},
 {id:'HC02',name:'Two equal continuous spans, three supports',input:{...common,continuousSpansCsv:'4,4'},reactions:[3*q*a/8,5*q*a/4,3*q*a/8],parts:[part(0,a,A,3*q*a/8,0),part(a,2*a,A,5*q*a/8,-q*a*a/8)],boundary:a,formula:'Three-moment equation: 4a MB=−q a³/2; MB=−qa²/8; RA=RC=3qa/8; RB=5qa/4'},
 {id:'HC03',name:'6 m simply supported pipe with 200 kg central valve',input:{...common,continuousSpansCsv:'6',componentLoads:[{kind:'VALVE',label:'200 kg valve',chainageM:3,massKg:200,massMode:'ADDITIONAL'}]},reactions:[(q*L+P)/2,(q*L+P)/2],parts:[part(0,h,A,(q*L+P)/2,0),part(h,L,A,(q*L+P)/2-q*h-P,q*L*L/8+P*L/4)],boundary:L,formula:'R=(qL+P)/2; Mmid=qL²/8+PL/4; δmid=−5qL⁴/(384EI)−PL³/(48EI)'},
 {id:'HC04',name:'4 m supported span plus 2 m right overhang',input:{...common,continuousSpansCsv:'4',overhangM:2},reactions:[q*(a*a-b*b)/(2*a),q*(a+b)**2/(2*a)],parts:[part(0,a,A,q*(a*a-b*b)/(2*a),0),part(a,a+b,A,q*b,-q*b*b/2)],boundary:a,formula:'RA=q(a²−b²)/(2a); RB=q(a+b)²/(2a); MB=−qb²/2; δtip=−qb⁴/(8EI) for a=2b'},
 {id:'HC05',name:'6 m beam with diameter step 200×10 to 100×5 at 3 m',input:{...common,continuousSpansCsv:'6',sectionOverrides:[{startM:3,endM:6,odMm:100,wallMm:5}]},reactions:[ra,rb],parts:[part(0,h,A,ra,0),part(h,L,B,ra-q*h,ra*h-q*h*h/2)],boundary:L,formula:'RB=(q₁h²/2+3q₂h²/2)/(2h); RA=(q₁+q₂)h−RB; δmid=−(RA h³/6−q₁h⁴/16)/EI₁−(RB h³/6−q₂h⁴/16)/EI₂; σ=M/Z'}
].map(s=>({...s,assets:s.assets??{pipeRows:[],componentRows:[]}}));

// Integrate the statics-derived moment polynomial by hand formula on each
// interval: theta=theta0+(M0 x+V0 x²/2-qx³/6)/EI;
// v=v0+theta0 x+(M0 x²/2+V0 x³/6-qx⁴/24)/EI.
// Initial slope is set by v=0 at the next specified support.
function integrate(parts,theta0){
  let v=0,theta=theta0;
  return parts.map(p=>{
    const v0=v,t0=theta,l=p.end-p.start,w=p.s.w/1000,EI=p.s.EI;
    const evaluate=x=>({x:p.start+x,V:p.V-w*x,M:p.M+p.V*x-w*x*x/2,
      theta:t0+(p.M*x+p.V*x*x/2-w*x**3/6)/EI,
      d:v0+t0*x+(p.M*x*x/2+p.V*x**3/6-w*x**4/24)/EI,
      stress:(p.M+p.V*x-w*x*x/2)/p.s.Z});
    const end=evaluate(l);v=end.d;theta=end.theta;
    return {...p,evaluate,l,w};
  });
}
const at=(parts,x)=>parts.find(p=>x>=p.start&&x<=p.end).evaluate(x-parts.find(p=>x>=p.start&&x<=p.end).start);
function rootsM(p){
  const d=p.V*p.V+2*p.w*p.M;
  return d>=0?[(p.V-Math.sqrt(d))/p.w,(p.V+Math.sqrt(d))/p.w].filter(x=>x>0&&x<p.l):[];
}
function rootsTheta(p){
  const xs=[0,...rootsM(p).sort((a,b)=>a-b),p.l],out=[];
  for(let i=1;i<xs.length;i++){
    let a=xs[i-1],b=xs[i],fa=p.evaluate(a).theta,fb=p.evaluate(b).theta;
    if(Math.abs(fa)<1e-14)out.push(a);
    if(fa*fb>0)continue;
    for(let k=0;k<70;k++){const m=(a+b)/2,f=p.evaluate(m).theta;if(fa*f<=0)b=m;else {a=m;fa=f;}}
    out.push((a+b)/2);
  }
  return out;
}
export function handSolution(sample){
  const zero=integrate(sample.parts,0);
  const slope=-at(zero,sample.boundary).d/sample.boundary;
  const parts=integrate(sample.parts,slope);
  const stations=parts.flatMap(p=>[0,p.l,p.V/p.w,...rootsTheta(p)].filter(x=>x>=0&&x<=p.l).map(p.evaluate));
  const extrema=Object.fromEntries(['V','M','d','stress'].map(k=>[k,{min:Math.min(...stations.map(s=>s[k])),max:Math.max(...stations.map(s=>s[k]))}]));
  const weight=sample.parts.reduce((sum,p)=>sum+p.s.w*(p.end-p.start)/1000,0);
  const total=weight+(sample.id==='HC03'?P:0);
  const mid=at(parts,sample.id==='HC04'?6000:sample.id==='HC02'?2000:3000);
  return {total,weight,extrema,mid,parts,reactions:sample.reactions};
}
export function expectedChecks(sample){
  const h=handSolution(sample),checks=[{name:'total gravity',expected:h.total,unit:'N'}];
  h.reactions.forEach((v,i)=>checks.push({name:'R'+(i+1),expected:v,unit:'N'}));
  for(const [k,name,unit] of [['V','shearN','N'],['M','momentNmm','N mm'],['d','displacementMm','mm'],['stress','stressMPa','MPa']]){
    for(const side of ['min','max'])checks.push({name:name+' '+side,expected:h.extrema[k][side],unit});
  }
  return checks;
}
