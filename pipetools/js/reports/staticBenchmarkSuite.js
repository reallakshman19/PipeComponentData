import {benchmarks} from '../../../src/validation/staticBenchmarkReferences.js';
import {professionalStaticCases} from '../../../src/validation/professionalStaticReferences.js';
import {extendedBenchmarks} from '../../../src/validation/staticBenchmarkExtensions.js';
import {captureRackPhysicalRoute} from '../../../src/engine/rack/physicalRoute.js';
import {solveRackProjectKernel} from '../../../src/engine/rack/rackProject.js';
import {createInitialSectionDesignerState} from '../sectionDesigner/state.js';
import {prepareNetworkStaticInput,runNetworkForeground} from '../network3d/ui.js';
import {solveLinkedRackStatic} from '../bundle/linkedRackStatic.js';
const titles=['Cantilever — six signed end loads','Fully restrained thermal expansion','Concentric reducer — tapered gravity response','Valve and flange — offset mass/COG','Branched route — nodal and distributed mass','Mixed 3D route — elbow, reducer, rigid components and spring'];
const bases=['Closed-form axial, torsion and bending','EAε and Eε','Tapered section integration and equilibrium','Rigid-body mass, offsets and equilibrium','Signed branch equilibrium and linear frame reference','Independent fine-mesh quadrature reference (approximate)'];
const dofs=['Fx','Fy','Fz','Mx','My','Mz'],axes=['ux','uy','uz','rx','ry','rz'],paths=['rack','network','linked'];
const clone=v=>JSON.parse(JSON.stringify(v));
function previous(b,i){
 const e=b.expected,relTol=b.id==='B6'?5e-5:1e-6;
 return {...b,title:titles[i],reference:bases[i],reactions:[{id:'A',vec:e.anchor}],reactionAbsTol:b.id==='B6'?2:1e-4,reactionRelTol:relTol,checks:[
 {key:'Mass',path:'results.totalMassKg',expected:e.mass,unit:'kg',relTol,absTol:1e-6},
 ...e.motion.map((expected,j)=>({key:e.tip+' '+axes[j],path:'results.nodeResults.'+e.tip+'.displacement.'+j,expected,unit:j<3?'mm':'rad',relTol,absTol:1e-8})),
 {key:'Nominal equivalent stress',path:'results.componentResults.'+e.stress[0]+'.nominalMaxEquivalentStressMPa',expected:e.stress[1],unit:'MPa',relTol:b.id==='B6'?1e-4:1e-5,absTol:1e-7},
 ...(e.spring==null?[]:[{key:'Spring V Fz',path:'results.nodeResults.V.reaction.2',expected:e.spring,unit:'N',relTol:5e-5,absTol:1e-6}])]};
}
export const staticValidationCases=()=>[...benchmarks.map(previous),...extendedBenchmarks,...professionalStaticCases];
function runLinkedPaths(b){
 const sd=createInitialSectionDesignerState(),line=sd.lines[0],id=line.id;
 const physicalRoute=captureRackPhysicalRoute({geom:clone(b.geometry),settings:clone(b.baseSettings),staticCaseId:'BENCH'},'BENCH');
 const project={...sd,lines:[{...line,physicalRoute}],selectedLineId:id,globalSettings:{...sd.globalSettings,...(b.bays?{bays:b.bays}:{})}};
 const state={sectionDesigner:project,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',sourceRackCaseId:'BASE',solverId:'spatial-frame-3d'},pipeCatalogRows:[],flangeCatalogRows:[]};
 const out={errors:{}},attempt=(name,fn)=>{try{out[name]=fn();if(!out[name]?.results)throw Error('Frame result unavailable.');}catch(e){out.errors[name]=e.message;}};
 attempt('rack',()=>{out.rackProject=solveRackProjectKernel(project);return out.rackProject.results.frameResults[id];});
 attempt('network',()=>runNetworkForeground(state,prepareNetworkStaticInput(state)).result);
 attempt('linked',()=>solveLinkedRackStatic(project).frame);
 return out;
}
export function staticBenchmarkSpecs(){
 return staticValidationCases().map(b=>{
  const checks=[];
  for(const workspace of paths){
   for(const {id,vec} of b.reactions)vec.forEach((expected,i)=>checks.push({key:workspace+' · '+id+' '+dofs[i],path:workspace+'.results.nodeResults.'+id+'.reaction.'+i,expected,unit:i<3?'N':'N·mm',workspace,kind:'SIGNED_REACTION',relTol:b.reactionRelTol??1e-6,absTol:b.reactionAbsTol??1e-4}));
   for(const row of b.checks??[])checks.push({...row,key:workspace+' · '+row.key,path:workspace+'.'+row.path,workspace,kind:'PHYSICAL_RESPONSE'});
   checks.push({key:workspace+' · mass ledger closure',path:workspace+'.results.massProperties.deltaKg',expected:0,unit:'kg',workspace,kind:'MASS_LEDGER',absTol:1e-6,relTol:0});
  }
  return {id:b.id,title:b.title,reference:b.reference,scope:'PHYSICAL_STATIC',inputs:{geometry:b.geometry,settings:b.baseSettings,bays:b.bays??null,hand:b.hand??null},run:()=>runLinkedPaths(b),assertions:[...checks,...(b.rackChecks??[])],observations:out=>({pathErrors:out.errors,workspaces:Object.fromEntries(paths.map(k=>[k,{status:out[k]?.status??'UNAVAILABLE',warnings:out[k]?.warnings??[]}]))})};
 });
}
