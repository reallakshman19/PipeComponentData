import test from 'node:test';
import assert from 'node:assert/strict';
import {rackLineCaseSpec} from '../src/engine/rack/caseSelection.js';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {supportCaseRecords,springCaseStudy} from '../src/engine/frame/supportEngineering.js';
import {reactionSchedule} from '../src/engine/frame/staticResults.js';
import {displayedEngineeringProject,displayedCaseSpec} from '../pipetools/js/network3d/displayedProject.js';
import {openPortableProject} from '../pipetools/js/network3d/portableProject.js';
import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {sharedProjectReview} from '../pipetools/js/project/sharedProjectReview.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const node=(id,x,y=0,z=0,extra={})=>({id,x,y,z,restraint:id==='A'?'ANCHOR':'FREE',...extra});
const member=(id,a,b,extra={})=>({id,startNodeId:a,endNodeId:b,type:'PIPE',diameter:100,thickness:5,material:'Carbon Steel',...extra,meta:{modulusMPa:200000,explicitModulusOverride:true,thermalStrain:0,explicitStrainOverride:true,fluidDensityKgM3:0,densityKgM3:7850,...extra.meta}});
const settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalEnabled:false,componentRows:[]};
const geometry={unit:'mm',nodes:[node('A',0),node('B',1000)],segments:[member('P','A','B')]};
const term=(value)=>({nodeId:'B',dof:'x',mode:'ADD',value});
test('E01 C1 rack resolved load ownership adds each base, global and line term exactly once',()=>{
 const project={globalSettings:{frameSettings:{...settings,nodeLoadTerms:[term(100)]},rackCases:[{id:'OPE',settings:{nodeLoadTerms:[term(30)]},lineOverrides:{L:{settings:{nodeLoadTerms:[term(20)]}}}}]}};
 const before=JSON.stringify(project),spec=rackLineCaseSpec(project,'L',geometry),r=solvePipingLoadCasesKernel(spec);
 near(r.results.cases.BASE.frame.results.nodeResults.A.reaction[0],-100);near(r.results.cases.OPE.frame.results.nodeResults.A.reaction[0],-150);assert.equal(JSON.stringify(project),before);
});
test('E01 C2 mixed physical topology and signed load survive editable project capture and both review workspaces',()=>{
 const g={unit:'mm',nodes:[node('A',0),node('B',1000),node('C',1200,200),node('D',1200,800),node('E',1200,1000),node('F',1200,800,500)],segments:[member('P','A','B'),member('EL','B','C',{type:'ELBOW',meta:{arc:{centerMm:[1000,200,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1}}),member('R','C','D',{type:'REDUCER',meta:{outletOdMm:80,outletWallMm:4}}),member('V','D','E',{type:'VALVE',meta:{rigid:true,massKg:30,fluidMassKg:0}}),member('BR','D','F')]};
 const spec={geometry:g,baseSettings:{...settings,nodeLoadTerms:[{nodeId:'F',dof:'z',mode:'ADD',value:-1000}]},cases:[{id:'C',settings:{}},{id:'H',settings:{nodeOverrides:{E:{loads:{x:500}}}}}],ranges:[]},r=solvePipingLoadCasesKernel(spec);
 const details={geometry:g,workspace:'PIPE_RACK',sourceId:'L',selectedCaseId:'H',result:r},p=displayedEngineeringProject({id:'P-MIXED',details,spec:displayedCaseSpec(details,spec)}),state={settings:{showAdvanced3d:true},network3d:openPortableProject(JSON.stringify(p))};
 const input=prepareNetworkStaticInput(state),replay=runNetworkForeground(state,input).result;assert.ok(replay?.results?.cases?.H?.frame);
 for(const id of ['C','H']){const a=r.results.cases[id].frame,b=replay.results.cases[id].frame;near(b.results.totalMassKg,a.results.totalMassKg);a.results.nodeResults.A.reaction.forEach((v,i)=>near(b.results.nodeResults.A.reaction[i],v));near(b.results.nodeResults.A.reaction[2],1000);}
 const before=JSON.stringify(state.network3d.portableProject);
 for(const workspace of ['RACK_SHARED_PROJECT','BUNDLE_SHARED_PROJECT']){const review=sharedProjectReview(state,{},workspace);assert.equal(review.details.sourceId,p.id);assert.equal(review.details.projectRevision,p.revision);assert.deepEqual(review.output.reactions,replay.results.reactionSchedule);}
 assert.equal(JSON.stringify(state.network3d.portableProject),before);assert.equal(p.geometry.segments.length,5);
});
test('E03 C3 spring rate and travel from two actual elastic equilibria match independent beam solution',()=>{
 const k=100,L=1000,I=Math.PI*(100**4-90**4)/64,beamK=3*200000*I/L**3,frames={};
 for(const [id,F] of [['COLD',-1000],['HOT',-1200]])frames[id]=solveSpatialFrameKernel(geometry,{...settings,nodeOverrides:{B:{springs:{z:k},loads:{z:F}}}});
 const rows=supportCaseRecords(geometry,frames),r=springCaseStudy(rows,{nodeId:'B',dof:'z',coldCaseId:'COLD',hotCaseId:'HOT',designHotLoad:1000,allowableVariabilityPct:25});
 near(r.coldLoad,-1000*k/(beamK+k));near(r.hotLoad,-1200*k/(beamK+k));near(r.travel,-200/(beamK+k));near(r.variabilityPct,100/6);near(r.maximumRateAtSpecifiedTravel,250/Math.abs(r.travel));assert.equal(r.status,'CALCULATED');
});
test('E01 C4 artificial thermal datum survives capture and is never exported as a physical support',()=>{
 const g={...geometry,nodes:[{...geometry.nodes[0],meta:{analysisDatum:true}},geometry.nodes[1]]},f=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{x:1000}}}});
 assert.equal(f.status,'PARTIAL');assert.ok(f.warnings.some(w=>w.includes('nonzero datum reaction')));assert.equal(reactionSchedule(g,{A:f}).length,0);assert.equal(supportCaseRecords(g,{A:f}).length,0);
 const details={geometry:g,workspace:'STANDALONE_SIMPLIFIED',selectedCaseId:'THERMAL',result:f,inputs:{frameSettings:settings,datumIds:['A']}},p=displayedEngineeringProject({id:'DATUM',details,spec:displayedCaseSpec(details)});
 assert.equal(p.geometry.nodes[0].meta.analysisDatum,true);assert.deepEqual(p.source.datumIds,['A']);
});
test('E01 G1 captured cases preserve case-specific source rows and explicit zero without adding terms twice',()=>{
 const rows=[{id:'PIPE-A'}],other=[{id:'PIPE-B'}],spec={baseSettings:{...settings,componentRows:rows},cases:[{id:'A',settingsBasis:'RESOLVED',settings:{componentRows:other,caseMechanicalFactor:0,nodeLoadTerms:[term(1)]}}],ranges:[]},details={geometry,workspace:'NETWORK_3D',selectedCaseId:'A'};
 const p=displayedEngineeringProject({id:'ROWS',details,spec}),n=openPortableProject(p);assert.deepEqual(n.projectCatalogRows,rows);assert.deepEqual(n.projectCaseSpec.cases[0].settings.componentRows,other);assert.equal(n.projectCaseSpec.cases[0].settings.caseMechanicalFactor,0);assert.equal(n.projectCaseSpec.cases[0].settings.nodeLoadTerms.length,1);
});
test('E03 G2 spring zero hot load and sign reversal stay explicit; actual support family follows solved DOFs',()=>{
 const frames={};for(const [id,F] of [['NEG',-100],['POS',100],['ZERO',0]])frames[id]=solveSpatialFrameKernel(geometry,{...settings,nodeOverrides:{B:{springs:{z:50},loads:{z:F}}}});
 const rows=supportCaseRecords(geometry,frames),r=springCaseStudy(rows,{nodeId:'B',dof:'z',coldCaseId:'NEG',hotCaseId:'POS'});assert.equal(r.status,'PARTIAL');assert.ok(r.warnings.some(w=>w.includes('reverses')));assert.equal(springCaseStudy(rows,{nodeId:'B',dof:'z',coldCaseId:'NEG',hotCaseId:'ZERO'}).variabilityPct,null);assert.ok(rows.find(r=>r.nodeId==='A').families.includes('ANCHOR'));assert.ok(rows.find(r=>r.nodeId==='B').families.includes('SPRING'));
});

