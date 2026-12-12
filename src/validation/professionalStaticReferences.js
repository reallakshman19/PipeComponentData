// EB01 independent elementary mechanics. No imports from production section or solver code.
// Units: N, mm, MPa, kg; gravity 10 m/s² explicitly chosen for reproducibility.
const E=200000,nu=.3,G=E/(2*(1+nu)),rho=7850,D=114.3;
const sec=t=>{const d=D-2*t,A=Math.PI*(D*D-d*d)/4,I=Math.PI*(D**4-d**4)/64;return {A,I,J:2*I,EI:E*I,q:A*rho*1e-8,massPerMm:A*rho*1e-9};};
const node=(id,x,restraint='FREE',meta={})=>({id,x,y:0,z:0,restraint,meta});
const member=(id,a,b,t=6.02)=>({id,startNodeId:a,endNodeId:b,diameter:D,thickness:t,type:'PIPE',material:'Carbon Steel',meta:{modulusMPa:E,shearModulusMPa:G,poisson:nu,thermalStrain:0,explicitModulusOverride:true,explicitStrainOverride:true,densityKgM3:rho,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}});
const pin={x:true,y:true,z:true,rx:true},roller={y:true,z:true},rest={z:true};
const settings=(nodeOverrides={},gravity=true)=>({accelerationMmS2:gravity?[0,0,-10000]:[0,0,0],thermalEnabled:false,linearSolver:'sparse',componentRows:[],nodeOverrides});
const check=(key,path,expected,unit,absTol=1e-6)=>({key,path,expected,unit,absTol,relTol:1e-6});
const u=(id,k,v)=>check(id+' displacement '+k,'results.nodeResults.'+id+'.displacement.'+k,v,k<3?'mm':'rad',1e-8);
const mass=v=>check('Dry mass','results.totalMassKg',v,'kg');
const stress=(id,v)=>check(id+' nominal equivalent stress','results.componentResults.'+id+'.nominalMaxEquivalentStressMPa',v,'MPa',1e-6);
const rz=(id,v)=>({id,vec:[0,0,v,0,0,0]});
const result=(id,title,reference,nodes,segments,baseSettings,reactions,checks,hand)=>({id,title,reference,geometry:{unit:'mm',nodes,segments},baseSettings,reactions,checks,hand});
const S=sec(6.02),{A,I,J,EI,q,massPerMm}=S,L=2000;
const F=[1000,2000,-3000],M=[400000,500000,-600000];
const rootMy=M[1]-L*F[2],rootMz=M[2]+L*F[1],sigma=F[0]/A+Math.hypot(rootMy,rootMz)*D/(2*I),tau=M[0]*D/(2*J);
const SB01=result('SB-01','Straight cantilever — six signed end loads','Axial, torsion, biaxial Euler–Bernoulli bending; signed support equilibrium.',[node('A',0,'ANCHOR'),node('B',L)],[member('P','A','B')],settings({B:{loads:Object.fromEntries(['x','y','z','rx','ry','rz'].map((k,i)=>[k,[...F,...M][i]]))}},false),[{id:'A',vec:[-F[0],-F[1],-F[2],-M[0],-rootMy,-rootMz]}],[mass(massPerMm*L),u('B',0,F[0]*L/(E*A)),u('B',1,F[1]*L**3/(3*EI)+M[2]*L**2/(2*EI)),u('B',2,F[2]*L**3/(3*EI)-M[1]*L**2/(2*EI)),u('B',3,M[0]*L/(G*J)),u('B',4,-F[2]*L**2/(2*EI)+M[1]*L/EI),u('B',5,F[1]*L**2/(2*EI)+M[2]*L/EI),stress('P',Math.hypot(sigma,Math.sqrt(3)*tau))],{L,D,t:6.02,E,G,A,I,J,F,M,rootMy,rootMz});
const split=[node('A',0),node('M',L/2),node('B',L)],two=[member('P1','A','M'),member('P2','M','B')];
const SB02=result('SB-02','Simply supported pipe — UDL','R=qL/2; v_mid=−5qL⁴/(384EI); M_max=qL²/8.',split,two,settings({A:{restraint:pin},B:{restraint:roller}}),[rz('A',q*L/2),rz('B',q*L/2)],[mass(massPerMm*L),u('M',2,-5*q*L**4/(384*EI)),stress('P1',q*L**2/8*D/(2*I)),stress('P2',q*L**2/8*D/(2*I))],{L,q,A,I,E,EI});
const P=1000,H=q*L**2/12+P*L/8;
const SB03=result('SB-03','Fixed–fixed pipe — UDL and centre point load','Superposition of fixed-end moments and midspan deflections.',[node('A',0,'ANCHOR'),node('M',L/2),node('B',L,'ANCHOR')],two,settings({M:{loads:{z:-P}}}),[{id:'A',vec:[0,0,(q*L+P)/2,0,-H,0]},{id:'B',vec:[0,0,(q*L+P)/2,0,H,0]}],[mass(massPerMm*L),u('M',2,-q*L**4/(384*EI)-P*L**3/(192*EI)),stress('P1',H*D/(2*I)),stress('P2',H*D/(2*I))],{L,q,P,E,I,H});
function continuous(id,title,lengths,thicknesses){
 const spans=lengths.map((L,i)=>({L,t:thicknesses[i],...sec(thicknesses[i])}));
 const n=spans.length,ids=Array.from({length:n+1},(_,i)=>'S'+i);
 const ms=Array(n+1).fill(0);
 // Clapeyron equation for each interior support: independent closed-form elimination for 1 or 2 unknowns.
 const terms=spans.slice(0,-1).map((a,i)=>{const b=spans[i+1];return {left:a.L/a.EI,diag:2*(a.L/a.EI+b.L/b.EI),right:b.L/b.EI,rhs:-(a.q*a.L**3/a.EI+b.q*b.L**3/b.EI)/4};});
 if(n===2)ms[1]=terms[0].rhs/terms[0].diag;
 else {const [a,b]=terms,det=a.diag*b.diag-a.right*b.left;ms[1]=(a.rhs*b.diag-a.right*b.rhs)/det;ms[2]=(a.diag*b.rhs-b.left*a.rhs)/det;}
 const nodes=[node(ids[0],0)],segments=[],checks=[],rs=Array(n+1).fill(0),rows=[];let x0=0,totalMass=0;
 for(const [i,s] of spans.entries()){
  const {L,q,EI,I,t,massPerMm}=s,m0=ms[i],m1=ms[i+1],r=q*L/2+(m1-m0)/L,c=-(m0*L/2+r*L**2/6-q*L**3/24),x=L/2;
  const mid=(m0*x*x/2+r*x**3/6-q*x**4/24+c*x)/EI;
  rs[i]+=r;rs[i+1]+=q*L-r;
  const midId='M'+i;nodes.push(node(midId,x0+x),node(ids[i+1],x0+L));segments.push(member('P'+i+'a',ids[i],midId,t),member('P'+i+'b',midId,ids[i+1],t));checks.push(u(midId,2,mid));
  const moment=z=>m0+r*z-q*z*z/2,peak=(a,b)=>Math.max(Math.abs(moment(a)),Math.abs(moment(b)),r/q>=a&&r/q<=b?Math.abs(moment(r/q)):0)*D/(2*I);
  checks.push(stress('P'+i+'a',peak(0,x)),stress('P'+i+'b',peak(x,L)));
  totalMass+=massPerMm*L;x0+=L;rows.push({L,t,q,EI,m0,m1,rLeft:r,rRight:q*L-r,mid});
 }
 const restraints=Object.fromEntries(ids.map((k,i)=>[k,{restraint:i===0?pin:i===n?roller:rest}]));
 return result(id,title,'Clapeyron three-moment equations; signed reactions and integrated M/EI displacement; no solver-derived reference.',nodes,segments,settings(restraints),ids.map((k,i)=>rz(k,rs[i])),[mass(totalMass),...checks],{spans:rows,threeMomentTerms:terms,supportMoments:ms,reactions:rs});
}
const SB04=continuous('SB-04','Two equal continuous spans',[2000,2000],[6.02,6.02]);
const SB05=continuous('SB-05','Three unequal spans — variable stiffness',[2000,3000,2500],[6.02,8,5]);
const a=1000,B=3000,full=B+a,pointMass=40,W=pointMass*10,RB=(q*full**2/2+W*full)/B,RA=q*full+W-RB,MB=-q*a*a/2-W*a,slope=(RA*B**2/3-q*B**3/8)/EI,tip=slope*a+(MB*a*a/2+(q*a+W)*a**3/6-q*a**4/24)/EI;
const peakAB=Math.max(Math.abs(MB),RA>0&&RA/q<B?RA**2/(2*q):0);
const SB06=result('SB-06','Overhang with equivalent concentrated valve weight','Rigid-body equilibrium, piecewise moment integration. Valve represented as explicitly declared 40 kg equivalent nodal mass at tip; not a rigid valve body benchmark.',[node('A',0),node('B',B),node('C',full,'FREE',{massKg:pointMass})],[member('P1','A','B'),member('P2','B','C')],settings({A:{restraint:pin},B:{restraint:roller}}),[rz('A',RA),rz('B',RB)],[mass(full*massPerMm+pointMass),u('C',2,tip),stress('P1',peakAB*D/(2*I)),stress('P2',Math.abs(MB)*D/(2*I))],{B,a,q,W,RA,RB,MB,slope,tip,pointMass});
export const professionalStaticCases=[SB01,SB02,SB03,SB04,SB05,SB06];
