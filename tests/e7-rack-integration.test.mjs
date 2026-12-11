import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './e7-rack-fixture.mjs';
import {rackJobInput} from '../pipetools/js/common/workspaceExecution.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {solveSectionStructural3d} from '../pipetools/js/sectionDesigner/structuralFrameView.js';
import {rackResultProjection,rackExportData,renderRackResults} from '../pipetools/js/common/rackResultsView.js';
import {rackNetworkInput} from '../pipetools/js/network3d/rackNetworkPanel.js';
import {solveRackCaseSet} from '../src/engine/rack/rackCases.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)),a+' != '+b);

test('E7-R3 actual two-line two-bay rack: 15 signed six-component group oracles and view parity',()=>{
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]},a=solveSectionStructural3d(sd,assets),b=runNetworkSolverJob(rackJobInput(sd,assets)),p=rackResultProjection(b);
 assert.deepEqual(p,rackResultProjection(a));assert.equal(p.rows.length,15);assert.equal(p.cases.length,4);
 for(const [caseId,fluid,sign] of [['BASE',0,1],['FILLED',1000,1],['UP',0,-1]]){
  const q=sd.lines.map(l=>{const s=l.physicalRoute.geometry.segments[0],d=s.diameter,t=s.thickness;return sign*9.80665*(Math.PI*t*(d-t)*7850+Math.PI*(d-2*t)**2/4*fluid)*1e-9;});
  const rows=p.rows.filter(r=>r.caseId===caseId);assert.equal(rows.length,5);
  for(const r of rows){const k=Number(r.groupId.split('-').at(-1)),end=k===0||k===4,L=3000,f=end?.5:1;
   near(r.forceN[0],0);near(r.forceN[1],0);near(r.forceN[2],-(q[0]+q[1])*L*f);
   near(r.momentNmm[0],-900*q[1]*L*f);near(r.momentNmm[1],end?(k===0?1:-1)*(q[0]+q[1])*L*L/12:0);near(r.momentNmm[2],0);
   assert.equal(r.contributors,2);
  }
 }
 assert.ok(p.clearances[0].minimumClearanceMm>0);near(p.clearances[0].states.static.clearanceMm,900-(219.1+168.3)/2);
 assert.ok(p.caseClearances.every(c=>Number.isFinite(c.minimumClearanceMm)));
 assert.equal(p.extrema.length,5);assert.ok(p.extrema.every(g=>g.axes.Fz.min.value<0&&g.axes.Fz.max.value>0));
 for(const k of ['schedule','extrema','json'])assert.deepEqual(rackExportData(a,k),rackExportData(b,k));
 assert.ok(renderRackResults(b).includes('Whole rack engineering results'));
 console.log('E7_R3_GROUP_ORACLE '+JSON.stringify({cases:3,groups:15,signedComponents:90,clearance:p.clearances[0].states.static.clearanceMm}));
});
test('E7-R3 missing line is not silently complete in named cases',()=>{const sd=fixture(),geometry=sd.lines[0].physicalRoute.geometry,base=sd.globalSettings.frameSettings,r=solveRackCaseSet({L1:geometry},base,sd.globalSettings.rackCases,{project:sd,expectedLineIds:['L1','L2']});for(const c of Object.values(r.cases)){assert.ok(c.failedLines.includes('L2'));assert.equal(c.resultMeaning.mass.state,'PARTIAL_KNOWN');assert.notEqual(c.status,'CALCULATED');}});
test('E7-R3 request identity is owner-based, not selected line or local Network override',()=>{const sd=fixture(),state={sectionDesigner:sd,network3d:{solverId:'auto'},pipeCatalogRows:[],flangeCatalogRows:[]},key=rackNetworkInput(state).key;state.network3d.solverId='piping-load-cases';sd.selectedLineId='L2';assert.equal(rackNetworkInput(state).key,key);sd.globalSettings.rackCases[0].settings.fluidDensityKgM3=0;assert.notEqual(rackNetworkInput(state).key,key);});
test('E7-R3 request identity changes with physical geometry, load, support and method',()=>{for(const change of [s=>s.lines[0].physicalRoute.geometry.nodes[1].y=5,s=>s.lines[0].physicalRoute.geometry.nodes[1].restraint='FREE',s=>s.globalSettings.frameSettings.staticAnalysisMethod='piping-load-cases',s=>s.globalSettings.frameSettings.accelerationMmS2=[0,0,0]]){const state={sectionDesigner:fixture(),pipeCatalogRows:[],flangeCatalogRows:[]},key=rackNetworkInput(state).key;change(state.sectionDesigner);assert.notEqual(rackNetworkInput(state).key,key);}});