import {compactCalculationChunks,readCompactCalculation,compactFileLines,compactFileBatches} from '../pipetools/js/network3d/compactCalculation.js';
test('D31 G2 actual compact archive batch and line read preserve exact bytes, graph aliases, errors and cancellation',async()=>{
 const shared={label:'工程—Δ',forceN:[-1234,0,22],stressMPa:0},record={schema:'piping-calculation-record/v1',result:{rows:Array.from({length:10000},(_,i)=>({id:'P'+i,value:shared}))},outputs:{shared}};
 const blob=new Blob([...compactCalculationChunks(record,127)]),line=await readCompactCalculation(compactFileLines(blob)),batch=await readCompactCalculation(compactFileBatches(blob));
 assert.equal(JSON.stringify(batch),JSON.stringify(line));assert.equal(JSON.stringify(batch),JSON.stringify(record));assert.equal(batch.result.rows[9999].value,batch.outputs.shared);
 const encoded=await blob.text();await assert.rejects(readCompactCalculation(compactFileBatches(new Blob([encoded.slice(0,encoded.lastIndexOf('["ROOT"'))]))),/Incomplete/);
 const controller=new AbortController();controller.abort();await assert.rejects(readCompactCalculation(compactFileBatches(blob,{signal:controller.signal})),{name:'AbortError'});
});

import {jsonChunks} from '../pipetools/js/network3d/resultSerialization.js';
test('D31 scalar vector serialization: signed DOFs, nonfinite values, negative zero and Unicode exact JSON',()=>{
 const shared=[-1234,0,-0,NaN,Infinity,-Infinity,null,undefined,'工程—Δ',true,false,1.23456789],v={rows:Array.from({length:10000},(_,i)=>({id:'M'+i,reaction:shared,rotation:[0,i*.001,-.25]}))};
 for(const chunk of [1,127,65536])assert.equal([...jsonChunks(v,chunk)].join(''),JSON.stringify(v));
});
test('D31 vector optimization retains sparse, inherited, accessor, custom JSON and nested alias semantics',()=>{
 const inherited=[,2];Object.setPrototypeOf(inherited,Object.assign(Object.create(Array.prototype),{0:9}));
 const getter=[0,2];Object.defineProperty(getter,'0',{get:()=>-5,enumerable:true});
 const custom=[1,2];custom.toJSON=key=>({key,value:9});
 class Special extends Array{} const subclass=new Special(3,4);
 const shared={force:-1000};const values={sparse:[,1,,],inherited,getter,custom,subclass,nested:[shared,shared],long:Array.from({length:13},(_,i)=>i),unusual:[Symbol('x'),()=>1,new Number(4)]};
 assert.equal([...jsonChunks(values,7)].join(''),JSON.stringify(values));
 const cyclic=[];cyclic.push(cyclic);assert.throws(()=>[...jsonChunks(cyclic)],/Circular/);
 assert.throws(()=>[...jsonChunks([1n])],TypeError);
});

