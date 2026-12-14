// Single registry for build-time publication and on-demand worker comparisons.
import {professionalStaticCases} from './professionalStaticReferences.js';
import {professionalThermalCases} from './professionalThermalReferences.js';
import {professionalSupportCases,supportComparison} from './professionalSupportReferences.js';
import {professionalComponentCases,expandedPhysicalCases,redundantPhysicalCases,closedLoopPhysicalCases,thermalLoopCases,pressureLoopCases,componentComparison,closedLoopComparison,pressureLoopComparison} from './professionalComponentReferences.js';
import {professionalPressureCases,professionalEquipmentCases,pressureComparison} from './professionalPressureReferences.js';
import {modalCases,modalPairs} from './professionalModalReferences.js';
import {integratedCases as rackCases} from './professionalIntegratedModels.js';
import {independentSystem,compareIntegrated} from './independentIntegratedFrame.js';
import {solveSpatialFrameKernel} from '../engine/frame/solveSpatialFrame.js';
import {solvePipingLoadCasesKernel} from '../engine/frame/loadCases.js';
import {solveFlexibilityCases} from '../engine/flexibility/canonicalProject.js';
import {solveEquipmentProjectKernel} from '../engine/equipment/equipmentProject.js';
import {solveContactHistoryKernel} from '../engine/frame/contactHistory.js';
import {benchmarkProject} from '../../tests/fixtures/static-engineering-benchmarks.mjs';
import {signedPressureCases,signedComparison} from '../../tests/fixtures/eb13-signed-pressure.mjs';
import {nozzleCases,nozzleComparison} from '../../tests/fixtures/eb14-nozzle-reference.mjs';
import {inputs,frictionReference} from '../../tests/fixtures/eb15-friction-history-reference.mjs';
import {vectorReference,vectorScenarios} from '../../tests/fixtures/eb15-vector-reference.mjs';
import {multisupportCases,exportComparisons} from '../../tests/fixtures/eb16-multisupport-project.mjs';
import {coupledCases,coupledExportComparisons} from '../../tests/fixtures/eb17-coupled-project.mjs';
import {bendCases,bendComparison} from '../../tests/fixtures/eb18-bend-project.mjs';
import {curvedCases,curvedComparisons} from '../../tests/fixtures/eb19-curved-project.mjs';
import {integratedCases,integratedComparisons} from '../../tests/fixtures/eb20-multicontact-project.mjs';
import {difficultCases} from '../../tests/fixtures/eb20-difficult-cases.mjs';
import {branchCases,checkBranchPath} from '../../tests/fixtures/eb20-branch-paths.mjs';
import {reversalCases} from '../../tests/fixtures/eb20-reversal-paths.mjs';
export const families=[
 ['EB01','Fundamental structural mechanics'],['EB02','Thermal flexibility'],['EB03','Supports and contact'],['EB04','Physical components'],['EB05','Pressure, code and equipment'],['EB06','Modal analysis'],['EB07','Integrated piping systems'],['EB08','Expanded physical components'],['EB09','Redundant physical paths'],['EB10','Closed loops'],['EB11','Thermal loops'],['EB12','Native curved-member formulation'],['EB13','Pressure and indexed stress'],['EB14','Equipment nozzle flexibility'],['EB15','Friction history and vector slip'],['EB16','Multiple supports'],['EB17','Coupled contact'],['EB18','Bend factors and pressure correction'],['EB19','Curved contact'],['EB20','Multicontact, branch paths and reversal']
];
const clone=structuredClone;
const row=(key,expected,actual,abs=1e-6,rel=1e-6)=>({key,expected,actual,passed:typeof expected==='number'?Number.isFinite(actual)&&Math.abs(actual-expected)<=Math.max(abs,Math.abs(expected)*rel):actual===expected});
const value=(x,p)=>p.split('.').reduce((v,k)=>v?.[k],x);
function simpleRows(b,r){return [...(b.checks??[]),...(b.reactions??[]).flatMap(({id,vec})=>vec.map((expected,i)=>({key:id+' reaction '+i,path:'results.nodeResults.'+id+'.reaction.'+i,expected,absTol:b.reactionAbsTol??1e-4,relTol:b.reactionRelTol??1e-6})))].map(c=>row(c.key??c.path,c.expected,value(r,c.path),c.absTol??1e-6,c.relTol??1e-6));}
function project(b,solver=b.solverId??'piping-load-cases'){
 const p=benchmarkProject(b),n=p.settings.candidateNetwork;
 n.solverId=solver;n.displayCaseId=n.projectCaseSpec.cases.some(c=>c.id==='BENCH')?'BENCH':n.projectCaseSpec.cases[0]?.id;
 if(solver==='contact-history')n.historySteps=n.projectCaseSpec.cases.map((c,i)=>({id:b.steps?.[i]?.id??'STEP'+(i+1),caseId:c.id}));
 return p;
}
const callCases=(b,solver=b.solverId)=> (solver==='physical-flexibility-cases'?solveFlexibilityCases:solvePipingLoadCasesKernel)({geometry:clone(b.geometry),baseSettings:clone(b.baseSettings),cases:clone(b.caseDefinitions??[{id:'BENCH',category:'OPERATING',settingsBasis:'RESOLVED',settings:b.baseSettings}]),ranges:clone(b.rangeDefinitions??[])});
const frame=b=>solveSpatialFrameKernel(clone(b.geometry),clone(b.baseSettings));
const descriptor=(b,compare,run=frame,solver=b.solverId??'piping-load-cases',reference)=>({id:b.id,title:b.title??b.id,project:()=>project(b,solver),reference:()=>reference?.()??{hand:b.hand??null,checks:b.checks??[],reactions:b.reactions??[],stateChecks:b.stateChecks??[],pressureChecks:b.pressureChecks??[]},run:()=>{const r=run(b);return {status:r.status,rows:compare(b,r)};}});
const historySolve=b=>solveContactHistoryKernel({geometry:clone(b.geometry),baseSettings:clone(b.baseSettings),steps:clone(b.steps)});
const history=(c,cmp)=>descriptor(c.b,(_,r)=>cmp(r,c.expected),historySolve,'contact-history',()=>({expected:c.expected,method:'Independent ordered contact history',...(c.continuum?{continuum:c.continuum}:{})}));
const setValued=c=>({...history(c,integratedComparisons),reference:()=>({method:'Independent set-valued branch enumeration; compare whole achieved step with an admissible branch conditional on prior matched plastic reference and work.',history:c.history,system:c.system,mu:c.mu}),run:()=>{const actual=historySolve(c.b),q=checkBranchPath(c,actual);return {status:actual.status,rows:q.complete&&q.matchedPaths?.length?integratedComparisons(actual,q.matchedPaths[0]):[row('Matched independent quantities',q.total,q.matched,0,0),row('Complete admissible path',true,q.complete)],note:'Set-valued discrete equilibrium; not proof of continuous stability. '+q.matched+'/'+q.total+' matched across '+q.trace.length+' steps.'};}});
function frictionCases(){
 const base=[null,50000,175000,1000000].map(kt=>({kt,id:(kt==null?'IDEAL':String(kt))+'-HISTORY',targets:kt==null?inputs.targets:[100,900,400,-900,-400,0]}));
 const contrary=[{id:'SIGN',targets:[-100,-900,-400,900,400,0]},{id:'ZERO-MU',mu:0,targets:[100,900,400,-900,-400,0]},{id:'ELASTIC',targets:[100,600,400,-600,-400,0]},{id:'RIGID-LIMIT',kt:1e9,targets:[100,900,400,-900,-400,0]},{id:'MEMORY',targets:[100,900,900,400,-900,0]},{id:'REORDER',reorder:true,targets:[100,900,400,-900,-400,0]},...vectorScenarios].map(c=>({kt:175000,...c}));
 return [...base,...contrary].map(c=>{
  const b=clone(professionalSupportCases.find(x=>x.id==='SB-15B')),mu=c.mu??inputs.mu,targets=c.targets??c.loads.map(x=>x[0]);b.id='EB15-'+c.id;
  if(c.kt!=null)b.baseSettings.contacts[0].tangentialStiffnessNPerMm=c.kt;
  b.baseSettings.contacts[0].frictionCoefficient=mu;if(c.reorder)b.geometry.nodes.reverse();
  b.caseDefinitions=targets.map((x,i)=>{const s=clone(b.baseSettings);s.nodeOverrides.B.loads.x=x;if(c.loads){s.nodeOverrides.B.loads.y=c.loads[i][1];s.nodeOverrides.B.loads.z=-c.loads[i][2];}return {id:'LOAD'+(i+1),category:'OPERATING',settingsBasis:'RESOLVED',settings:s};});b.steps=b.caseDefinitions.map((s,i)=>({...s,id:'STEP'+(i+1)}));
  const expected=c.loads?vectorReference({...inputs,mu,kt:c.kt,loads:c.loads}):frictionReference({...inputs,mu,targets},c.kt);
  return history({b,expected},(r,ref)=>ref.flatMap((e,i)=>{const s=r?.results?.steps?.[i],t=s?.transitions?.[0],p=e.step??'STEP'+(i+1),rows=[row(p+' status','CALCULATED',s?.status),row(p+' normal',e.N,t?.normalReactionN,1e-7,1e-7),row(p+' cumulative work',e.work,s?.totalDissipationNmm,1e-8,0),row(p+' incremental work',e.increment,t?.incrementalDissipationNmm,1e-8,0)];
   for(const [key,v,a] of [['friction',e.friction,t?.frictionGlobalN],['displacement',e.u,t?.displacementMm],...(c.kt==null?[]:[['plastic',e.plastic,t?.plasticReferenceMm]])])for(const [j,w] of (Array.isArray(v)?v:[v]).entries())rows.push(row(p+' '+key+' '+j,w,a?.[j],key==='friction'?1e-7:1e-9,key==='friction'?1e-7:0));
   if(c.kt!=null){rows.push(row(p+' spring energy',e.energy,t?.tangentialSpringEnergyNmm,1e-7,1e-7));if(mu>0)rows.push(row(p+' mode',e.mode,t?.to));}if(c.loads)rows.push(row(p+' normal motion',e.z,t?.displacementMm?.[2],1e-7,1e-7));return rows;}));
 });
}
export function familyCases(id){
 const staticCases=bs=>bs.map(b=>descriptor(b,simpleRows));
 const physical=(bs,cmp=componentComparison)=>bs.map(b=>descriptor(b,cmp));
 const signed=(bs,cmp)=>bs.map(b=>descriptor(b,(x,r)=>cmp(x,r.results.cases.BENCH),callCases,b.solverId));
 switch(id){
 case 'EB01':return staticCases(professionalStaticCases);
 case 'EB02':return staticCases(professionalThermalCases);
 case 'EB03':return professionalSupportCases.map(b=>descriptor(b,supportComparison));
 case 'EB04':return physical(professionalComponentCases);
 case 'EB05':return [...professionalPressureCases.map(b=>descriptor(b,pressureComparison,callCases)),...professionalEquipmentCases.map(b=>({id:b.id,title:b.title,project:null,reference:()=>({inputs:b.input,hand:b.hand,checks:b.checks}),run:()=>{const r=solveEquipmentProjectKernel(clone(b.input));return {status:r.status,rows:pressureComparison(b,r)};}}))];
 case 'EB06':return modalCases.map(b=>({id:b.id,title:'Modal analytical bending pairs',reference:()=>({input:b.input,hand:b.hand}),project:()=>{const p=project({...b,baseSettings:b.settings},'modal-frame-3d'),n=p.settings.candidateNetwork;delete n.projectCaseSpec;n.modalCount=12;n.modalAlgorithm='sparse';n.modalIterations=250;n.modalMaxDof=180;return p;},run:()=>{const r=solveSpatialFrameKernel(clone(b.geometry),clone(b.settings));return {status:r.results?.modal?.status??r.status,rows:modalPairs(b,r).map(x=>({...x,key:'Bending family '+x.family,expected:x.expectedHz,actual:x.actualHz}))};}}));
 case 'EB07':return rackCases.map(b=>descriptor(b,(x,r)=>compareIntegrated(x,independentSystem(x),r),callCases,'piping-load-cases',()=>independentSystem(b)));
 case 'EB08':return physical(expandedPhysicalCases);
 case 'EB09':return physical(redundantPhysicalCases);
 case 'EB10':return physical(closedLoopPhysicalCases,closedLoopComparison);
 case 'EB11':return physical(thermalLoopCases,closedLoopComparison);
 case 'EB12':return physical([...closedLoopPhysicalCases,...thermalLoopCases].map(b=>({...b,id:'EB12-NATIVE-'+b.id,title:'Native curve — '+b.id})),closedLoopComparison);
 case 'EB13':return [...physical(pressureLoopCases,pressureLoopComparison),...signed(signedPressureCases,signedComparison)];
 case 'EB14':return signed(['piping-load-cases','physical-flexibility-cases'].flatMap(solverId=>nozzleCases.map(b=>({...b,solverId,id:b.id+'-'+(solverId==='piping-load-cases'?'NATIVE':'FORCE')}))),(b,c)=>{throw Error('Use full nozzle result');}).map((x,i)=>{const solverId=i<nozzleCases.length?'piping-load-cases':'physical-flexibility-cases',b={...nozzleCases[i%nozzleCases.length],id:x.id,solverId};return descriptor(b,nozzleComparison,callCases,solverId);});
 case 'EB15':return frictionCases();
 case 'EB16':return multisupportCases().map(c=>history(c,exportComparisons));
 case 'EB17':return coupledCases().map(c=>history(c,coupledExportComparisons));
 case 'EB18':return signed(bendCases(),bendComparison);
 case 'EB19':return curvedCases().map(c=>history(c,curvedComparisons));
 case 'EB20':return [...integratedCases(),...difficultCases()].map(c=>history(c,integratedComparisons)).concat(branchCases().map(setValued),reversalCases().map(setValued));
 default:throw Error('Unknown benchmark family '+id);
 }
}