test('E7-R4 shared rack controls preserve method, bays, stations, ranges and equipment inputs',async()=>{const {renderRackOwnerControls}=await import('../pipetools/js/common/rackOwnerControls.js'),sd=fixture();sd.globalSettings.rackRanges=[{id:'R',from:'BASE',to:'FILLED'}];const html=renderRackOwnerControls(sd,null,true);for(const token of ['data-rack-static-method','data-sd-bay-span','data-rack-end','data-rack-stations','data-rack-case-row','data-rack-range-row','data-rack-nozzles','data-rack-owner-controls open'])assert.ok(html.includes(token),token);});
test('E7-R4 shared stress map preserves true arc path, not a chord',async()=>{const {renderRackScene}=await import('../pipetools/js/common/rackScene.js'),{industrialSample}=await import('../pipetools/js/network3d/industrialSamples.js'),g=industrialSample('process','arc-reference').geometry;const html=renderRackScene({selectedLineId:'L'},{results:{geometries:{L:g}}},'network-rack-svg');assert.ok(html.includes('id="network-rack-svg"'));const paths=[...html.matchAll(/<polyline points="([^"]+)"/g)].map(m=>m[1].split(' '));assert.equal(paths.length,g.segments.length);assert.ok(paths.some(p=>p.length>2));assert.ok(!html.includes('NaN'));});

// Independent axial compatibility oracle, not a comparison of two solvers.
import {solveRackCompatibility,parseRackCoupling} from '../src/engine/rack/rackCompatibility.js';
const couplingSpec=(count,method,sign=1)=>{
 const specs={},expected=[];
 for(let i=0;i<count;i++){
  const id='P'+i,L=1000+100*i,D=100+10*i,t=5,E=200000,strain=sign*(.001+.0001*i),A=Math.PI*t*(D-t),k=E*A/L;
  const settings={staticAnalysisMethod:method,accelerationMmS2:[0,0,0],modulusMPa:E,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,thermalEnabled:true,caseThermalStrain:strain,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
  const geometry={unit:'mm',nodes:[{id:'A',x:0,y:i*300,z:0,restraint:'ANCHOR'},{id:'B',x:L,y:i*300,z:0,restraint:'ANCHOR',meta:{rackGroup:'G'}}],segments:[{id:'M',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:D,thickness:t,material:'Explicit',meta:{thermalStrain:strain}}]};
  specs[id]={geometry,baseSettings:settings,cases:[{id:'BASE',settings}]};expected.push({id,k,delta:strain*L});
 }
 return {specs,expected};
};
test('R03 D 18 analytical bundle configurations across both methods, signed thermal reactions',()=>{
 let comparisons=0;
 for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const count of [2,5,10])for(const sign of [-1,1])for(const Kr of [0,100000,10000000]){
  const {specs,expected}=couplingSpec(count,method,sign),out=solveRackCompatibility(specs,'BASE',[{groupId:'G',axis:'x',stiffnessNPerMm:Kr}]),r=out.record.rows[0];
  const u=expected.reduce((s,x)=>s+x.k*x.delta,0)/(Kr+expected.reduce((s,x)=>s+x.k,0));
  near(r.displacementMm,u);near(r.pipeOnRackForceN,Kr*u);near(r.groundReactionN,-Kr*u);near(r.residualN,0);
  for(const p of expected){near(out.frames[p.id].results.nodeResults.B.displacement[0],u);near(out.frames[p.id].results.nodeResults.B.reaction[0],p.k*(u-p.delta));}
  comparisons++;
 }
 assert.equal(comparisons,36);
});
test('R03 D cross-group compatibility and signed support settlement',()=>{
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const {specs,expected}=couplingSpec(2,method);for(const s of Object.values(specs))s.geometry.nodes[0].meta={rackGroup:'H'};
  const k1=120000,k2=230000,k=expected.reduce((v,x)=>v+x.k,0),p=expected.reduce((v,x)=>v+x.k*x.delta,0);
  const det=(k+k1)*(k+k2)-k*k,uH=-p*k2/det,uG=p*k1/det;
  const o=solveRackCompatibility(specs,'BASE',[{groupId:'H',axis:'x',stiffnessNPerMm:k1},{groupId:'G',axis:'x',stiffnessNPerMm:k2}]);
  near(o.record.rows[0].displacementMm,uH);near(o.record.rows[1].displacementMm,uG);near(o.record.rows[0].residualN,0);near(o.record.rows[1].residualN,0);
 }
});
test('R03 D rejects ambiguous coupling and preserves independent case output with explicit status',()=>{
 const {specs}=couplingSpec(2,'physical-flexibility-cases'),bad=[{groupId:'G',axis:'x',stiffnessNPerMm:1},{groupId:'G',axis:'x',stiffnessNPerMm:2}];assert.throws(()=>parseRackCoupling(bad),/Duplicate/);
 assert.throws(()=>solveRackCompatibility(specs,'BASE',[{groupId:'MISSING',axis:'x',stiffnessNPerMm:1}]),/no physical restrained connection/);
 const sd=fixture();sd.globalSettings.rackCouplingJson='[{"groupId":"MISSING","axis":"z","stiffnessNPerMm":10}]';
 const result=solveSectionStructural3d(sd,{pipeRows:[],flangeRows:[]});assert.equal(result.results.caseSet.coupling.BASE.status,'UNAVAILABLE');assert.notEqual(result.status,'CALCULATED');assert.ok(Object.keys(result.results.frameResults).length);assert.equal(rackResultProjection(result).coupling.BASE.basis,'INDEPENDENT_SCREEN_ONLY');
});
test('R03 D integrated whole rack changes actual solved support rows, named cases and exported compatibility',()=>{
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]};const baseline=solveSectionStructural3d(sd,assets),group=Object.keys(baseline.results.supportGroups)[2];assert.ok(group);
 sd.globalSettings.rackCouplingJson=JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000}]);
 const out=solveSectionStructural3d(sd,assets),records=out.results.caseSet.coupling;for(const id of ['BASE','FILLED','UP']){assert.notEqual(records[id].status,'UNAVAILABLE',JSON.stringify(records[id]));near(records[id].rows[0].residualN,0);}
 const row=records.BASE.rows[0];near(out.results.supportGroups[group].pipeOnRackForceN[2],row.pipeOnRackForceN);assert.notEqual(row.displacementMm,0);assert.notEqual(out.results.supportGroups[group].pipeOnRackForceN[2],baseline.results.supportGroups[group].pipeOnRackForceN[2]);
 assert.deepEqual(JSON.parse(rackExportData(out,'json').content).coupling,JSON.parse(JSON.stringify(records)));
});