import {nativeRecipePatch,localCaseModePatch,removeLocalCasePatch} from '../pipetools/js/network3d/nativeCaseRecipes.js';
import {capturePortableProject,portableExport,reconcilePortablePatch} from '../pipetools/js/network3d/portableProject.js';
import {switchRouteSource} from '../pipetools/js/network3d/geometryEditor.js';
import {networkCaseSpec} from '../pipetools/js/network3d/analysisInputs.js';
test('R04-G local signed ranges survive portable and source-switch roundtrips; retained captured cases restorable',()=>{
 let n={sourceMode:'editableRoute',solverId:'piping-load-cases',editableGeometry:geometry,frameSettings:settings,cases:[{id:'H',category:'OPERATING',ax:0,ay:0,az:0}],range:{from:'',to:''}};
 n={...n,...nativeRecipePatch(n,n.cases,'family',{id:'E',family:'EMPTY',pressureMPa:0})};
 n={...n,...nativeRecipePatch(n,n.cases,'range',{id:'EH',from:'E',to:'H'})};
 const p=capturePortableProject({id:'R04-G',name:'Range lifecycle',n3:n,geometry,settings,rows:[]});
 const reopened=openPortableProject(JSON.stringify(p));assert.deepEqual(reopened.authoredRanges,n.authoredRanges);
 const linked={...reopened,...switchRouteSource(reopened,'sectionLine')};assert.equal(linked.authoredRanges,undefined);
 const restored={...linked,...switchRouteSource(linked,'editableRoute')};assert.deepEqual(restored.authoredRanges,n.authoredRanges);
 const spec=networkCaseSpec(restored,geometry),actual=solvePipingLoadCasesKernel(spec);assert.ok(actual.results.ranges.EH);assert.equal(actual.results.cases.E.effectiveSettings.fluidDensityOverrideKgM3,0);
 const captured={...restored,projectCaseSpec:{cases:[{id:'C',settingsBasis:'RESOLVED',settings:{nodeLoadTerms:[term(20)]}}],ranges:[]}};
 const local={...captured,...localCaseModePatch(captured)},saved=openPortableProject(JSON.stringify(portableExport(local)));
 assert.deepEqual(localCaseModePatch(saved,true).projectCaseSpec,captured.projectCaseSpec);
 assert.match(removeLocalCasePatch(restored,restored.cases,'E').projectMessage,/EH/);
});

import {caseReferenceWarnings} from '../src/engine/frame/caseFamilies.js';
test('R04-J native Network four wrench recipes survive portable capture and shared review',()=>{
 let n={sourceMode:'editableRoute',solverId:'piping-load-cases',editableGeometry:geometry,frameSettings:{...settings,nozzleDefinitions:[{id:'N',nodeId:'A',pointMm:[0,0,0]}]},projectCaseSpec:{cases:[{id:'H',settings:{nodeLoadTerms:[term(100)]}},{id:'C',settings:{nodeLoadTerms:[term(30)]}}],ranges:[]}};
 const original=n.projectCaseSpec;
 for(const family of ['SINGLE','SUM','DIFFERENCE','WEIGHTED'])n={...n,...nativeRecipePatch(n,[],'combination',{id:family,nozzleId:'N',family,from:'H',to:'C',factorA:.5,factorB:-2})};
 assert.equal(n.projectCaseSpec,original);
 const p=capturePortableProject({id:'R04-J',name:'Combinations',n3:n,geometry,settings:n.frameSettings,rows:[]}),state={settings:{showAdvanced3d:true},network3d:openPortableProject(JSON.stringify(p))};
 const input=prepareNetworkStaticInput(state),result=runNetworkForeground(state,input).result,rows=result.results.equipment.rows,find=id=>rows.find(r=>r.combinationId===id).wrench.forceN[0];
 near(find('SINGLE'),find('H'));near(find('SUM'),find('H')+find('C'));near(find('DIFFERENCE'),find('H')-find('C'));near(find('WEIGHTED'),.5*find('H')-2*find('C'));
 for(const workspace of ['RACK_SHARED_PROJECT','BUNDLE_SHARED_PROJECT']){const r=sharedProjectReview(state,{},workspace);assert.deepEqual(r.details.result.results.equipment.rows,rows);}
 const warnings=caseReferenceWarnings(['H'],[{id:'R',from:'C',to:'H'}],n.frameSettings.nozzleDefinitions);assert.ok(warnings.some(w=>w.includes('Range R')));assert.ok(warnings.some(w=>w.includes('Nozzle N / DIFFERENCE')));
});

