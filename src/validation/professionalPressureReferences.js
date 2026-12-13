// EB05 independent hand references. Analytical fixture allowables/rating curves are NOT published code data.
const E=200000,G=80000,nu=.25,D=100,t=5,L=2000,a=45,b=50,A=Math.PI*(b*b-a*a),I=Math.PI*(b**4-a**4)/4,Z=I/b;
const zero=()=>Array(6).fill(0),keys=['x','y','z','rx','ry','rz'],localKeys=['F_r','F_l','F_c','M_r','M_l','M_c'];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const edition='ASME B31.3-2022',source='Analytical benchmark inputs; not published allowable stress tables';
const codeProperties={edition,material:'Explicit',allowableSource:source,factorSource:source,internalAllowanceMm:0,externalAllowanceMm:0,referenceModulusMPa:E,sustainedAllowableMPa:100,occasionalAllowableMPa:120,rangeAllowableMPa:150};
const meta={modulusMPa:E,shearModulusMPa:G,poisson:nu,explicitModulusOverride:true,thermalStrain:0,explicitStrainOverride:true,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0,codeProperties};
const geometry=(anchor=false)=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:L,y:0,z:0,restraint:anchor?'ANCHOR':'FREE'}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:D,thickness:t,material:'Explicit',meta:{...meta,codeProperties:{...codeProperties}}}]});
const settings=(w=zero(),extra={})=>({modulusMPa:E,shearModulusMPa:G,poisson:nu,thermalEnabled:false,includeMovements:true,linearSolver:'sparse',densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0,accelerationMmS2:[0,0,0],componentRows:[],tOperate:70,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',nodeOverrides:{B:{loads:Object.fromEntries(keys.map((k,i)=>[k,w[i]]))}},...extra});
const chk=(key,path,expected,unit,absTol=1e-6,relTol=1e-6)=>({key,path,expected,unit,absTol,relTol});
const frame='results.cases.BENCH.frame.results.',member='results.cases.BENCH.members.P.',elem=frame+'elementResults.P.';
const rx=(id,w,base=frame)=>w.map((v,i)=>chk(id+' reaction '+keys[i],base+'nodeResults.'+id+'.reaction.'+i,v,i<3?'N':'N mm',1e-4));
const disp=(id,w,base=frame)=>w.map((v,i)=>chk(id+' displacement '+keys[i],base+'nodeResults.'+id+'.displacement.'+i,v,i<3?'mm':'rad',i<3?1e-6:1e-8));
const make=(id,title,g,s,cases,ranges,checks,hand)=>({id,title,geometry:g,baseSettings:s,caseDefinitions:cases,rangeDefinitions:ranges,checks,reactions:[],hand,reference:'Independent equilibrium, Lamé/Hooke law, signed load range and explicitly declared screening inputs; not material or design qualification.'});
const bench=(s,extra={})=>({id:'BENCH',category:'OPERATING',settingsBasis:'RESOLVED',settings:s,...extra});
export function cylinder(pi,po=0){const C=(pi*a*a-po*b*b)/(b*b-a*a),K=(pi-po)*a*a*b*b/(b*b-a*a);const at=r=>({radialMPa:C-K/r**2,hoopMPa:C+K/r**2,closedEndAxialMPa:C});return {C,K,inner:at(a),outer:at(b),force:C*A,vm:Math.sqrt(3)*Math.abs(K)/a**2};}
function pressureCase(id,mode,pi,po=0,anchor=false,terminal=false){
 const p=cylinder(pi,po),strain=((mode==='CLOSED_END_EXTENSION'?1:0)-2*nu)*p.C/E,thrust=terminal?pi*Math.PI*a*a:0;
 const s=settings(zero(),{pressure:{internalMPa:pi,externalMPa:po,axialBasis:mode},pressureMPa:pi,pressureAxialBasis:undefined,...(terminal?{pressureSurfaces:[{id:'CAP',kind:'CLOSED_END',segmentId:'P',end:'END',pressureMPa:pi}]}:{})});
 const u=anchor?0:(strain+thrust/(E*A))*L,mechanical=anchor?-E*A*strain:thrust,rA=-mechanical,rB=anchor?mechanical:0;
 const axial=(mode==='CLOSED_END_EXTENSION'?p.C:0)+mechanical/A;
 const vm=Math.max(...[p.inner,p.outer].map(o=>Math.sqrt(((axial-o.hoopMPa)**2+(o.hoopMPa-o.radialMPa)**2+(o.radialMPa-axial)**2)/2)));
 const checks=[...disp('B',[u,0,0,0,0,0]),...rx('A',[rA,0,0,0,0,0]),...rx('B',[rB,0,0,0,0,0]),chk('Applied pressure strain',elem+'pressureStrain',strain,'mm/mm',1e-10),chk('Closed end membrane force',elem+'pressure.stress.closedEndForceN',p.force,'N',1e-4),...['inner','outer'].flatMap(side=>Object.entries(p[side]).map(([k,v])=>chk(side+' '+k,elem+'pressure.stress.'+side+'.'+k,v,'MPa'))),chk('Combined cylinder von Mises',elem+'pressureCombinedPeak.result.governing.vonMisesMPa',vm,'MPa')];
 if(terminal)checks.push(chk('Actual cap force',frame+'pressureThrusts.0.forceN.0',thrust,'N',1e-4));
 return make(id,'Pressure — '+mode+(anchor?' restrained':''),geometry(anchor),s,[bench(s)],[],checks,{pi,po,mode,anchor,terminal,p,strain,u,mechanical,axial,vm});
}
function momentCase(id,category,w,allowable){
 const s=settings(w,{codeEdition:edition}),c=bench(s,{category,...(category==='OCCASIONAL'?{occasionalIncludesSustained:true}:{})});
 const root=[-w[0],-w[1],-w[2],-w[3],-w[4]+L*w[2],-w[5]-L*w[1]],stress=Math.hypot(Math.abs(w[0])/A+Math.hypot(w[4],w[5])/Z,w[3]/Z);
 return make(id,category+' signed axial, bending and torsion',geometry(),s,[c],[],[...rx('A',root),chk('Code equation stress',member+'codeStress.stressMPa',stress,'MPa'),chk('Explicit allowable',member+'codeStress.allowableMPa',allowable,'MPa'),chk('Code equation utilization',member+'codeStress.ratio',stress/allowable,'ratio')],{w,root,stress,allowable,source});
}
function rangeCase(){
 const cold=settings(zero(),{codeEdition:edition,nodeOverrides:{B:{movement:{x:-.5}}}}),hot=settings(zero(),{codeEdition:edition,nodeOverrides:{B:{movement:{x:.5}}}}),stress=E/L;
 const from={id:'COLD',category:'OPERATING',settingsBasis:'RESOLVED',settings:cold},to=bench(hot),range={id:'RANGE',from:'COLD',to:'BENCH',displacementOnly:true};
 const checks=[...rx('A',[-E*A*.5/L,0,0,0,0,0]),...rx('B',[E*A*.5/L,0,0,0,0,0]),...disp('B',[.5,0,0,0,0,0]),chk('Signed displacement range stress','results.ranges.RANGE.members.P.codeStress.stressMPa',stress,'MPa'),chk('Range allowable','results.ranges.RANGE.members.P.codeStress.allowableMPa',150,'MPa'),chk('Range ratio','results.ranges.RANGE.members.P.codeStress.ratio',stress/150,'ratio')];
 return make('SB-22A','Signed cold to hot imposed displacement range',geometry(true),hot,[from,to],[range],checks,{cold:-.5,hot:.5,stress,allowable:150,source});
}
function designCase(){
 const s=settings(zero(),{codeEdition:edition,pressureMPa:2,pressure:{internalMPa:2,axialBasis:'CLOSED_END_EXTENSION'},pressureAxialBasis:undefined});
 const design={allowableMPa:100,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:1,millTolerancePct:12.5,source},required=(2*D/(2*(100+2*.4))+1)/.875;
 return make('SB-23C','Straight pipe pressure thickness equation',geometry(),s,[bench(s,{category:'SUSTAINED',pressureDesign:design})],[],[chk('Required nominal thickness',member+'pressureDesign.requiredNominalMm',required,'mm'),chk('Pressure thickness utilization',member+'pressureDesign.utilization',required/t,'ratio')],{design,required,source});
}
export function nozzleReference(w,point,axes,allowables,method){
 const shifted=add(w.momentNmm,cross(sub(w.pointMm,point),w.forceN)),local=[...axes.map(v=>dot(v,w.forceN)),...axes.map(v=>dot(v,shifted))];
 const ratios=local.map((v,i)=>Math.abs(v)/(typeof allowables[localKeys[i]]==='number'?allowables[localKeys[i]]:allowables[localKeys[i]][v<0?'negative':'positive']));
 return {shifted,local,ratios,ratio:method==='srss'?Math.hypot(...ratios):method==='linear'?ratios.reduce((s,v)=>s+v,0):Math.max(...ratios)};
}
function nozzleCase(id,method){
 const w=[1000,-300,600,100000,200000,-400000],point=[100,-50,75],axes=[[.6,.8,0],[-.8,.6,0],[0,0,1]],allowables={F_r:{positive:3000,negative:2000},F_l:4000,F_c:2500,M_r:2000000,M_l:2500000,M_c:3000000};
 const rootMoment=add(w.slice(3),cross([L,0,0],w.slice(0,3))),global={pointMm:[0,0,0],forceN:w.slice(0,3),momentNmm:rootMoment},h=nozzleReference(global,point,axes,allowables,method);
 const definition={id:'NOZZLE',nodeId:'A',pointMm:point,orientation:{radial:axes[0],longitudinal:axes[1]},allowables,interactionMethod:method,allowableSource:source,combinations:[{id:'BENCH',terms:[{caseId:'BENCH',factor:1}]}]};
 const s=settings(w,{nozzleDefinitions:[definition]}),p='results.equipment.rows.0.';
 const checks=[...rx('A',mul([...global.forceN,...global.momentNmm],-1)),...h.local.map((v,i)=>chk(localKeys[i],p+'local.'+localKeys[i],v,i<3?'N':'N mm',1e-4)),...h.ratios.map((v,i)=>chk(localKeys[i]+' ratio',p+'vendor.ratios.'+localKeys[i],v,'ratio')),chk('Vendor interaction',p+'vendor.ratio',h.ratio,'ratio')];
 return make(id,'Nozzle signed local load — '+method,geometry(),s,[bench(s)],[],checks,{w,point,axes,allowables,method,global,...h});
}
export const professionalPressureCases=[
 pressureCase('SB-21A','CLOSED_END_EXTENSION',2),pressureCase('SB-21B','OPEN_END',2),pressureCase('SB-21C','AXIAL_INCLUDED_IN_FRAME',2,0,false,true),pressureCase('SB-21D','CLOSED_END_EXTENSION',2,0,true),
 rangeCase(),momentCase('SB-22B','OCCASIONAL',[1500,0,0,150000,0,-200000],120),
 momentCase('SB-23A','SUSTAINED',[1000,0,0,100000,0,150000],100),momentCase('SB-23B','OCCASIONAL',[-1200,0,0,-180000,0,-220000],120),designCase(),
 nozzleCase('SB-24A','max'),nozzleCase('SB-24B','srss'),nozzleCase('SB-24C','linear')
];
export function pressureComparison(b,actual){return b.checks.map(c=>{const v=c.path.split('.').reduce((x,k)=>x?.[k],actual);return {...c,actual:v,passed:Number.isFinite(v)&&Math.abs(v-c.expected)<=Math.max(c.absTol,Math.abs(c.expected)*c.relTol)};});}
// Equipment project reference: source curve is a declared analytical fixture, NOT B16.5 rating data.
export function equipmentScreenReference({forceN,momentNmm,gasketMm,designMPa,ratingPsi,FM,shell}){
 const N=4.4482216152605,mm=25.4,psi=.006894757293168,Fr=forceN[0]/N,Ml=momentNmm[1]/(N*mm),Mc=momentNmm[2]/(N*mm),Gd=gasketMm/mm,Pd=designMPa/psi;
 const eq=4*Math.abs(Fr)*Gd+16*Math.hypot(Ml,Mc),capacity=Math.PI*Gd**3*(ratingPsi-Pd+FM*ratingPsi),external=eq/(Math.PI*Gd**3);
 const R=shell.radiusMm/mm,T=shell.wallMm/mm,r=shell.nozzleRadiusMm/mm,f=shell.designStressMPa/psi,K=(r*T)**2*f/Math.sqrt(R*T),c=shell.coefficients;
 const mist=(c.radial*r*Math.abs(Fr)+c.longitudinal*Math.abs(Ml)+c.circumferential*Math.sqrt(r/c.referenceRadiusIn)*Math.abs(Mc))/(Math.PI*K);
 return {eq,capacity,external,total:Pd+external,ratio:capacity>0?eq/capacity:null,mist};
}
const shell={radiusMm:1000,wallMm:20,nozzleRadiusMm:100,designStressMPa:120,coefficients:{radial:3,longitudinal:1.5,circumferential:1.15,referenceRadiusIn:10}};
const ratingTable={curve:[[70,300],[200,200]],source:'Analytical interpolation fixture; not ASME rating values'};
export const professionalEquipmentCases=[['SB-25A',135,1,1],['SB-25B',200,1.5,0],['SB-25C',70,2.5,1]].map(([id,temp,designMPa,FM])=>{
 const forceN=[1000,-300,600],momentNmm=[100000,200000,-400000],ratingPsi=300+(200-300)*(temp-70)/130,gasketMm=200,hand=equipmentScreenReference({forceN,momentNmm,gasketMm,designMPa,ratingPsi,FM,shell});
 const flange={class:'150',materialGroup:'ANALYTICAL',temperatureF:temp,gasketDiameterMm:gasketMm,designPressureMPa:designMPa,F_M:FM,axialCoefficient:4,momentCoefficient:16};
 const conn={id:'N',pointMm:[0,0,0],orientation:{radial:[1,0,0],longitudinal:[0,1,0]},allowables:Object.fromEntries(localKeys.map((k,i)=>[k,i<3?10000:10000000])),allowableSource:source,interactionMethod:'max',shell,flange,combinations:[{id:'BENCH',terms:[{factor:1,wrench:{pointMm:[0,0,0],forceN,momentNmm}}]}]};
 const p='results.connections.N.records.BENCH.',checks=[chk('Interpolated rating',p+'flangeBasis.ratingPsi',ratingPsi,'psi'),chk('Equivalent load',p+'flange.equivalentLoad',hand.eq,'lbf in'),chk('Capacity',p+'flange.allowableCapacity',hand.capacity,'lbf in'),chk('External equivalent pressure',p+'flange.externalEquivalentPsi',hand.external,'psi'),chk('Total equivalent pressure',p+'flange.totalEquivalentPsi',hand.total,'psi'),chk('Legacy ratio',p+'flange.ratio',hand.ratio,'ratio'),chk('MIST shell interaction',p+'mist.interactionRatio',hand.mist,'ratio')].filter(c=>c.expected!==null);
 return {id,title:'Flange rating interpolation and equivalent-pressure screen',input:{geometry:{nodes:[],segments:[]},project:{requireAllowableSource:true,connections:[conn]},assets:{flangeRatingTables:{ANALYTICAL:{'150#':ratingTable}}}},hand:{...hand,ratingPsi,temp,designMPa,FM,forceN,momentNmm,gasketMm,shell,source:ratingTable.source},checks};
});