import {routeOracle,solve3} from './r03-route-oracle.mjs';
test('R03 D2 ten signed spatial routes: independent unit-load compatibility',()=>{
 const paths=[[[1200,0,0],[1200,800,0]], [[-1200,0,0],[-1200,0,700]], [[0,900,0],[600,900,0],[600,1600,0]], [[900,0,0],[900,700,0],[200,700,0]], [[0,0,-1000],[800,0,-1000],[800,700,-1000]], [[-900,0,0],[-900,-700,0],[-900,-700,600]], [[700,0,0],[700,0,600],[1400,0,600]], [[0,-800,0],[0,-800,-900],[500,-800,-900]], [[0,800,0],[0,800,600],[0,200,600]], [[800,0,0],[800,-600,0],[800,-600,-700],[1400,-600,-700]]];
 let count=0;
 for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const [i,path] of paths.entries()){
  const specs={},oracle=[],K=Array.from({length:3},()=>[0,0,0]),rhs=[0,0,0],stiff=[10000,20000,30000];
  for(let j=0;j<2;j++){
   const points=[[0,0,0],...path].map(p=>p.map((v,k)=>v*(1+.1*j)+(k===1?300*j:0))),D=100+20*j,t=5,E=200000,G=80000,strain=(i%2?-1:1)*(.001+.0002*j),id='L'+j;
   const settings={staticAnalysisMethod:method,accelerationMmS2:[0,0,0],modulusMPa:E,shearModulusMPa:G,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,thermalEnabled:true,caseThermalStrain:strain,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
   const geometry={unit:'mm',nodes:points.map((p,k)=>({id:'N'+k,x:p[0],y:p[1],z:p[2],restraint:k===0?'ANCHOR':'FREE',meta:k===points.length-1?{rackGroup:'G',sketcherSupport:{restraint:{x:true,y:true,z:true}}}:{}})),segments:points.slice(1).map((_,k)=>({id:'M'+k,type:'PIPE',startNodeId:'N'+k,endNodeId:'N'+(k+1),diameter:D,thickness:t,material:'Explicit',meta:{}}))};
   specs[id]={geometry,baseSettings:settings,cases:[{id:'BASE',settings}]};
   const o=routeOracle(points,D,t,E,G,strain);oracle.push({id,end:'N'+(points.length-1),...o});
   for(let a=0;a<3;a++)for(let b=0;b<3;b++){K[a][b]+=o.K[a][b];rhs[a]+=o.K[a][b]*o.delta[b];}
  }
  for(let a=0;a<3;a++)K[a][a]+=stiff[a];
  const u=solve3(K,rhs),out=solveRackCompatibility(specs,'BASE',['x','y','z'].map((axis,k)=>({groupId:'G',axis,stiffnessNPerMm:stiff[k]})));
  for(let a=0;a<3;a++){near(out.record.rows[a].displacementMm,u[a]);near(out.record.rows[a].pipeOnRackForceN,stiff[a]*u[a]);near(out.record.rows[a].residualN,0);}
  for(const o of oracle){const r=out.frames[o.id].results.nodeResults[o.end].reaction;for(let a=0;a<3;a++)near(r[a],o.K[a].reduce((v,k,b)=>v+k*(u[b]-o.delta[b]),0));}
  count++;
 }
 assert.equal(count,20);console.log('R03_D2_XYZ PASS '+count);
});
test('R03 D2 mixed coupled/independent range and equipment are provisional, numerical arithmetic retained',()=>{
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]},base=solveSectionStructural3d(sd,assets),group=Object.keys(base.results.supportGroups)[2];sd.globalSettings.rackCouplingJson=JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000}]);
 const line=sd.lines[0],node=line.physicalRoute.geometry.nodes.find(n=>n.meta?.rackGroup===group);
 sd.globalSettings.rackCases.push({id:'CONFLICT',category:'OPERATING',lineOverrides:{[line.id]:{settings:{nodeOverrides:{[node.id]:{movement:{z:1}}}}}}});
 sd.globalSettings.rackRanges=[{id:'MIX',from:'BASE',to:'CONFLICT',displacementOnly:true}];
 sd.globalSettings.rackNozzlesJson=JSON.stringify([{id:'EQ',lineId:line.id,nodeId:node.id,combinations:[{id:'DELTA',terms:[{caseId:'BASE',factor:-1},{caseId:'CONFLICT',factor:1}]}]}]);
 const result=solveSectionStructural3d(sd,assets),d=result.results.caseSet.derived;
 assert.equal(result.results.caseSet.coupling.CONFLICT.basis,'INDEPENDENT_SCREEN_ONLY');
 const r=d.ranges.find(r=>r.lineId===line.id&&r.id==='MIX'),e=d.equipment.find(r=>r.id==='EQ');assert.equal(r.coupling.basis,'PROVISIONAL_ENDPOINT_ARITHMETIC');assert.equal(r.status,'PARTIAL');assert.ok(Object.values(r.members).every(m=>m.ratio===null));assert.equal(e.coupling.basis,'PROVISIONAL_ENDPOINT_ARITHMETIC');assert.ok(e.wrench);assert.equal(e.status,'PARTIAL');
 assert.equal(JSON.parse(rackExportData(result,'json').content).derived.ranges.find(x=>x.id==='MIX').coupling.basis,'PROVISIONAL_ENDPOINT_ARITHMETIC');
});