import {networkNozzleDefinitionsPatch} from '../pipetools/js/network3d/nativeCaseRecipes.js';
import {appendCaseFamily} from '../src/engine/frame/caseFamilies.js';
test('R04-M C1 explicit whitespace-separated acceleration',()=>{const r=appendCaseFamily([],{id:'W',family:'OCCASIONAL_PAIR',accelerationPlus:'1 2 3',accelerationMinus:'-1 -2 -3'});assert.deepEqual(r.map(c=>c.settings.accelerationMmS2),[[1,2,3],[-1,-2,-3]]);});
test('R04-M C2 missing malformed and zero terms',()=>{const w=caseReferenceWarnings(['H'],[],[{id:'N',combinations:[{id:'BAD',terms:[null,{caseId:'H',factor:'1'},{caseId:'MISSING',factor:1},{caseId:'ZERO',factor:0}]},{id:'EMPTY',terms:[]}]}]);assert.ok(w.some(v=>v.includes('malformed arithmetic term')));assert.ok(w.some(v=>v.includes('MISSING')));assert.ok(w.some(v=>v.includes('no nonzero')));assert.ok(w.every(v=>!v.includes('ZERO')));});
test('R04-M C3 source-linked equipment stays owner-owned',()=>assert.throws(()=>networkNozzleDefinitionsPatch({sourceMode:'sectionLine',rackInputMode:'linked'},'[]',[]),/source-owned/));
test('R04-M G1 local schedule uses visible actual rows',()=>{const n={sourceMode:'editableRoute',frameSettings:{}},defs=[{id:'N',combinations:[{id:'A',terms:[{caseId:'ACTUAL',factor:1}]}]}],p=networkNozzleDefinitionsPatch(n,JSON.stringify(defs),[{id:'ACTUAL'}]);assert.deepEqual(p.frameSettings.nozzleDefinitions,defs);assert.ok(!p.projectMessage.includes('unavailable'));assert.deepEqual(n.frameSettings,{});});
test('R04-M G2 captured cases retained during schedule edit',()=>{const spec={cases:[{id:'C',settings:{nodeLoadTerms:[term(30)]}}],ranges:[]},n={sourceMode:'editableRoute',projectCaseSpec:spec,frameSettings:{}},p=networkNozzleDefinitionsPatch(n,'[]',[{id:'OTHER'}]);assert.equal(p.projectCaseSpec,spec);assert.deepEqual(p.frameSettings.nozzleDefinitions,[]);});

import {removeNozzleCombination} from '../src/engine/frame/caseFamilies.js';
import {renderAuthoredCombinations} from '../pipetools/js/common/caseRecipeView.js';
test('R04-M2 C1 exact schedule removal preserves adjacent nozzle and physical cases',()=>{const spec={cases:[{id:'A',settings:{nodeLoadTerms:[term(30)]}}],ranges:[]},defs=[{id:'N',combinations:[{id:'X',terms:[{caseId:'A',factor:1}]},{id:'Y',terms:[{caseId:'A',factor:-1}]}]},{id:'OTHER',combinations:[{id:'X',terms:[{caseId:'A',factor:2}]}]}],n={sourceMode:'editableRoute',projectCaseSpec:spec,frameSettings:{nozzleDefinitions:defs}},r=nativeRecipePatch(n,[],'removeCombination',{nozzleId:'N',id:'X'});assert.equal(r.projectCaseSpec,spec);assert.equal(r.frameSettings.nozzleDefinitions[1],defs[1]);assert.deepEqual(r.frameSettings.nozzleDefinitions[0].combinations,[defs[0].combinations[1]]);assert.equal(defs[0].combinations.length,2);});
test('R04-M2 C2 ambiguous or absent authored identity is not removed',()=>{assert.throws(()=>removeNozzleCombination([{id:'N'},{id:'N'}],'N','X'),/exact nozzle/);assert.throws(()=>removeNozzleCombination([{id:'N'}],'N','X'),/authored combination/);});
test('R04-M2 C3 deleting one explicit combination never restores implicit schedule',()=>{const r=removeNozzleCombination([{id:'N',combinations:[{id:'X'}]}],'N','X');assert.deepEqual(r[0].combinations,[]);});
test('R04-M2 G1 source-linked schedule cannot be removed by Network',()=>assert.throws(()=>nativeRecipePatch({sourceMode:'sectionLine',rackInputMode:'linked'},[],'removeCombination',{nozzleId:'N',id:'X'}),/source-owned/));
test('R04-M2 G2 actual authored signed schedule renders safely',()=>{const h=renderAuthoredCombinations([{id:'<N>',combinations:[{id:'X',terms:[{caseId:'A',factor:-2}]}]}]);assert.ok(h.includes('&lt;N&gt;')&&h.includes('-2 × A')&&h.includes('data-recipe-remove-combination="X"'));});

import {removeCapturedCasePatch} from '../pipetools/js/network3d/nativeCaseRecipes.js';
import {boundaryCaseSelection,renderBoundaryInputs} from '../pipetools/js/network3d/boundaryInputs.js';
test('R04-M3 C1 captured removal preserves dependent definitions and other physical case identity',()=>{const a={id:'A',settings:{nodeLoadTerms:[term(30)]}},b={id:'B',settings:{}},ranges=[{id:'R',from:'A',to:'B'}],n={sourceMode:'editableRoute',projectCaseSpec:{cases:[a,b],ranges},frameSettings:{nozzleDefinitions:[{id:'N',combinations:[{id:'X',terms:[{caseId:'A',factor:1}]}]}]},selectedBoundaryCaseId:'A'},r=removeCapturedCasePatch(n,'A');assert.equal(r.projectCaseSpec.cases[0],b);assert.equal(r.projectCaseSpec.ranges,ranges);assert.match(r.projectMessage,/Range R/);assert.match(r.projectMessage,/Nozzle N/);assert.match(r.projectMessage,/Selected case A/);assert.equal(n.projectCaseSpec.cases.length,2);});
test('R04-M3 C2 removed captured selection never becomes all-cases edit',()=>{const n={projectCaseSpec:{cases:[{id:'B'}]},selectedBoundaryCaseId:'A'};assert.deepEqual(boundaryCaseSelection(n,n.projectCaseSpec.cases),{caseId:'A',stale:true,common:'__ALL_CASES__'});const h=renderBoundaryInputs(n,geometry,n.projectCaseSpec.cases);assert.ok(h.includes('Unavailable: A'));assert.ok(!h.includes('data-n3-load='));});
test('R04-M3 C3 captured removal cannot change source-linked or ambiguous owner',()=>{assert.throws(()=>removeCapturedCasePatch({sourceMode:'sectionLine',projectCaseSpec:{cases:[]}},'A'),/editable captured/);assert.throws(()=>removeCapturedCasePatch({sourceMode:'editableRoute',projectCaseSpec:{cases:[{id:'A'},{id:'A'}]}},'A'),/exact captured/);});
test('R04-M3 G1 explicit all-cases and valid named selections retained',()=>{const n={projectCaseSpec:{cases:[{id:'A'}]}};assert.equal(boundaryCaseSelection(n,n.projectCaseSpec.cases).stale,false);assert.equal(boundaryCaseSelection({...n,selectedBoundaryCaseId:'A'},n.projectCaseSpec.cases).caseId,'A');});
test('R04-M3 G2 captured deletion survives actual portable export and reopen',()=>{let n={sourceMode:'editableRoute',solverId:'piping-load-cases',editableGeometry:geometry,frameSettings:settings,projectCaseSpec:{cases:[{id:'A',settings},{id:'B',settings}],ranges:[{id:'R',from:'A',to:'B'}]}};n=openPortableProject(capturePortableProject({id:'M3',name:'Lifecycle',n3:n,geometry,settings,rows:[]}));n={...n,...removeCapturedCasePatch(n,'A')};const q=openPortableProject(JSON.stringify(portableExport(n)));assert.deepEqual(q.projectCaseSpec,n.projectCaseSpec);assert.equal(q.projectCaseSpec.cases.length,1);});

