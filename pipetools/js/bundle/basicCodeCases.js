// Opt-in adapter of the existing native case contract. No new stress equations.
import {solveCommonCases} from '../../../src/engine/flexibility/staticDispatch.js';
import {settingsFor} from '../../../src/engine/frame/caseExecution.js';
import {B313_2022} from '../../../src/engine/frame/codeStress.js';
import {summarizeAssessments} from '../../../src/engine/frame/resultMeaning.js';
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const NOMINAL='NOMINAL_LINEAR_STATIC';
const categories=new Set(['OPERATING','SUSTAINED','OCCASIONAL','HYDROTEST']);
const stable=v=>Array.isArray(v)?v.map(stable):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
function mechanicalBasis(settings){
 const out={...settings};
 for(const k of ['thermalEnabled','caseThermalStrain','caseThermalFactor','caseOperateF','caseInstallF','tOperateOverrideF','tInstallOverrideF','tOperate','tInstall','thermalStrain'])delete out[k];
 if(out.memberCaseOverrides)out.memberCaseOverrides=Object.fromEntries(Object.entries(out.memberCaseOverrides).map(([id,v])=>[id,Object.fromEntries(Object.entries(v).filter(([k])=>!['thermalStrain','tOperate','tInstall'].includes(k)))]).filter(([,v])=>Object.keys(v).length));
 return out;
}
function unassessed(message){return {status:'NOT_ASSESSED',warnings:[message],result:null};}
export function assessBasicRoute({text,geometry,frameSettings,datumIds=[]}){
 if(typeof text!=='string'||!text.trim())return null;
 try{
  const spec=JSON.parse(text);
  if(!object(spec)||!spec.edition)return unassessed('Supply an explicit code edition and native case definitions.');
  const nominal=spec.edition===NOMINAL;
  if(!nominal&&spec.edition!==B313_2022)return unassessed('No implemented equation evaluator for '+spec.edition+'. Existing nominal results remain available.');
  if(datumIds.length)return unassessed('Free-expansion numerical datum is not a physical support. Code load-case assessment unavailable until physical boundary inputs are defined.');
  if(!Array.isArray(spec.cases)||!spec.cases.length||spec.cases.some(c=>!object(c)||typeof c.id!=='string'||!c.id.trim()||!categories.has(c.category)||c.settings!=null&&!object(c.settings))||new Set(spec.cases.map(c=>c.id)).size!==spec.cases.length)return unassessed('Supply unique native case IDs, explicit OPERATING/SUSTAINED/OCCASIONAL/HYDROTEST categories and settings.');
  const rawRanges=spec.ranges??[];
  const ids=new Set(spec.cases.map(c=>c.id));
  if(!Array.isArray(rawRanges)||rawRanges.some(r=>!object(r)||typeof r.id!=='string'||!r.id.trim()||!ids.has(r.from)||!ids.has(r.to)||r.from===r.to)||new Set(rawRanges.map(r=>r.id)).size!==rawRanges.length)return unassessed('Supply unique range IDs and two distinct defined endpoint case IDs.');
  const properties=spec.codeProperties??{},members=new Set(geometry.segments.map(s=>s.id));
  if(!object(properties)||Object.entries(properties).some(([id,p])=>!members.has(id)||!object(p)))return unassessed('Code properties must use exact modeled component IDs and explicit source property objects.');
  const model={...geometry,segments:geometry.segments.map(s=>({...s,meta:{...s.meta,...(properties[s.id]?{codeProperties:properties[s.id]}:{})}}))};
  const edition=nominal?null:spec.edition;
  const baseSettings={...frameSettings,codeEdition:edition};
  const cases=spec.cases.map(c=>({...c,settings:{...c.settings,codeEdition:edition}}));
  const effective=new Map(cases.map(c=>[c.id,settingsFor(baseSettings,c)]));
  const warnings=[],incomplete=new Map();
  for(const c of cases){
   const s=effective.get(c.id),reasons=[];
   if(c.category==='HYDROTEST'){
    const own=c.settings??{};
    if(!Number.isFinite(c.pressureMPa??own.pressureMPa??own.pressure?.internalMPa??own.casePressure?.internalMPa))reasons.push('Hydrotest pressure not explicitly supplied; inherited state is screening only.');
    if(!Number.isFinite(own.fluidDensityOverrideKgM3))reasons.push('Hydrotest fluid density not explicitly supplied; inherited mass state is screening only.');
    if(own.thermalEnabled!==false&&!Number.isFinite(own.caseOperateF))reasons.push('Hydrotest temperature or explicit thermal exclusion not supplied; inherited thermal state is screening only.');
   }
   if(s.contacts?.length||s.modalAnalysis||s.responseSpectrum)reasons.push('Advanced contact/dynamic analysis is outside this basic linear-static assessment.');
   // The simplified route has frozen, explicitly resolved E and thermal strain.
   // A changed temperature needs explicit matching case properties rather than
   // treating those frozen quantities as if they were temperature curves.
   for(const m of model.segments){if(m.type==='RIGID'||m.meta?.rigid===true)continue;const o=s.memberCaseOverrides?.[m.id]??{},op=s.caseOperateF??s.tOperateOverrideF??o.tOperate??m.meta?.tOperate,inst=s.caseInstallF??s.tInstallOverrideF??o.tInstall??m.meta?.tInstall;
    if(op!==m.meta?.tOperate||inst!==m.meta?.tInstall){if(!Number.isFinite(o.modulusMPa)&&!Number.isFinite(s.comparisonModulusMPa))reasons.push(m.id+': changed temperature requires a matching explicit modulus.');if(s.thermalEnabled!==false&&!Number.isFinite(o.thermalStrain)&&!Number.isFinite(s.caseThermalStrain))reasons.push(m.id+': changed temperature requires a matching explicit differential thermal strain.');}
   }
   if(reasons.length){incomplete.set(c.id,reasons);warnings.push(...reasons.map(w=>c.id+': '+w));}
  }
  // Be conservative: only a matching nonthermal input basis can retain the
  // owner's displacement-only declaration. Native recovery checks pressure,
  // reference modulus, actual endpoint geometry and factors again.
  const ranges=rawRanges.map(r=>{
   const compatible=same(mechanicalBasis(effective.get(r.from)),mechanicalBasis(effective.get(r.to)));
   if(r.displacementOnly===true&&!compatible)warnings.push(r.id+': changed nonthermal input basis; displacement-only declaration not established.');
   return {...r,displacementOnly:r.displacementOnly===true&&compatible,settings:{...r.settings,codeEdition:edition}};
  });
  if(cases.some(c=>{const s=effective.get(c.id);return s.contacts?.length||s.modalAnalysis||s.responseSpectrum;}))return unassessed('Advanced contact/dynamic definitions belong to the existing advanced workstation; basic nominal calculation retained.');
  const solved=solveCommonCases({geometry:model,baseSettings,cases,ranges});
  const result=solved.results??{};
  // The physical case engine intentionally omits unsupported equation rows.
  // Make coverage visible without inventing stress, allowance or utilization.
  for(const c of [...Object.values(result.cases??{}),...Object.values(result.ranges??{})]){
   // Native solved rows may be immutable and shared across cases. This adapter
   // owns only its presentation/assessment additions, not the solver's records.
   const original=c.members,related=rawRanges.find(r=>r.id===c.id),reasons=related?[...(incomplete.get(related.from)??[]),...(incomplete.get(related.to)??[])]:incomplete.get(c.id)??[];
   const missing=model.segments.filter(s=>!Object.hasOwn(original??{},s.id)&&!Object.keys(original??{}).some(id=>(c.frame?.results?.componentMesh?.[s.id]?.children??[]).includes(id)));
   if(!original||reasons.length||missing.length){
    c.members={...original};
    if(reasons.length){for(const [id,m] of Object.entries(c.members)){c.members[id]={...m,status:m.pressureDesign?.status==='FAILED'?'FAILED':'PARTIAL',...(m.codeStress?{codeStress:{...m.codeStress,ratio:null,status:'PARTIAL',warnings:[...(m.codeStress.warnings??[]),...reasons,'Numerical value uses supplied/frozen properties; utilization unavailable for the changed temperature basis.']}}:{})};}c.status=Object.values(c.members).some(m=>m.status==='FAILED')?'FAILED':'PARTIAL';}
    for(const s of missing)c.members[s.id]={category:c.category??'DISPLACEMENT_RANGE',status:'NOT_ASSESSED',codeStress:null,warnings:['No applicable equation result for this modeled component and case.']};
    if(original&&c.frame?.results?.codeAssessments===original)c.frame.results.codeAssessments=c.members;
   }
  }
  result.assessment=summarizeAssessments(result.cases,result.ranges);
  const coverage=model.segments.map(s=>{const family=s.meta?.rigid||s.type==='RIGID'?'RIGID':s.meta?.arc?'ELBOW':String(s.type??'PIPE').toUpperCase();const applicable=!nominal&&['PIPE','ELBOW'].includes(family);return {id:s.id,family,equationApplicability:applicable?'SUPPORTED_SUBSET':'NOT_ASSESSED',pressureApplicability:family==='PIPE'?'STRAIGHT_PIPE_ONLY':'NOT_ASSESSED',sourceRecorded:!!s.meta?.codeProperties?.allowableSource};});
  result.componentCoverage=coverage;
  if(coverage.some(m=>m.equationApplicability==='NOT_ASSESSED')&&result.assessment.codeStatus==='CALCULATED')result.assessment.codeStatus='PARTIAL';
  return {status:nominal?'NOMINAL_LINEAR_STATIC':'ASSESSED_WITH_LIMITATIONS',edition:spec.edition,methodId:solved.methodId,analysisMethod:solved.analysisMethod,inputs:{geometry:model,baseSettings,cases,ranges},result,warnings:[...warnings,...(solved.warnings??[]),nominal?'Explicit nominal linear-static cases; no edition-specific code utilization.':'Edition-specific equation subsets only; not a complete B31.3 compliance determination. Operating/hydrotest mechanical and pressure screening remain distinct.']};
 }catch(e){return unassessed(e.message+' — existing nominal result retained.');}
}