test('R03 27 actual 1000-member detailed rack output retains source state and signed export',()=>{
 const sd=fixture(),line=sd.lines[0],n=1000,L=100,settings={...line.physicalRoute.settings,staticAnalysisMethod:'physical-flexibility-cases',thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',accelerationMmS2:[0,0,0]};
 line.physicalRoute={...line.physicalRoute,settings,geometry:{unit:'mm',nodes:Array.from({length:n+1},(_,i)=>({id:'N'+i,x:L*i,y:0,z:0,restraint:i===0?'ANCHOR':'FREE',meta:i===0?{rackGroup:'ROOT'}:i===n?{loads:{x:1000}}:{}})),segments:Array.from({length:n},(_,i)=>({id:'P'+i,startNodeId:'N'+i,endNodeId:'N'+(i+1),type:'PIPE',diameter:100,thickness:5,material:'Explicit',meta:{}}))}};
 sd.lines=[line];sd.globalSettings.frameSettings=settings;sd.globalSettings.rackCases=[];const start=performance.now(),out=solveSectionStructural3d(sd,{pipeRows:[],flangeRows:[]}),solveMs=performance.now()-start;
 const t=performance.now(),p=rackResultProjection(out),exported=JSON.parse(rackExportData(out,'json').content),html=renderRackResults(out),projectionMs=performance.now()-t;
 assert.equal(p.derived.states.length,n);assert.equal(exported.derived.states.length,n);assert.equal(new Set(p.derived.states.map(s=>s.id)).size,n);assert.ok(p.derived.states.every(s=>s.recoveryCoverage.complete));near(exported.rows.find(r=>r.groupId==='ROOT').forceN[0],1000);assert.ok(html.includes('Physical operating / hydrotest states (1000)'));console.log('R03_RACK_DETAIL_SCALE '+JSON.stringify({members:n,solveMs,projectionMs,jsonBytes:Buffer.byteLength(JSON.stringify(exported)),htmlBytes:Buffer.byteLength(html)}));
});

test('EMP R2 explicit structural cross stiffness redistributes reactions between distinct pipe ports',()=>{
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const {specs,expected}=couplingSpec(2,method);specs.P1.geometry.nodes[1].meta.rackGroup='H';
  const [a,b]=expected,k1=2000,k2=3000,c=-1000,aa=a.k+k1,bb=b.k+k2,det=aa*bb-c*c;
  const f1=a.k*a.delta,f2=b.k*b.delta,u1=(bb*f1-c*f2)/det,u2=(aa*f2-c*f1)/det;
  const definitions=[{groupId:'G',axis:'x',stiffnessNPerMm:k1,crossStiffness:[{groupId:'H',axis:'x',stiffnessNPerMm:c}]},{groupId:'H',axis:'x',stiffnessNPerMm:k2}];
  const out=solveRackCompatibility(specs,'BASE',definitions),[r1,r2]=out.record.rows;
  near(r1.displacementMm,u1);near(r2.displacementMm,u2);near(r1.groundReactionN,-k1*u1-c*u2);near(r2.groundReactionN,-c*u1-k2*u2);near(r1.residualN,0);near(r2.residualN,0);
  assert.equal(out.record.rackStiffnessBasis,'EXPLICIT_CONDENSED_TRANSLATIONAL_MATRIX');
  assert.throws(()=>parseRackCoupling([{...definitions[0],crossStiffness:[{groupId:'H',axis:'x',stiffnessNPerMm:4000}]},definitions[1]]),/positive semidefinite/);
 }
});