import {boundaryNodeSelection} from '../pipetools/js/network3d/boundaryInputs.js';
test('R04-M4 C1 actual portable export/reopen preserves exact selected boundary node and case',()=>{const n={sourceMode:'editableRoute',solverId:'piping-load-cases',frameSettings:settings,selectedBoundaryCaseId:'HOT',selectedBoundaryNodeId:'B',projectCaseSpec:{cases:[{id:'HOT',settings}],ranges:[]}};const p=capturePortableProject({id:'M4',name:'Boundary lifecycle',n3:n,geometry,settings,rows:[]}),q=openPortableProject(JSON.stringify(portableExport(openPortableProject(p))));assert.equal(q.selectedBoundaryCaseId,'HOT');assert.equal(q.selectedBoundaryNodeId,'B');assert.equal(boundaryNodeSelection(q,q.editableGeometry).node.id,'B');});
test('R04-M4 C2 stale node never redirected to first geometry node',()=>{const n={selectedBoundaryNodeId:'DELETED',projectCaseSpec:{cases:[{id:'HOT'}]},selectedBoundaryCaseId:'HOT'};const v=boundaryNodeSelection(n,geometry);assert.equal(v.node,undefined);assert.equal(v.nodeId,'DELETED');assert.equal(v.nodeStale,true);const h=renderBoundaryInputs(n,geometry,n.projectCaseSpec.cases);assert.match(h,/Unavailable: DELETED/);assert.ok(!h.includes('data-n3-load='));});
test('R04-M4 C3 archived stale case and node survive actual reopen without substitution',()=>{const n={sourceMode:'editableRoute',frameSettings:settings,selectedBoundaryCaseId:'REMOVED',selectedBoundaryNodeId:'REMOVED_NODE',projectCaseSpec:{cases:[{id:'HOT',settings}],ranges:[]}},q=openPortableProject(capturePortableProject({id:'M4-stale',name:'Stale',n3:n,geometry,settings,rows:[]}));assert.ok(boundaryCaseSelection(q,q.projectCaseSpec.cases).stale);assert.ok(boundaryNodeSelection(q,q.editableGeometry).nodeStale);});
test('R04-M4 G1 previously unselected node retains ordinary initial selection',()=>{assert.equal(boundaryNodeSelection({},geometry).node.id,'A');assert.equal(boundaryNodeSelection({selectedBoundaryNodeId:'B'},geometry).node.id,'B');});
test('R04-M4 G2 independent portable file does not inherit another project selected node',()=>{const p=capturePortableProject({id:'M4-independent',name:'Independent',n3:{sourceMode:'editableRoute'},geometry,settings,rows:[]}),q=openPortableProject(p);assert.equal(q.selectedBoundaryNodeId,null);assert.equal(q.selectedBoundaryCaseId,undefined);});

