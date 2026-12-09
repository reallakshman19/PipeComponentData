import test from 'node:test';
import assert from 'node:assert/strict';
import {industrialSample,industrialSampleIds} from '../pipetools/js/network3d/industrialSamples.js';
import {openPortableProject,capturePortableProject,portableExport} from '../pipetools/js/network3d/portableProject.js';
import {switchRouteSource,routeIssues} from '../pipetools/js/network3d/geometryEditor.js';
import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
const near=(a,b,tol=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
for(const id of industrialSampleIds)test('E7 editable '+id+' six native cases and JSON replay',()=>{
 const p=industrialSample(id,'test-'+id),n=openPortableProject(JSON.stringify(p)),state={network3d:n,pipeCatalogRows:[],flangeCatalogRows:[]};
 assert.deepEqual(routeIssues(n.editableGeometry),[]);assert.equal(n.projectCaseSpec.cases.length,6);
 const input=prepareNetworkStaticInput(state);assert.equal(input.solverId,'physical-flexibility-cases');
 const r=runNetworkForeground(state,input).result;
 for(const c of n.projectCaseSpec.cases){const solved=r.results.cases[c.id],f=solved?.frame;assert.ok(f?.results?.nodeResults,id+'/'+c.id+': '+JSON.stringify(f?.warnings));assert.equal(f.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D');}
 const cold=r.results.cases.DRY.frame,filled=r.results.cases.FILLED.frame;assert.ok(filled.results.totalMassKg>cold.results.totalMassKg);
 const replay=openPortableProject(JSON.stringify(portableExport(n)));assert.deepEqual(replay.projectCaseSpec,n.projectCaseSpec);assert.deepEqual(replay.editableGeometry,n.editableGeometry);
 if(id==='process'){const valve=cold.results.inputRecords.VALVE;near(valve.mass.totalKg,120);near(valve.loads.pointLoads[0].forceN[2],-1176.798);near(valve.loads.pointLoads[0].momentNmm[0],-176519.7);near(cold.results.inputRecords.ARC.lengthMm,500*Math.PI/2);const caps=r.results.cases.PRESSURE.frame.results.pressureActions;assert.equal(caps.length,3);near(caps.find(x=>x.id==='CAP-0').forceN[0],-2*Math.PI*(219.1-2*8.18)**2/4);}
 if(id==='loop'){const j=cold.results.junctionResults.J1;near(j.localWrench[3],0);}
 if(id==='rack'){assert.equal(new Set(n.editableGeometry.nodes.map(x=>x.meta.rackGroup)).size,5);assert.equal(n.editableGeometry.nodes.length,10);}
});
for(const owner of ['auto','physical-flexibility-cases','piping-load-cases'])for(const request of ['inherit-rack-static','auto','physical-flexibility-cases','piping-load-cases'])test('E7 capture actual method '+owner+'/'+request,()=>{
 const p=industrialSample('rack','fixture'),n=openPortableProject(p),base={...n.frameSettings,staticAnalysisMethod:owner};
 const copy=capturePortableProject({id:'copy',name:'copy',geometry:n.editableGeometry,settings:base,caseSpec:{...n.projectCaseSpec,baseSettings:base},n3:{solverId:request},linked:true});
 const reopened=openPortableProject(copy),expected=['auto','inherit-rack-static'].includes(request)?owner==='auto'?'physical-flexibility-cases':owner:request;
 assert.equal(reopened.solverId,expected);assert.equal(reopened.frameSettings.staticAnalysisMethod,expected);assert.equal(copy.source.requestedMethod,request);assert.equal(copy.source.actualMethod,expected);
});
test('E7 new source cannot inherit prior material, pressure, catalog or nodal overrides',()=>{
 const old={sourceMode:'editableRoute',frameSettings:{densityKgM3:123,pressureMPa:99,nodeOverrides:{A:{massKg:100}}},projectCatalogRows:[{id:'old'}]};
 const next=switchRouteSource(old,'orthogonal3d');assert.equal(next.frameSettings.densityKgM3,undefined);assert.equal(next.frameSettings.pressureMPa,undefined);assert.deepEqual(next.frameSettings.nodeOverrides,{});assert.equal(next.projectCatalogRows,undefined);
 const restored=switchRouteSource({...old,...next},'editableRoute');assert.deepEqual(restored.frameSettings,old.frameSettings);assert.deepEqual(restored.projectCatalogRows,old.projectCatalogRows);
});
