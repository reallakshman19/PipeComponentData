import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialBundleState} from '../pipetools/js/bundle/bundleState.js';
import {solveSimplified} from '../pipetools/js/bundle/bundleMath.js';
import {createInitialSectionDesignerState} from '../pipetools/js/sectionDesigner/state.js';
import {solveSectionStructural3d} from '../pipetools/js/sectionDesigner/structuralFrameView.js';
import {solveLinkedRackStatic} from '../pipetools/js/bundle/linkedRackStatic.js';
import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {standaloneEngineeringRecord} from '../pipetools/js/bundle/standaloneEngineeringRecord.js';
import {displayedCaseSpec,displayedEngineeringProject} from '../pipetools/js/network3d/displayedProject.js';
import {openPortableProject} from '../pipetools/js/network3d/portableProject.js';
import {solveCommonCases,PHYSICAL_METHOD} from '../src/engine/flexibility/staticDispatch.js';
const E=200000,OD=114.3,t=6.02,L=2000,strain=.0012,A=Math.PI*t*(OD-t),F=E*A*strain;
const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b)),label+': '+a+' != '+b);
function fixture(end,method=PHYSICAL_METHOD){
 const state=createInitialBundleState({bundleUnits:'Imperial'});
 return {...state,units:'Imperial',simpHeader:{...state.simpHeader,nps:'4',sch:'40',temp:300,installTemp:70,sa:30000,mat:'Carbon Steel',staticAnalysisMethod:method,startRestraint:'ANCHOR',endRestraint:end,sectionRef:{id:'explicit-owner',nps:4,schedule:'40',odMm:OD,wallMm:t},materialProps:{E_psi:E/.006894757293168,expansionInPer100ft:strain*1200,warnings:[]}},simpSegments:[{id:'S',axis:'X',len:L/304.8}]};
}
function rackFor(solved,method=PHYSICAL_METHOD){
 const sd=createInitialSectionDesignerState(),settings={...solved.frameSettings,staticAnalysisMethod:method,catalogAuthority:'FROZEN',componentRows:[]},geometry=structuredClone(solved.geometry);
 const line={...sd.lines[0],id:'R',sizeNps:4,schedule:'40',odMm:OD,wallMm:t,material:'Carbon Steel',modulusPsi:E/.006894757293168,expansionInPer100ft:strain*1200,densityKgM3:7850,fluidDensityKgM3:0,insulationThk:0,physicalRoute:{schema:'rack-physical-route/v1',geometry,settings,revision:1}};
 return {...sd,lines:[line],selectedLineId:'R',globalSettings:{...sd.globalSettings,frameSettings:settings,bays:[{id:'B',spanFt:L/304.8}],rackCases:[],rackRanges:[]}};
}
for(const end of ['ANCHOR','FREE'])test('four actual consumer paths: '+end+' — 48 signed components',()=>{
 const b=fixture(end),s=solveSimplified(b);assert.ok(s.valid,s.error);const sd=rackFor(s),rack=solveSectionStructural3d(sd,{}),linked=solveLinkedRackStatic(sd,'BASE',{}),state={sectionDesigner:sd,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',sourceRackCaseId:'BASE',solverId:'inherit-rack-static'},pipeCatalogRows:[],flangeCatalogRows:[]},input=prepareNetworkStaticInput(state),net=runNetworkForeground(state,input).result;
 assert.equal(input.solverId,PHYSICAL_METHOD);assert.equal(net.methodId,'PHYSICAL_FORCE_FLEXIBILITY_CASES');
 const frames=[['Standalone',s.frame],['Section Designer',rack.results.frameResults.R],['Linked rack',linked.frame],['Network',net.results.cases.BASE.frame]];
 const expected=end==='ANCHOR'?[[F,0,0,0,0,0],[-F,0,0,0,0,0]]:[[0,0,0,0,0,0],[0,0,0,0,0,0]];
 for(const [name,frame] of frames){assert.equal(frame?.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D',name);assert.ok(frame.results?.nodeResults,name+': '+frame.warnings?.join('; '));for(const [i,id] of ['N0','N1'].entries())for(let j=0;j<6;j++)near(frame.results.nodeResults[id].reaction[j],expected[i][j],name+'/'+id+'/'+j);near(frame.results.nodeResults.N1.displacement[0],end==='ANCHOR'?0:L*strain,name+' motion');assert.equal(frame.results.physicalProject.nodes.length,2);assert.equal(frame.results.physicalProject.members.length,1);}
 const record=standaloneEngineeringRecord(b,s);assert.equal(record.output.reactions.length,end==='ANCHOR'?2:1);const spec=displayedCaseSpec(record.details,record.projectSpec),portable=displayedEngineeringProject({id:'PARITY',details:record.details,spec});assert.equal(openPortableProject(portable).solverId,PHYSICAL_METHOD);
 console.log('PHYSICAL_CONSUMER_PARITY '+JSON.stringify({end,consumers:4,signedComparisons:48,motionComparisons:4}));
});
test('invalid physical project remains unavailable and never invokes reference FEA',()=>{const s=solveSimplified(fixture('ANCHOR')),g=structuredClone(s.geometry);g.segments[0].diameter=null;g.segments[0].meta={};const r=solveCommonCases({geometry:g,baseSettings:{...s.frameSettings,staticAnalysisMethod:PHYSICAL_METHOD},cases:[{id:'BASE',category:'OPERATING'}]});const f=r.results.cases.BASE.frame;assert.equal(f.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D');assert.equal(f.status,'UNDEFINED');assert.equal(f.results.nodeResults,undefined);});
test('legacy method remains explicitly selectable and is not rewritten',()=>{const s=solveSimplified(fixture('ANCHOR','piping-load-cases'));assert.ok(s.valid,s.error);assert.notEqual(s.frame.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D');});

for(const method of ['auto',PHYSICAL_METHOD,'piping-load-cases'])for(const end of ['ANCHOR','FREE'])for(const route of ['straight','L'])test('R02-C1 four actual consumers '+method+'/'+end+'/'+route,()=>{
 const b=fixture(end,method);if(route==='L')b.simpSegments.push({id:'T',axis:'Y',len:L/304.8});
 const s=solveSimplified(b);assert.ok(s.valid,s.error);
 const sd=rackFor(s,method),rack=solveSectionStructural3d(sd,{}),linked=solveLinkedRackStatic(sd,'BASE',{}),state={sectionDesigner:sd,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',sourceRackCaseId:'BASE',solverId:'auto'},pipeCatalogRows:[],flangeCatalogRows:[]};
 const input=prepareNetworkStaticInput(state),network=runNetworkForeground(state,input).result,physical=method!=='piping-load-cases';
 assert.equal(input.analysisMethod.inherited,true);assert.equal(input.solverId,physical?PHYSICAL_METHOD:'piping-load-cases');
 const frames=[s.frame,rack.results.frameResults.R,linked.frame,network.results.cases.BASE.frame];
 for(const frame of frames){assert.ok(frame?.results?.nodeResults,frame?.warnings?.join('; '));assert.equal(frame.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D',physical);}
 console.log('R02_C1_CONSUMERS '+JSON.stringify({method,end,route,consumers:4,actual:input.solverId}));
});

// Stage41: exercise real source-selection action, exact linked job and shared owner.
import {bundleSourceMode,selectBundleLinkedSource,linkedRackProject} from '../pipetools/js/bundle/bundleSourceSelection.js';
import {rackJobInput,runWorkspace,releaseModuleWorkspaces} from '../pipetools/js/common/workspaceExecution.js';
test('Stage41 C1 linked selection preserves local route, complete source and explicit line ID',()=>{
 const local=fixture('FREE'),s=solveSimplified(local);assert.ok(s.valid,s.error);
 const sd=rackFor(s),other={...sd.lines[0],id:'OTHER',physicalRoute:structuredClone(sd.lines[0].physicalRoute)};
 sd.lines.unshift(other);sd.selectedLineId='OTHER';
 const selected=selectBundleLinkedSource(local,'R');
 assert.equal(bundleSourceMode('simp',sd.lines[1]),'LINKED');
 assert.equal(bundleSourceMode('loop',sd.lines[1]),'LINKED');
 assert.equal(bundleSourceMode('rack',{}),'SNAPSHOT');
 assert.equal(selected.simpSegments,local.simpSegments);assert.equal(selected.simpHeader,local.simpHeader);
 assert.equal(selected.activeSubTab,'screening2d');assert.equal(selected.screening2d.rackLineId,'R');
 const linked=solveLinkedRackStatic(linkedRackProject(sd,'R'),'BASE',{});
 assert.equal(linked.id,'R');assert.deepEqual(linked.geometry.segments,s.geometry.segments);
 near(linked.frame.results.nodeResults.N1.displacement[0],L*strain,'linked thermal motion');
 const input=rackJobInput(sd,{},true,'BASE','R');assert.equal(input.payload.project.selectedLineId,'R');
 assert.equal(input.payload.project.requireSelectedLine,true);
 const missing=solveLinkedRackStatic(linkedRackProject(sd,'MISSING'),'BASE',{});
 assert.equal(missing.id,'MISSING');assert.equal(missing.geometry,null);assert.equal(missing.frame,null);
});
test('Stage41 C2 whole rack cross-view cache reuses exact input then invalidates changed source',()=>{
 const local=fixture('ANCHOR'),s=solveSimplified(local);assert.ok(s.valid,s.error);
 const sd=rackFor(s);sd.ui={...sd.ui,centerTab:'structural3d'};
 const state={activeModule:'Section Designer',settings:{showAdvanced3d:true},sectionDesigner:sd,bundleState:{...local,activeSubTab:'rack',wholeRackView:true}};
 const input=rackJobInput(sd,{}),a=runWorkspace(state,'rack',input,{executionMode:'foreground'});
 assert.ok(a.result?.results?.frameResults?.R);assert.equal(a.reused,false);
 releaseModuleWorkspaces(state,'2D Bundle Calc');state.activeModule='2D Bundle Calc';
 const b=runWorkspace(state,'rack',rackJobInput(sd,{}),{executionMode:'foreground'});
 assert.equal(b.reused,true);assert.equal(a.result,b.result);
 sd.lines[0].physicalRoute.revision=2;
 const c=runWorkspace(state,'rack',rackJobInput(sd,{}),{executionMode:'foreground'});
 assert.equal(c.reused,false);assert.notEqual(c.result,b.result);
 releaseModuleWorkspaces(state,'Pipe Span');
 const d=runWorkspace(state,'rack',rackJobInput(sd,{}),{executionMode:'foreground'});assert.equal(d.reused,false);
});
test('Stage41 C3 missing allowable leaves actual signed mechanical results without invented pass',()=>{
 for(const method of [PHYSICAL_METHOD,'piping-load-cases']){
 const b=fixture('ANCHOR',method);b.simpHeader.sa=null;
 const s=solveSimplified(b);assert.ok(s.valid,s.error);assert.equal(s.pass,false);assert.match(s.status,/PARTIAL/);
 near(s.frame.results.nodeResults.N0.reaction[0],F,'unassessed reaction');
 assert.ok(s.warnings.some(w=>/allowable unavailable/i.test(w)));
 }
});

// Stage42 hand references are closed-form mechanics, independent of the solver output.
test('Stage42 C2 six thermal boundary states through both native static methods, three signed ranges',()=>{
 const cases=[['hot fixed','ANCHOR',strain,0],['cold fixed','ANCHOR',-strain,0],['zero fixed','ANCHOR',0,0],['hot free','FREE',strain,null],['cold free','FREE',-strain,null],['moved anchor','ANCHOR',strain,.7]];
 for(const method of [PHYSICAL_METHOD,'piping-load-cases']){
  const force={};
  for(const [name,end,eps,move] of cases){
   const b=fixture(end,method);b.simpHeader.materialProps={...b.simpHeader.materialProps,expansionInPer100ft:eps*1200};
   if(move!==null&&move!==0)b.simpHeader.endMoveXMm=move;
   const s=solveSimplified(b);assert.ok(s.valid,name+': '+s.error);
   const expected=end==='FREE'?0:E*A*(eps-move/L),expectedU=end==='FREE'?eps*L:move;
   const a=s.frame.results.nodeResults.N0,z=s.frame.results.nodeResults.N1;
   near(a.reaction[0],expected,method+' '+name+' root Fx');
   near(z.reaction[0],-expected,method+' '+name+' end Fx');
   near(z.displacement[0],expectedU,method+' '+name+' motion');
   force[name]=a.reaction[0];
  }
  for(const [hi,lo,expected] of [['hot fixed','cold fixed',2*F],['hot fixed','zero fixed',F],['hot free','cold free',0]])near(force[hi]-force[lo],expected,method+' '+hi+' minus '+lo);
  console.log('STAGE42_THERMAL_WITNESS '+JSON.stringify({method,states:cases.length,signedRanges:3,force}));
 }
});