import {editNozzleCombination} from '../src/engine/frame/caseFamilies.js';
import {renderCaseRecipes} from '../pipetools/js/common/caseRecipeView.js';
test('R04-M5 C1 four arithmetic families retain signed terms',()=>{let d=[{id:'N',combinations:[]}];for(const [family,id] of [['SINGLE','A1'],['SUM','A2'],['DIFFERENCE','A3'],['WEIGHTED','A4']])d=editNozzleCombination(d,['H','C'],{nozzleId:'N',id,family,from:'H',to:'C',factorA:'-2',factorB:'.5'});assert.deepEqual(d[0].combinations.map(c=>c.terms.map(t=>t.factor)),[[1],[1,1],[1,-1],[-2,.5]]);});
test('R04-M5 C2 exact replacement preserves position and metadata',()=>{const d=[{id:'N',combinations:[{id:'X',note:'source',terms:[{caseId:'H',factor:1}]},{id:'Y',terms:[{caseId:'C',factor:1}]}]},{id:'OTHER',combinations:[]}],r=editNozzleCombination(d,['H','C'],{operation:'REPLACE',nozzleId:'N',id:'X',family:'DIFFERENCE',from:'C',to:'H'});assert.deepEqual(r[0].combinations[0],{id:'X',note:'source',terms:[{caseId:'C',factor:1},{caseId:'H',factor:-1}]});assert.equal(r[0].combinations[1],d[0].combinations[1]);assert.equal(r[1],d[1]);});
test('R04-M5 C3 unknown target not appended implicitly',()=>assert.throws(()=>editNozzleCombination([{id:'N',combinations:[]}],['H'],{operation:'REPLACE',nozzleId:'N',id:'MISSING',family:'SINGLE',from:'H'}),/authored combination/));
test('R04-M5 G1 captured native edit preserves case authority',()=>{const spec={cases:[{id:'H',settings},{id:'C',settings}],ranges:[]},n={sourceMode:'editableRoute',projectCaseSpec:spec,frameSettings:{nozzleDefinitions:[{id:'N',combinations:[{id:'X',terms:[{caseId:'H',factor:1}]}]}]}},p=nativeRecipePatch(n,[],'combination',{operation:'REPLACE',nozzleId:'N',id:'X',family:'SUM',from:'H',to:'C'});assert.equal(p.projectCaseSpec,spec);assert.deepEqual(p.frameSettings.nozzleDefinitions[0].combinations[0].terms,[{caseId:'H',factor:1},{caseId:'C',factor:1}]);});
test('R04-M5 G2 replace operation visible',()=>{const h=renderCaseRecipes(['H','C'],{nozzles:[{id:'N',combinations:[]}]});assert.ok(h.includes('data-recipe-field="operation"')&&h.includes('REPLACE'));});

import {combinationEditorValues} from '../pipetools/js/common/caseRecipeView.js';
test('R04-M6 C1 form loads four exact authored combinations losslessly',()=>{for(const [family,terms] of [['SINGLE',[{caseId:'H',factor:1}]],['SUM',[{caseId:'H',factor:1},{caseId:'C',factor:1}]],['DIFFERENCE',[{caseId:'H',factor:1},{caseId:'C',factor:-1}]],['WEIGHTED',[{caseId:'H',factor:-2},{caseId:'C',factor:.5}]]]){const d={id:'N',combinations:[{id:'X',terms}]},v=combinationEditorValues(d,d.combinations[0]);assert.equal(v.family,family);assert.equal(v.operation,'REPLACE');assert.deepEqual(editNozzleCombination([d],['H','C'],v)[0],d);}});
test('R04-M6 C2 unsupported arithmetic schedules are not truncated',()=>{for(const terms of [[{caseId:'H',factor:2}],[{caseId:'H',factor:1},{caseId:'H',factor:-1}],[{caseId:'H',factor:1},{caseId:'C',factor:2},{caseId:'X',factor:3}]])assert.equal(combinationEditorValues({id:'N'},{id:'X',terms}),null);});
test('R04-M6 C3 actual replaced signed schedule survives native export/reopen and calculation',()=>{let n={sourceMode:'editableRoute',solverId:'piping-load-cases',editableGeometry:geometry,frameSettings:{...settings,nozzleDefinitions:[{id:'N',nodeId:'A',pointMm:[0,0,0],combinations:[{id:'X',terms:[{caseId:'H',factor:1},{caseId:'C',factor:-1}]}]}]},projectCaseSpec:{cases:[{id:'H',settings:{nodeLoadTerms:[term(100)]}},{id:'C',settings:{nodeLoadTerms:[term(30)]}}],ranges:[]}};const d=n.frameSettings.nozzleDefinitions[0],v=combinationEditorValues(d,d.combinations[0]);n={...n,...nativeRecipePatch(n,[],'combination',{...v,from:'C',to:'H'})};n=openPortableProject(capturePortableProject({id:'M6',name:'Signed',n3:n,geometry,settings:n.frameSettings,rows:[]}));n=openPortableProject(JSON.stringify(portableExport(n)));const state={network3d:n},input=prepareNetworkStaticInput(state),result=runNetworkForeground(state,input).result,row=result.results.equipment.rows.find(r=>r.combinationId==='X');assert.ok(row.wrench);near(Math.abs(row.wrench.forceN[0]),70);assert.deepEqual(n.frameSettings.nozzleDefinitions[0].combinations[0].terms,[{caseId:'C',factor:1},{caseId:'H',factor:-1}]);});
test('R04-M6 G1 unsafe labels are escaped in native edit button',()=>{const h=renderAuthoredCombinations([{id:'<N>',combinations:[{id:'X',terms:[{caseId:'H',factor:1}]}]}]);assert.ok(h.includes('data-recipe-edit-combination')&&h.includes('&lt;N&gt;')&&!h.includes('<N>'));});
test('R04-M6 G2 arbitrary authored schedule remains available in JSON rather than destructive form',()=>{const h=renderAuthoredCombinations([{id:'N',combinations:[{id:'X',terms:[{caseId:'H',factor:2}]}]}]);assert.ok(h.includes('Use equipment JSON')&&!h.includes('data-recipe-edit-combination'));});