// Recover the same solved loop centerline, not a new nominal geometry.
// Bundle cases use actual line mass inputs, never the total operating rate as dry steel.
export function assessLoopCode({text,basis,dryKgM,startFt=0,endFt,fluidDensityKgM3,insulationMm,insulationDensityKgM3,pressureMPa,pressureAxialBasis,bundle=false}={}){
 if(typeof text!=='string'||!text.trim())return null;
 if(!basis?.geometry||!basis.frameSettings)return unassessed('Physical route and material solution unavailable; legacy or incomplete loop screen retained.');
 if(pressureMPa!=null&&(!Number.isFinite(pressureMPa)||pressureMPa<0))return unassessed('Invalid entered base internal pressure; correct the pressure or explicitly clear it. Existing separate calculation remains available.');
 const {geometry,frameSettings}=loopCaseBasis({basis,dryKgM,startFt,endFt,fluidDensityKgM3,insulationMm,insulationDensityKgM3,bundle,pressureMPa,pressureAxialBasis});
 const assessed=assessBasicRoute({text,geometry,frameSettings,datumIds:basis.datumIds});
 if(assessed&&bundle&&pressureMPa==null)assessed.warnings=[...(assessed.warnings??[]),'Base internal pressure unspecified; cases without explicit pressure retain an unknown pressure basis, not a confirmed zero.'];
 return assessed;
}

