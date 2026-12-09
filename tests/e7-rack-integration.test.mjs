import test from 'node:test';
import assert from 'node:assert/strict';
import {industrialSample} from '../pipetools/js/network3d/industrialSamples.js';
import {rackJobInput} from '../pipetools/js/common/workspaceExecution.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {solveSectionStructural3d} from '../pipetools/js/sectionDesigner/structuralFrameView.js';
import {rackResultProjection,rackExportData,renderRackResults} from '../pipetools/js/common/rackResultsView.js';
import {rackNetworkInput} from '../pipetools/js/network3d/rackNetworkPanel.js';
import {solveRackCaseSet} from '../src/engine/rack/rackCases.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)),a+' != '+b);
function fixture(){
 const p=industrialSample('rack','rack-reference'),base=p.settings.candidateNetwork.frameSettings;
 const lines=['L1','L2'].map((id,i)=>{const nodes=p.geometry.nodes.filter(n=>n.meta.lineId===id),segments=p.geometry.segments.filter(s=>s.id.startsWith(id));return {id,sizeNps:i?6:8,schedule:'40',odMm:segments[0].diameter,wallMm:segments[0].thickness,material:'Analytical benchmark',loopOverrides:{H_ft:0,W_ft:4},physicalRoute:{schema:'rack-physical-route/v1',geometry:{unit:'mm',nodes,segments},settings:{...base,nozzleDefinitions:[]}}};});
 return {lines,selectedLineId:'L1',globalSettings:{frameSettings:{...base,nozzleDefinitions:[]},bays:[{id:'B1',spanFt:6000/304.8},{id:'B2',spanFt:6000/304.8}],rackCases:[{id:'FILLED',category:'SUSTAINED',settings:{fluidDensityKgM3:1000}},{id:'UP',category:'OPERATING',settings:{accelerationMmS2:[0,0,9806.65]}}]},structuralSettings:{numTiers:1,rackSpacingMargin:75}};
}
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