import {combinationFieldOptions} from '../pipetools/js/common/caseRecipeView.js';
test('R04-M7 C1 stale combination endpoint stays explicit in choice model',()=>assert.deepEqual(combinationFieldOptions(['HOT','COLD'],'DELETED'),['HOT','COLD','DELETED']));
test('R04-M7 C2 stale captured combination cannot apply as a different endpoint',()=>{const d=[{id:'N',combinations:[{id:'X',terms:[{caseId:'DELETED',factor:1}]}]}];assert.throws(()=>editNozzleCombination(d,['HOT'],{operation:'REPLACE',nozzleId:'N',id:'X',family:'SINGLE',from:'DELETED'}),/existing case/);assert.equal(d[0].combinations[0].terms[0].caseId,'DELETED');});
test('R04-M7 C3 repairing exact stale endpoint preserves unrelated authored combinations',()=>{const d=[{id:'N',combinations:[{id:'X',terms:[{caseId:'DELETED',factor:1}]},{id:'Y',terms:[{caseId:'HOT',factor:1}]}]}],q=editNozzleCombination(d,['HOT'],{operation:'REPLACE',nozzleId:'N',id:'X',family:'SINGLE',from:'HOT'});assert.equal(q[0].combinations[1],d[0].combinations[1]);assert.equal(q[0].combinations[0].terms[0].caseId,'HOT');});
test('R04-M7 G1 existing and blank endpoint options unchanged',()=>{const ids=['HOT','COLD'];assert.equal(combinationFieldOptions(ids,'HOT'),ids);assert.equal(combinationFieldOptions(ids,''),ids);});
test('R04-M7 G2 explicit zero weight is not mistaken for missing factor',()=>{const d={id:'N',combinations:[{id:'X',terms:[{caseId:'HOT',factor:0},{caseId:'COLD',factor:-1}]}]},v=combinationEditorValues(d,d.combinations[0]);assert.equal(v.factorA,'0');assert.deepEqual(editNozzleCombination([d],['HOT','COLD'],v)[0],d);});