// Same developed route and mass authority as optional code assessment; rotation is proper about Z.
function loopCaseBasis({basis,dryKgM,startFt=0,endFt,fluidDensityKgM3,insulationMm,insulationDensityKgM3,bundle,pressureMPa,pressureAxialBasis}){
 const dir=endFt==null?1:Math.sign(endFt-startFt),origin=startFt*304.8;
 const position=v=>[origin+dir*v[0],dir*v[1],v[2]],vector=v=>[dir*v[0],dir*v[1],v[2]];
 const geometry={...basis.geometry,nodes:basis.geometry.nodes.map(n=>{const [x,y,z]=position([n.x,n.y,n.z]);return {...n,x,y,z};}),segments:basis.geometry.segments.map(s=>({...s,meta:{...s.meta,...(Number.isFinite(dryKgM)?{massKgPerM:dryKgM}:{}),...(s.meta?.arc?{arc:{...s.meta.arc,centerMm:position(s.meta.arc.centerMm),normal:vector(s.meta.arc.normal)}}:{})}}))};
 const frameSettings={...basis.frameSettings,...(bundle?{accelerationMmS2:[0,0,-9806.65],fluidDensityKgM3,insulationMm,insulationDensityKgM3}:{} ),...(Number.isFinite(pressureMPa)&&pressureMPa>=0?{pressure:{internalMPa:pressureMPa,externalMPa:0,axialBasis:pressureAxialBasis??'UNSPECIFIED'}}:{})};
 return {geometry,frameSettings};
}
// Actual concurrent signed equilibrium, separate from empirical bent loads and nominal allowables.
export function bundleOperatingCases({basis,dryKgM,startFt,endFt,fluidDensityKgM3,insulationMm,insulationDensityKgM3,pressureMPa,pressureAxialBasis}={}){
 if(!basis?.geometry||!basis.frameSettings||basis.datumIds?.length)return unassessed('Combined mechanical load case requires a physical route and restraints; separate existing screens retained.');
 if(pressureMPa!=null&&(!Number.isFinite(pressureMPa)||pressureMPa<0))return unassessed('Invalid internal pressure; separate existing screens retained.');
 try{
  const {geometry,frameSettings}=loopCaseBasis({basis,dryKgM,startFt,endFt,fluidDensityKgM3,insulationMm,insulationDensityKgM3,bundle:true,pressureMPa,pressureAxialBasis});
  const baseSettings=frameSettings;
  const cases=[{id:'OPERATING',category:'OPERATING',settings:{thermalEnabled:true}},{id:'SUSTAINED',category:'SUSTAINED',settings:{thermalEnabled:false}}];
  const result=solveCommonCases({geometry,baseSettings,cases});
  return {status:result.status,geometry,baseSettings,cases,result,warnings:[...(result.warnings??[]),...(pressureMPa==null?['Internal pressure not supplied; concurrent gravity/thermal results omit pressure, not a confirmed zero-pressure case.']:[]),'Operating-temperature stiffness retained for sustained screen. No separate hydrotest temperature or pressure inferred. Nominal linear static, not code utilization.']};
 }catch(e){return unassessed('Combined load case: '+e.message);}
}