test('EMP R2 cross-port stiffness across six bundle configurations and both kernels',()=>{
 for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const n of [2,5,10])for(const sign of [-1,1]){
  const {specs,expected}=couplingSpec(n,method,sign),a=[],b=[];
  for(const [i,p] of expected.entries()){const group=i%2?'H':'G';specs[p.id].geometry.nodes[1].meta.rackGroup=group;(i%2?b:a).push(p);}
  const sum=(list,fn)=>list.reduce((s,p)=>s+fn(p),0),ka=sum(a,p=>p.k)+2000,kb=sum(b,p=>p.k)+3000,c=-1000,fa=sum(a,p=>p.k*p.delta),fb=sum(b,p=>p.k*p.delta),det=ka*kb-c*c;
  const definitions=[{groupId:'G',axis:'x',stiffnessNPerMm:2000,crossStiffness:[{groupId:'H',axis:'x',stiffnessNPerMm:c}]},{groupId:'H',axis:'x',stiffnessNPerMm:3000}];
  const out=solveRackCompatibility(specs,'BASE',definitions);near(out.record.rows[0].displacementMm,(kb*fa-c*fb)/det);near(out.record.rows[1].displacementMm,(ka*fb-c*fa)/det);for(const r of out.record.rows)near(r.residualN,0);
 }
});

