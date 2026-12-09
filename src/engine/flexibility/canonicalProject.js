// Canonical project adapter. No call to frame assembly or mesh generation.
import {solveFlexibility} from './solveFlexibility.js';
import {physicalPath,physicalSection} from './physicalMember.js';
import {add,sub,scale,cross,finite} from './vector.js';
import {applyMemberCatalogSection} from '../props/catalogSection.js';
import {liveCatalogMember} from '../project/catalogAuthority.js';
import {parentMember,sliceSection,sectionBasis} from '../adapters/memberPartition.js';
import {sectionForSegment,massForSegment} from '../props/sectionProps.js';
import {resolveMassInputs} from '../props/massInputBasis.js';
import {resolveMaterialProperties} from '../props/materialProps.js';
import {resolveOwnedMasses} from '../frame/componentMassOwnership.js';
import {modelRestraint,DOF_KEYS} from '../frame/supportPresets.js';
import {prepareFrameCase} from '../frame/frameCaseInputs.js';
import {normalizeMomentKeys,applyNodeLoadTerms,partitionNodeLoadTerms} from '../frame/nodalLoads.js';
import {centerDefinition} from '../frame/physicalMemberMesh.js';
import {memberPressure,pressureCombinedStress} from '../frame/pressureStress.js';
import {resolvePressureThrusts} from '../frame/pressureThrust.js';
import {pressureActionOwnership} from '../frame/pressureActionOwnership.js';
import {reactionSchedule,equipmentSchedule} from '../frame/staticResults.js';
import {physicalExtrema} from './physicalExtrema.js';
import {physicalRange} from './physicalRange.js';
import {settingsFor} from '../frame/caseExecution.js';
const xyz=n=>[n.x,n.y,n.z],present=v=>v!==undefined&&v!==null&&v!=='',positive=v=>Number.isFinite(v)&&v>0;
const unique=a=>[...new Set(a)];
function catalogMember(source,settings,warn){
 const m=liveCatalogMember({...source,type:String(source.type??'PIPE').toUpperCase()},settings),interval=m.meta?.sourceInterval;
 const partitioned=interval&&m.meta?.useCatalogSection===true;
 const r=applyMemberCatalogSection(partitioned?parentMember(m):m,settings.componentRows??[]);
 r.warnings.forEach(v=>warn(m.id,v));
 const p=partitioned?{...r.member,meta:{...r.member.meta,sourceSection:sectionBasis(r.member)}}:r.member;
 return partitioned?sliceSection(p,...interval):p;
}
function mechanicalProperties(s,settings,warn){
 const m=s.meta??{},sec=sectionForSegment(s,settings),material=s.material||settings.defaultMaterial;
 const op=settings.caseOperateF??settings.tOperateOverrideF??m.tOperate??settings.tOperate??null;
 const inst=settings.caseInstallF??settings.tInstallOverrideF??m.tInstall??settings.tInstall??null;
 const th=resolveMaterialProperties(material??'',op,inst,{...m.materialOptions,rangePolicy:m.materialRangePolicy??settings.materialRangePolicy??'unavailable',allowFamilyScreening:m.allowFamilyScreening??settings.allowFamilyScreening,materialCurves:m.materialCurves??settings.materialCurves?.[material]??m.materialOptions?.materialCurves});
 const sourceE=m.thermalDerived&&!m.explicitModulusOverride?settings.modulusMPa:m.modulusMPa??settings.modulusMPa;
 const sourceStrain=m.thermalDerived&&!m.explicitStrainOverride?settings.thermalStrain:m.thermalStrain??settings.thermalStrain;
 const E=settings.comparisonModulusMPa??sourceE??th.E_MPa;
 // The shared Properties editor exposes this configurable screening assumption.
 const poisson=m.poisson??settings.poisson??.3,G=m.shearModulusMPa??settings.shearModulusMPa??(E/(2*(1+poisson)));
 if(!present(m.poisson)&&!present(settings.poisson)&&!present(m.shearModulusMPa)&&!present(settings.shearModulusMPa))warn(s.id,'Poisson ratio 0.3 screening setting; editable in Properties.');
 if(!positive(E)||!positive(G)||!Number.isFinite(poisson)||poisson<=-1||poisson>=.5)throw Error(s.id+': elastic/shear properties unavailable.');
 const thermalRequested=settings.thermalEnabled!==false&&(settings.caseThermalFactor??1)!==0;
 const strain=settings.caseThermalStrain??sourceStrain??th.thermalStrain;
 if(!present(sourceE)&&!present(settings.comparisonModulusMPa))th.warnings.filter(v=>!v.startsWith('Differential thermal')).forEach(v=>warn(s.id,v));
 if(thermalRequested&&!Number.isFinite(strain))warn(s.id,'Thermal expansion unavailable; known mechanical loads only.');
 const scalar=settings.pressureMPa??m.pressureMPa,mode=settings.pressureAxialBasis??m.pressureAxialBasis;
 const pressureSettings=present(scalar)&&!settings.pressure&&!settings.casePressure&&!m.pressure?{...settings,pressure:{internalMPa:scalar,axialBasis:mode==='MEMBRANE'?'MEMBRANE_ONLY':mode==='ALREADY_IN_FRAME'?'AXIAL_INCLUDED_IN_FRAME':mode??'UNSPECIFIED'}}:settings;
 const pressure=memberPressure(s,sec,E,poisson,pressureSettings);
 pressure.warnings.forEach(v=>warn(s.id,v));
 const section={E,G,OD:sec.nominalOD,wall:sec.effectiveWall,factor:sec.factor};
 if(sec.taper)section.end={OD:sec.taper.end.od,wall:sec.taper.end.effectiveWall};
 return {section,thermalStrain:(thermalRequested&&Number.isFinite(strain)?strain*(settings.caseThermalFactor??1):0)+(pressure.state?.extensionStrain??0),pressure:pressure.state,materialBasis:{material:material??null,E:present(sourceE)?'USER_OVERRIDE':th.modulusBasis,strain:present(sourceStrain)?'USER_OVERRIDE':th.expansionBasis,operatingF:op,installationF:inst,poisson},sec};
}
function massInput(s,L,settings,warn){
 const m=s.meta??{},basis=resolveMassInputs(m,settings),dryKnown=present(m.massKg)||present(m.massKgPerM)||basis.density.value!==null;
 if(!dryKnown)warn(s.id,'Dry density or component weight unknown; dry contribution omitted, not assumed zero.');
 // Prevent legacy mass helper's steel-density fallback from injecting an unknown physical load.
 const safe={...s,meta:{...m,...(!dryKnown?{densityKgM3:0}:{})}};
 const mass=massForSegment(safe,L,settings);
 for(const issue of mass.inputIssues)warn(s.id,issue);
 return {...mass,inputBasis:basis,steelKg:dryKnown?mass.steelKg:null,knownDryKg:mass.steelKg};
}
function nodeInput(n,settings,g,thrust,terms,warn){
 const m=n.meta??{},o=settings.nodeOverrides?.[n.id]??{},base=modelRestraint(n),mf=settings.caseMechanicalFactor??1;
 const loads=applyNodeLoadTerms(normalizeMomentKeys(settings.includeNodeLoads===false?{}:m.loads,o.loads),n.id,terms);
 const movement=settings.includeMovements===false?{}:{...m.movement,...o.movement},springs={...m.springs,...o.springs},supports={};
 for(const k of DOF_KEYS){const stiffness=springs[k],fixed=(o.restraint?.[k]??base[k])===true||movement[k]!=null;
  if(fixed)supports[k]={value:(movement[k]??0)*mf};else if(stiffness!=null&&stiffness!==0)supports[k]={value:0,stiffness};
 }
 const mass=o.massKg??m.massKg??0;if(!Number.isFinite(mass)||mass<0)throw Error(n.id+': invalid nodal mass');
 let load=DOF_KEYS.map((k,i)=>mf*(loads[k]??0)+(i<3?g[i]*mass/1000+(thrust.loads.get(n.id)?.[i]??0):(thrust.moments.get(n.id)?.[i-3]??0)));
 let totalMassKg=mass;
 for(const p of m.componentPointMasses??[]){if(!Number.isFinite(p.massKg)||p.massKg<0||!finite(p.offsetMm,3))throw Error(n.id+': invalid nodal COG mass');const f=scale(g,p.massKg/1000);load=add(load,[...f,...cross(p.offsetMm,f)]);totalMassKg+=p.massKg;}
 if(m.analysisDatum===true)warn(n.id,'Source analysis datum is not a verified physical support.');
 return {id:n.id,xyz:xyz(n),load,supports,totalMassKg};
}
export function compileCanonicalFlexibility(geometry,settings={}){
 const warnings=[],warn=(id,msg)=>warnings.push(id+': '+msg),source=prepareFrameCase(geometry,settings);
 warnings.push(...(geometry.warnings??[]),...source.warnings);
 const mf=settings.caseMechanicalFactor??(settings.loadCase==='THERMAL_ONLY'?0:1);
 settings={...settings,caseMechanicalFactor:mf,caseThermalFactor:settings.caseThermalFactor??(settings.loadCase==='MECHANICAL_ONLY'?0:1)};
 const rawG=settings.accelerationMmS2??[0,0,-9806.65];
 if(!finite(rawG,3)||!Number.isFinite(mf))throw Error('Invalid load factor or acceleration');
 if(settings.accelerationMmS2==null)warnings.push('Gravity convention [0,0,-9806.65] mm/s²; editable in Properties/Loads.');
 const g=scale(rawG,mf),original=source.geometry,sourceNodes=new Map(original.nodes.map(n=>[n.id,n]));
 const segments=original.segments.map(s=>catalogMember(s,settings,warn)),model={...original,segments};
 const owned=resolveOwnedMasses(segments,sourceNodes,settings);warnings.push(...owned.warnings);
 const thrust=resolvePressureThrusts(settings,sourceNodes,3,model);
 warnings.push(...thrust.warnings);settings={...settings,pressureActionOwnership:pressureActionOwnership(model,thrust.records,settings)};
 const terms=partitionNodeLoadTerms(settings.nodeLoadTerms??[],sourceNodes);warnings.push(...terms.warnings);
 const nodes=original.nodes.map(n=>nodeInput(n,settings,g,thrust,terms.terms,warn)),members=[],records={};
 for(const originalMember of segments){
  const ownedEntry=owned.byMember.get(originalMember.id),massSource=ownedEntry.mass,m={...originalMember.meta,...ownedEntry.meta,massKg:massSource.massKg??undefined,massKgPerM:massSource.massKgPerM??undefined};
  const s={...originalMember,meta:m},a=sourceNodes.get(s.startNodeId),b=sourceNodes.get(s.endNodeId);
  if(!a||!b)throw Error(s.id+': endpoint unavailable');
  const delta=sub(xyz(b),xyz(a)),rigid=s.type==='RIGID'||m.rigid===true,arc=m.arc?{center:m.arc.centerMm,normal:m.arc.normal,sweepRad:m.arc.sweepRad}:undefined;
  const p={id:s.id,a:a.id,b:b.id,rigid,...(arc?{arc}:{})},path=physicalPath(p,xyz(a),xyz(b),1e-8),L=path.L;
  const center=centerDefinition(s,arc?path.tangent(0):delta,settings);
  let mass,mech=null;
  if(rigid){
   const input=resolveMassInputs(m,settings),dry=m.massKg??(present(m.massKgPerM)?m.massKgPerM*L/1000:null);
   const fluid=m.fluidMassKg??(present(m.fluidVolumeMm3)&&input.fluid.value!==null?m.fluidVolumeMm3*1e-9*input.fluid.value:null);
   if(dry===null)warn(s.id,'Rigid dry mass unavailable; known loads only.');
   if(fluid===null&&input.fluid.value!==0)warn(s.id,'Rigid fluid mass unavailable; known loads only.');
   if(input.thickness.value!==0)warn(s.id,'Rigid insulation mass unavailable unless separately represented.');
   const total=(dry??0)+(fluid??0);if(!Number.isFinite(total)||total<0)throw Error(s.id+': invalid rigid mass');
   mass={steelKg:dry,fluidKg:fluid,insKg:null,totalKg:total};
   const f=center?.fraction??settings.rigidMassCenterFraction??.5,offset=center?.offset??[0,0,0];
   if(!center)warn(s.id,'Rigid COG fraction '+f+' is a configurable screening assumption.');
   const force=scale(g,total/1000);p.pointLoads=[{stationMm:L*f,forceN:force,momentNmm:cross(offset,force)}];
  }else{
   mech=mechanicalProperties(s,settings,warn);Object.assign(p,{section:mech.section,thermalStrain:mech.thermalStrain,bendFlexibility:m.bendingFlexibility??settings.bendingFlexibility,bodyStiffness:m.componentStiffness});
   if(m.bendFactors){const df=m.bendFactors,n=arc?.normal??m.localPlaneNormal;if(finite(n,3)&&positive(df.flexibilityInPlane)&&positive(df.flexibilityOutOfPlane))p.directionalBending={normal:n,inPlane:df.flexibilityInPlane,outOfPlane:df.flexibilityOutOfPlane};else warn(s.id,'Incomplete directional bend factors; nominal isotropic flexibility retained.');}
   if(['ELBOW','BEND','ARC'].includes(s.type)&&!arc)warn(s.id,'No actual arc geometry; source chord used as nominal screening.');
   if(['TEE','OLET'].includes(s.type)&&!m.componentStiffness)warn(s.id,'Junction local flexibility unavailable; connected centerline mechanics only.');
   mass=massInput(s,L,settings,warn);const pointDry=center?mass.knownDryKg:0;
   p.q=scale(g,(mass.totalKg-pointDry)/L/1000);
   if(!arc&&mass.massVariationKg?.some(v=>v!==0)&&!center)p.qVariation=g.map(v=>mass.massVariationKg.map(k=>v*k/L/1000));
   if(center){const force=scale(g,pointDry/1000);p.pointLoads=[{stationMm:center.fraction*L,forceN:force,momentNmm:cross(center.offset,force)}];if(mass.massVariationKg?.some(v=>v!==0))warn(s.id,'Variable section plus explicit dry COG: remaining distributed mass treated as uniform.');}
   if(m.rigidEndOffsetsMm?.some(v=>v>0))warn(s.id,'Rigid end-arm compliance correction not yet applied.');
  }
  massSource.warnings?.forEach(v=>warn(s.id,v));members.push(p);records[s.id]={type:s.type,lengthMm:L,material:mech?.materialBasis??null,section:mech?.section??null,pressure:mech?.pressure??null,mass:{...mass,basis:massSource.basis,source:massSource.source,catalogRowId:massSource.catalogRowId},loads:{q:p.q??[0,0,0],pointLoads:p.pointLoads??[],thermalStrain:p.thermalStrain??0}};
 }
 for(const link of settings.rigidLinks??geometry.rigidLinks??[]){if(link.enabled===false)continue;members.push({id:link.id??'rigid:'+link.masterNodeId+':'+link.slaveNodeId,a:link.masterNodeId,b:link.slaveNodeId,rigid:true});}
 if(settings.contacts?.length)warnings.push('Unilateral contact/friction not solved by this static linear method; no fictitious bearing restraints added.');
 if(geometry.junctions?.length||settings.constraints?.length)warnings.push('Explicit joint/constraint mechanics not represented; inspect resulting connectivity.');
 if(settings.wind||segments.some(s=>s.meta?.wind))warnings.push('Wind load not compiled by this method; apply explicit nodal loads.');
 return {project:{units:'N-mm-MPa',nodes,members},records,warnings:unique(warnings),pressureActions:thrust.records};
}
export function solveCanonicalFlexibility(geometry,settings={}){
 try{
  const compiled=compileCanonicalFlexibility(geometry,settings),out=solveFlexibility(compiled.project,settings.flexibilityOptions);
  const warnings=unique([...compiled.warnings,...out.warnings]);
  if(!out.results)return {...out,warnings,results:{inputRecords:compiled.records,physicalProject:compiled.project}};
  for(const m of compiled.project.members){const result=out.results.memberResults[m.id],record=compiled.records[m.id];if(!result||!record)continue;
   result.input=record;
   result.extrema=physicalExtrema(result,settings.flexibilityOptions);
   if(!m.rigid)for(const row of result.stations){const s=physicalSection(m,row.stationMm/result.lengthMm),torsion=s.OD?row.torsionNmm*s.OD/(2*s.J):null;row.nominalEquivalentStressMPa=Number.isFinite(torsion)&&Number.isFinite(row.nominalBendingMPa)?Math.hypot(Math.abs(row.nominalAxialMPa)+row.nominalBendingMPa,Math.sqrt(3)*torsion):null;}
   const stress=result.stations.map(s=>s.nominalEquivalentStressMPa).filter(Number.isFinite);result.sampledNominalVMMPa=stress.length?Math.max(...stress):null;
   if(record.pressure&&!m.rigid&&!m.section.end)for(const row of result.stations){const s=physicalSection(m,row.stationMm/result.lengthMm);row.pressureCombined=pressureCombinedStress({A:s.A,Z:s.I/(s.OD/2),nominalOD:s.OD},{axialN:row.axialN,torsionNmm:row.torsionNmm,bendingResultantNmm:row.bendingNmm},record.pressure);}
  }
  for(const n of compiled.project.nodes){const result=out.results.nodeResults[n.id];result.fixed=Object.entries(n.supports).filter(([,s])=>s.stiffness==null).map(([k])=>k);result.springs=DOF_KEYS.map(k=>n.supports[k]?.stiffness??0);}
  return {...out,status:warnings.length?'PARTIAL':out.status,warnings,results:{...out.results,inputRecords:compiled.records,physicalProject:compiled.project,pressureActions:compiled.pressureActions,totalMassKg:Object.values(compiled.records).reduce((a,m)=>a+m.mass.totalKg,0)+compiled.project.nodes.reduce((a,n)=>a+n.totalMassKg,0)}};
 }catch(e){return {methodId:'PHYSICAL_FORCE_FLEXIBILITY_3D',status:'UNDEFINED',warnings:[e.message],results:{}};}
}
export function solveFlexibilityCases({geometry,baseSettings={},cases=[],ranges=[]}={}){
 const definitions=cases.length?cases:[{id:'BASE',settings:baseSettings,settingsBasis:'RESOLVED'}],results=Object.create(null),warnings=[];
 for(const c of definitions){if(!c.id||Object.hasOwn(results,c.id)){warnings.push('Missing or duplicate case ID.');continue;}const effectiveSettings=settingsFor(baseSettings,c),frame=solveCanonicalFlexibility(geometry,effectiveSettings);results[c.id]={id:c.id,category:c.category??'OPERATING',status:frame.status,effectiveSettings,frame,warnings:frame.warnings};}
 const frames=Object.values(results).map(c=>c.frame),status=frames.length&&frames.every(f=>f.status==='CALCULATED')?'CALCULATED':frames.some(f=>f.results?.nodeResults)?'PARTIAL':'UNDEFINED';
 const rangeResults=Object.fromEntries(ranges.filter(c=>c?.id).map(c=>[c.id,physicalRange(c,results)]));
 const byCase=Object.fromEntries(Object.entries(results).map(([id,c])=>[id,c.frame]));
 return {methodId:'PHYSICAL_FORCE_FLEXIBILITY_CASES',status:status==='CALCULATED'&&Object.keys(rangeResults).length?'PARTIAL':status,warnings,results:{cases:results,ranges:rangeResults,reactionSchedule:reactionSchedule(geometry,byCase),equipment:equipmentSchedule(geometry,byCase,baseSettings.nozzleDefinitions??[])}};
}
