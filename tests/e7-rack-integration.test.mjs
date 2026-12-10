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