import {solveRackProjectKernel} from '../src/engine/rack/rackProject.js';
import {prepareRackStudy,evaluateRackCandidate} from '../pipetools/js/bundle/rackDesignStudy.js';
test('D29 C3 actual rack clearance coverage reaches decision, owner study and JSON export',()=>{
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]},seg=sd.lines[0].physicalRoute.geometry.segments[0];
 seg.type='FLANGE';seg.meta={...seg.meta,massKg:10,fluidMassKg:0,rigid:true};delete seg.meta.envelopeOdMm;delete seg.meta.flangeOdMm;
 const plan=prepareRackStudy(sd,{objective:'clearance',minClearance:75}),entry={id:'R1',patch:{lineIds:[],height:null,width:null,scale:null}},r=solveRackProjectKernel(sd,assets),p=rackResultProjection(r);
 assert.equal(p.clearances[0].states.static.coverage.state,'PARTIAL');assert.equal(p.clearances[0].coverage.state,'PARTIAL');
 assert.ok(evaluateRackCandidate(sd,assets,entry,plan).unknown.some(w=>w.includes('component envelope coverage incomplete')));
 const exported=JSON.parse(rackExportData(r,'json').content);assert.equal(exported.clearances[0].coverage.state,'PARTIAL');assert.match(renderRackResults(r),/incomplete coverage|Incomplete envelope coverage/);
 seg.meta.envelopeOdMm=2000;const known=solveRackProjectKernel(sd,assets).results.clearancePairs[0].states.static;assert.ok(known.clearanceMm<0);assert.equal(known.coverage.state,'COMPLETE_FOR_MODEL');
});

test('D29 C3 actual named rack cases preserve resolved clearance dimensions in both solver paths',()=>{
 const assets={pipeRows:[],flangeRows:[]};
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const sd=fixture();sd.globalSettings.frameSettings.staticAnalysisMethod=method;
  for(const line of sd.lines){line.physicalRoute.settings.staticAnalysisMethod=method;for(const s of line.physicalRoute.geometry.segments)s.meta={...s.meta,insulationMm:0};}
  const target=sd.lines[0].physicalRoute.geometry.segments[0];sd.globalSettings.rackCases=[{id:'THICK',category:'OPERATING',lineOverrides:{L1:{settings:{memberCaseOverrides:{[target.id]:{insulationMm:25}}}}}}];
  const out=solveRackProjectKernel(sd,assets),base=out.results.frameResults.L1.results.clearanceBasis[target.id],thick=out.results.caseSet.cases.THICK.frames.L1.results.clearanceBasis[target.id];
  assert.equal(base.insulationMm,0);assert.equal(thick.insulationMm,25);assert.ok(out.results.caseSet.cases.THICK.clearancePairs.length);
 }
});