import {solveFlexibilityCases} from '../src/engine/flexibility/canonicalProject.js';
import {physicalNominalRequest,nominalAssessmentRecord} from '../src/engine/flexibility/physicalNominalAssessment.js';
test('R04-N8 C1 actual physical and reference nominal operating stress on analytical axial member',()=>{const c={id:'HOT',category:'OPERATING',allowableMPa:10,settings:{nodeLoadTerms:[term(1000)],pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'}},spec={geometry,baseSettings:{...settings,shearModulusMPa:80000,poisson:.25,insulationMm:0,pressureMPa:0},cases:[c]},p=solveFlexibilityCases(spec).results.cases.HOT,r=solvePipingLoadCasesKernel(spec).results.cases.HOT,expected=1000/(Math.PI*(100**2-90**2)/4);near(p.members.P.stressMPa,expected);near(r.members.P.stressMPa,expected);near(p.members.P.ratio,expected/10);assert.equal(p.members.P.status,'CALCULATED');assert.equal(p.members.P.basis,'NUMERICAL_CONTINUOUS_NOMINAL_SCREEN');near(p.frame.results.nodeResults.A.reaction[0],-1000);});
test('R04-N8 C2 explicit low allowable produces actual failed assessment without altering equilibrium',()=>{const spec={geometry,baseSettings:{...settings,shearModulusMPa:80000,poisson:.25,insulationMm:0,pressureMPa:0},cases:[{id:'HOT',category:'SUSTAINED',allowableMPa:.1,settings:{nodeLoadTerms:[term(1000)],pressureMPa:0}}]},c=solveFlexibilityCases(spec).results.cases.HOT;assert.equal(c.members.P.status,'FAILED');assert.equal(c.frame.status,'CALCULATED');near(c.frame.results.nodeResults.A.reaction[0],-1000);});
test('R04-N8 C3 missing pressure and invalid allowable cannot become nominal success',()=>{const r=nominalAssessmentRecord({requested:true,category:'OPERATING',allowableMPa:0},{stressMPa:3,positionMm:0},['Pressure unavailable']);assert.equal(r.ratio,null);assert.equal(r.status,'PARTIAL');});
test('R04-N8 G1 exact category member allowance overrides case value',()=>{const r=physicalNominalRequest({meta:{allowablesMPa:{SUSTAINED:20}}},{category:'SUSTAINED',allowableMPa:10});assert.equal(r.allowableMPa,20);assert.equal(r.allowableSource,'MEMBER_CATEGORY_INPUT');});
test('R04-N8 G2 no explicit nominal allowance creates no synthetic record',()=>assert.equal(nominalAssessmentRecord(physicalNominalRequest({},{}),{stressMPa:10}),null));
test('R04-M8 C1 actual portable open relinquishes stale rack owner identity',()=>{const p=capturePortableProject({id:'M8',name:'Detached',n3:{sourceMode:'sectionLine',rackPhysicalOwner:{lineId:'OLD'},sourceRackCaseId:'OLD',rackInputMode:'linked'},geometry,settings,rows:[]}),q=openPortableProject(p);assert.equal(q.rackPhysicalOwner,null);assert.equal(q.sourceRackCaseId,null);assert.equal(q.rackInputMode,null);assert.equal(q.sourceMode,'editableRoute');});
test('R04-M8 C2 independently captured schedule remains writable after prior linked owner',()=>{const p=capturePortableProject({id:'M8-edit',name:'Detached',n3:{sourceMode:'sectionLine'},geometry,settings,rows:[]}),q={rackPhysicalOwner:{lineId:'OLD'},...openPortableProject(p)},r=networkNozzleDefinitionsPatch(q,'[{"id":"N","nodeId":"A","combinations":[]}]',[]);assert.equal(r.frameSettings.nozzleDefinitions[0].id,'N');});
test('R04-M8 C3 real linked owner remains source-owned',()=>assert.throws(()=>networkNozzleDefinitionsPatch({sourceMode:'sectionLine',rackInputMode:'linked'},'[]',[]),/source-owned/));
test('R04-M8 G1 portable source geometry remains intact',()=>{const q=openPortableProject(capturePortableProject({id:'M8-geo',name:'Geometry',n3:{},geometry,settings,rows:[]}));assert.deepEqual(q.editableGeometry,geometry);});
test('R04-M8 G2 stale endpoint list does not mutate source options',()=>{const a=['HOT'];assert.deepEqual(combinationFieldOptions(a,'MISSING'),['HOT','MISSING']);assert.deepEqual(a,['HOT']);});

import {capturedCaseAllowancePatch} from '../pipetools/js/network3d/nativeCaseRecipes.js';
test('R04-M9 C1 exact captured allowance edit preserves settings and neighboring case identity',()=>{const spec={cases:[{id:'H',settings:{nodeLoadTerms:[term(100)]}},{id:'C',settings:{}}],ranges:[{id:'R',from:'C',to:'H'}]},n={sourceMode:'editableRoute',projectCaseSpec:spec},p=capturedCaseAllowancePatch(n,'H','12.5');assert.equal(p.projectCaseSpec.cases[0].allowableMPa,12.5);assert.equal(p.projectCaseSpec.cases[0].settings,spec.cases[0].settings);assert.equal(p.projectCaseSpec.cases[1],spec.cases[1]);assert.equal(p.projectCaseSpec.ranges,spec.ranges);});
test('R04-M9 C2 invalid or absent exact case does not substitute a value',()=>{const n={sourceMode:'editableRoute',projectCaseSpec:{cases:[{id:'H'}],ranges:[]}};assert.throws(()=>capturedCaseAllowancePatch(n,'H','0'),/positive/);assert.throws(()=>capturedCaseAllowancePatch(n,'MISSING','20'),/exact captured/);assert.equal(n.projectCaseSpec.cases[0].allowableMPa,undefined);});
test('R04-M9 C3 linked owner cannot edit detached case without actual capture',()=>assert.throws(()=>capturedCaseAllowancePatch({sourceMode:'sectionLine',projectCaseSpec:{cases:[{id:'H'}]}},'H','20'),/source owner/));
test('R04-M9 G1 clear removes only authored allowance',()=>{const n={sourceMode:'editableRoute',projectCaseSpec:{cases:[{id:'H',allowableMPa:10,settings:{pressureMPa:0}}],ranges:[]}},p=capturedCaseAllowancePatch(n,'H','');assert.equal(p.projectCaseSpec.cases[0].allowableMPa,undefined);assert.equal(p.projectCaseSpec.cases[0].settings.pressureMPa,0);});
test('R04-M9 G2 actual portable allowance edit survives export reopen',()=>{let n=openPortableProject(capturePortableProject({id:'M9',name:'Allowance',n3:{sourceMode:'editableRoute',projectCaseSpec:{cases:[{id:'H',settings}],ranges:[]}},geometry,settings,rows:[]}));n={...n,...capturedCaseAllowancePatch(n,'H','35')};const q=openPortableProject(JSON.stringify(portableExport(n)));assert.equal(q.projectCaseSpec.cases[0].allowableMPa,35);assert.deepEqual(q.projectCaseSpec.cases[0].settings,settings);});
test('R04-N9 C1 actual signed axial range uses explicit nominal VM allowance, not stress subtraction',()=>{const spec={geometry,baseSettings:{...settings,shearModulusMPa:80000,poisson:.25,insulationMm:0,pressureMPa:0},cases:[{id:'C',settings:{nodeLoadTerms:[term(-30)]}},{id:'H',settings:{nodeLoadTerms:[term(100)]}}],ranges:[{id:'R',from:'C',to:'H',allowableMPa:1}]},r=solveFlexibilityCases(spec).results.ranges.R,m=r.members.P,expected=130/(Math.PI*(100**2-90**2)/4);near(m.stressMPa,expected);near(m.ratio,expected);assert.equal(m.basis,'NUMERICAL_SIGNED_FORCE_RANGE_NOMINAL_VM');assert.equal(m.status,'CALCULATED');assert.equal(m.certifiedBound,false);});
test('R04-N9 C2 actual opposite signed load range exceeds explicit low allowance',()=>{const r=solveFlexibilityCases({geometry,baseSettings:{...settings,shearModulusMPa:80000,poisson:.25,insulationMm:0,pressureMPa:0},cases:[{id:'C',settings:{nodeLoadTerms:[term(-100)]}},{id:'H',settings:{nodeLoadTerms:[term(100)]}}],ranges:[{id:'R',from:'C',to:'H',allowableMPa:.01}]}).results.ranges.R;assert.equal(r.status,'FAILED');assert.ok(r.members.P.ratio>1);});
test('R04-N9 C3 pressure change warning cannot become complete nominal range',()=>{const r=nominalAssessmentRecord({requested:true,category:'DISPLACEMENT_RANGE',allowableMPa:10},{stressMPa:1},['Pressure states differ'],'NUMERICAL_SIGNED_FORCE_RANGE_NOMINAL_VM');assert.equal(r.status,'PARTIAL');assert.equal(r.basis,'NUMERICAL_SIGNED_FORCE_RANGE_NOMINAL_VM');});
test('R04-N9 G1 no explicit range allowance remains unassessed',()=>{const r=solveFlexibilityCases({geometry,baseSettings:{...settings,shearModulusMPa:80000,poisson:.25,insulationMm:0,pressureMPa:0},cases:[{id:'C',settings:{}},{id:'H',settings:{nodeLoadTerms:[term(100)]}}],ranges:[{id:'R',from:'C',to:'H'}]}).results.ranges.R;assert.equal(r.members.P.ratio,null);assert.equal(r.status,'PARTIAL');});
test('R04-N9 G2 explicit member range allowance overrides case range allowance',()=>{const r=physicalNominalRequest({meta:{allowablesMPa:{DISPLACEMENT_RANGE:20}}},{category:'DISPLACEMENT_RANGE',allowableMPa:10});assert.equal(r.allowableMPa,20);});