import {summarizeCaseClearances} from '../src/engine/rack/rackCases.js';
test('D29 C1 actual rack clearance: 2/5/10 lines, three insulation states, both methods and missing expected line',()=>{
 const states=[['BARE',0],['INS20',20],['INS40',40]],cases=states.map(([id,insulationMm])=>({id,category:'OPERATING',settings:{insulationMm}}));
 for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const n of [2,5,10]){
  const geometries=Object.fromEntries(Array.from({length:n},(_,i)=>['L'+i,{unit:'mm',nodes:[{id:'A',x:0,y:200*i,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:200*i,z:0,restraint:'FREE'}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Explicit',meta:{}}]}]));
  const settings={staticAnalysisMethod:method,accelerationMmS2:[0,0,0],modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',insulationMm:0};
  const out=solveRackCaseSet(geometries,settings,cases);
  for(const [id,ins] of states){const pairs=out.cases[id].clearancePairs;assert.equal(pairs.length,n*(n-1)/2);for(const p of pairs){near(p.minimumClearanceMm,200*Math.abs(Number(p.a.slice(1))-Number(p.b.slice(1)))-100-2*ins);assert.equal(p.coverage.state,'COMPLETE_FOR_MODEL');}}
  assert.equal(out.clearanceEnvelope.length,n*(n-1)/2);assert.ok(out.clearanceEnvelope.every(p=>p.caseId==='INS40'&&p.caseCoverage.state==='COMPLETE_FOR_MODEL'));
  const missing=solveRackCaseSet(geometries,settings,cases,{expectedLineIds:[...Object.keys(geometries),'ABSENT']});
  const absent=missing.clearanceEnvelope.filter(p=>p.b==='ABSENT');assert.equal(absent.length,n);assert.ok(absent.every(p=>p.minimumClearanceMm===null&&p.caseCoverage.state==='UNAVAILABLE'&&p.caseCoverage.expected===3));
  const partial=summarizeCaseClearances([out.cases.BARE,{id:'MISSING',clearancePairs:[]}]);assert.ok(partial.every(p=>p.caseCoverage.state==='PARTIAL'&&p.caseCoverage.available===1));
 }
 console.log('D29_RACK_CLEARANCE_MATRIX 18 actual rack/state/method combinations');
});

// D34 uses the existing coupled solver with opposed thermal inputs.
test('D34 eighteen heterogeneous opposed-temperature shared-support configurations retain source and signed equilibrium',()=>{
 let comparisons=0;
 for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const count of [2,5,10])for(const Kr of [0,100000,10000000]){
  const {specs,expected}=couplingSpec(count,method);
  for(let i=1;i<count;i+=2){const p=expected[i],s=specs[p.id];p.delta=-p.delta;s.baseSettings.caseThermalStrain=-s.baseSettings.caseThermalStrain;s.geometry.segments[0].meta.thermalStrain=s.baseSettings.caseThermalStrain;}
  const source='Explicit analytical stiffness witness, not industrial steel data',sourceRevision='D34',out=solveRackCompatibility(specs,'BASE',[{groupId:'G',axis:'x',stiffnessNPerMm:Kr,source,sourceRevision}]),r=out.record.rows[0];
  const u=expected.reduce((sum,x)=>sum+x.k*x.delta,0)/(Kr+expected.reduce((sum,x)=>sum+x.k,0));
  near(r.displacementMm,u);near(r.pipeOnRackForceN,Kr*u);near(r.groundReactionN,-Kr*u);near(r.residualN,0);assert.equal(r.source,source);assert.equal(r.sourceRevision,sourceRevision);
  for(const p of expected){near(out.frames[p.id].results.nodeResults.B.displacement[0],u);near(out.frames[p.id].results.nodeResults.B.reaction[0],p.k*(u-p.delta));}
  comparisons++;
 }
 assert.equal(comparisons,18);
});

import {solveLinkedRackStatic} from '../pipetools/js/bundle/linkedRackStatic.js';
test('K2 linked rack follows actual coupled owner cases, retains explicit independent screen',()=>{
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]},base=solveSectionStructural3d(sd,assets),group=Object.keys(base.results.supportGroups)[2];
 sd.globalSettings.rackCouplingJson=JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000}]);
 const owner=solveSectionStructural3d(sd,assets);
 for(const line of sd.lines)for(const caseId of ['BASE','FILLED','UP']){
  const input=rackJobInput(sd,assets,true,caseId,line.id,'AUTO'),linked=runNetworkSolverJob({method:input.method,payload:input.payload,rows:input.rows});
  const actual=owner.results.caseSet.lineCalculations[line.id].results.cases[caseId];
  assert.equal(linked.id,line.id);assert.equal(linked.caseId,caseId);
  assert.deepEqual(linked.frame.results.nodeResults,actual.frame.results.nodeResults);
  assert.deepEqual(linked.calculation.effectiveSettings.rackCompatibilityMovements,actual.effectiveSettings.rackCompatibilityMovements);
  assert.equal(linked.resultBasis,rackEndpointBasis(owner.results.caseSet.coupling,[caseId]).basis);
 }
 const independent=solveLinkedRackStatic(sd,'BASE',assets,'INDEPENDENT');assert.equal(independent.resultBasis,'INDEPENDENT_SUPPORTS');assert.deepEqual(independent.frame.results.nodeResults,base.results.caseSet.lineCalculations[sd.selectedLineId].results.cases.BASE.frame.results.nodeResults);
});
test('K2 unavailable coupling is visibly provisional; no silent coupled label or stale case',()=>{
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]};sd.globalSettings.rackCouplingJson='[{"groupId":"MISSING","axis":"z","stiffnessNPerMm":10}]';
 const r=solveLinkedRackStatic(sd,'FILLED',assets,'AUTO');assert.ok(r.frame);assert.equal(r.calculation.status,'PARTIAL');assert.equal(r.resultBasis,'PROVISIONAL_ENDPOINT_ARITHMETIC');assert.equal(r.couplingRecords.FILLED.status,'UNAVAILABLE');
 const gone=solveLinkedRackStatic({...sd,selectedLineId:'REMOVED',requireSelectedLine:true},'FILLED',assets,'AUTO');assert.equal(gone.frame,null);
});
import {rackEndpointBasis} from '../src/engine/rack/caseProvenance.js';

import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {flexibilityRequestKey} from '../pipetools/js/network3d/flexibilityRequest.js';
test('K2 Network inherited rack result follows all owner lines, three cases and both methods',()=>{
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const sd=fixture(),assets={pipeRows:[],flangeRows:[]};
  sd.globalSettings.frameSettings.staticAnalysisMethod=method;
  const base=solveSectionStructural3d(sd,assets),group=Object.keys(base.results.supportGroups)[2];
  sd.globalSettings.rackCouplingJson=JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000}]);
  const owner=solveSectionStructural3d(sd,assets),state={sectionDesigner:sd,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',solverId:'inherit-rack-static',sourceRackCaseId:'BASE'},pipeCatalogRows:[],flangeCatalogRows:[]};
  for(const line of sd.lines){
   sd.selectedLineId=line.id;const input=prepareNetworkStaticInput(state);assert.ok(input.rackOwnerJob);const run=runNetworkForeground(state,input);assert.ok(run.result);
   for(const caseId of ['BASE','FILLED','UP'])assert.deepEqual(run.result.results.cases[caseId].frame.results.nodeResults,owner.results.caseSet.lineCalculations[line.id].results.cases[caseId].frame.results.nodeResults);
   assert.equal(run.rackResultBasis,rackEndpointBasis(owner.results.caseSet.coupling,['BASE']).basis);
  }
  const key=flexibilityRequestKey(prepareNetworkStaticInput(state));sd.lines[0].physicalRoute.geometry.nodes[1].y+=3;
  assert.notEqual(flexibilityRequestKey(prepareNetworkStaticInput(state)),key);
  state.network3d.rackResultBasis='INDEPENDENT';assert.equal(prepareNetworkStaticInput(state).rackOwnerJob,null);
 }
});
