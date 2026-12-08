import { solveEquipmentProjectKernel } from '../equipment/equipmentProject.js';
import { solveSpatialFrameKernel } from './solveSpatialFrame.js';
import { recoverMemberSections } from './memberRecovery.js';
import { circularSection } from '../props/sectionProps.js';
import { pressureDesignThickness } from './pressureStress.js';

const finite=v=>typeof v==='number'&&Number.isFinite(v);
const positive=v=>finite(v)&&v>0;
const id=v=>typeof v==='string'&&v.trim().length>0;
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
function mergeSettings(base={},patch={}){
  const nodeOverrides={};
  for(const k of new Set([...Object.keys(base.nodeOverrides??{}),...Object.keys(patch.nodeOverrides??{})])){
    const a=base.nodeOverrides?.[k]??{},b=patch.nodeOverrides?.[k]??{};
    nodeOverrides[k]={...a,...b};
    for(const prop of ['loads','springs','movement','restraint'])nodeOverrides[k][prop]={...a[prop],...b[prop]};
  }
  const pressureOverrides={};
  for(const k of new Set([...Object.keys(base.pressureOverrides??{}),...Object.keys(patch.pressureOverrides??{})]))pressureOverrides[k]={...base.pressureOverrides?.[k],...patch.pressureOverrides?.[k]};
  return {...base,...patch,pressure:{...base.pressure,...patch.pressure},nodeOverrides,pressureOverrides};
}
function compatible(a,b){
  if(!a||!b||a.sourceMemberId!==b.sourceMemberId||a.recoveryInput.lengthMm!==b.recoveryInput.lengthMm||a.recoveryInput.offsetMm!==b.recoveryInput.offsetMm||
    JSON.stringify(a.localAxes)!==JSON.stringify(b.localAxes)||a.section.nominalOD!==b.section.nominalOD||a.section.nominalWall!==b.section.nominalWall||a.section.effectiveWall!==b.section.effectiveWall||a.areaMm2!==b.areaMm2||a.sectionModulusMm3!==b.sectionModulusMm3)throw Error('Member geometry/axes differ between load states; signed range unavailable.');
}
function difference(a,b){
  compatible(a,b);const x=a.recoveryInput,y=b.recoveryInput;
  const points=new Map();
  for(const [p,sign] of [[x.pointLoads,1],[y.pointLoads,-1]])for(const q of p){
    const z=points.get(q.positionMm)??{positionMm:q.positionMm,forceN:[0,0,0],momentNmm:[0,0,0]};
    for(let i=0;i<3;i++){z.forceN[i]+=sign*q.forceN[i];z.momentNmm[i]+=sign*q.momentNmm[i];}points.set(q.positionMm,z);
  }
  return {...x,endForces:sub(x.endForces,y.endForces),distributedLoad:sub(x.distributedLoad,y.distributedLoad),pointLoads:[...points.values()]};
}
function indicesFor(e,profile,category){
  const p=profile.indices?.[category]??{};
  const straight=e.type==='PIPE';
  const keys=['axial','inPlane','outOfPlane','torsion'];
  const indices=Object.fromEntries(keys.map(k=>[k,p[k]??(straight?1:null)]));
  const missing=keys.filter(k=>!positive(indices[k]));
  return {indices,missing,basis:p.source??(straight?'STRAIGHT_PIPE_UNITY':'UNSPECIFIED'),source:p.source??null};
}
function sectionBasis(e,profile){
  const method=profile.sectionWallBasis??'FRAME_EFFECTIVE';
  if(method==='FRAME_EFFECTIVE')return {A:e.areaMm2,Z:e.sectionModulusMm3,wall:e.section.effectiveWall,basis:method};
  if(method==='NOMINAL_MINUS_CORROSION'){
    if(!finite(profile.corrosionMm)||profile.corrosionMm<0)throw Error('Explicit corrosion required for nominal-minus-corrosion stress section.');
    const s=circularSection({od:e.section.nominalOD,wall:e.section.nominalWall,corrosion:profile.corrosionMm});
    if(!s)throw Error('Invalid stress-recovery wall.');return {A:s.area,Z:s.sectionModulus,wall:s.effectiveWall,basis:method};
  }
  if(method==='NOMINAL'){const s=e.section.nominalSection;return {A:s.area,Z:s.sectionModulus,wall:s.nominalWall,basis:method};}
  throw Error('Unknown stress wall basis.');
}
function evaluate(e,input,profile,category,allowable,pressureForceN=0){
  const basis=indicesFor(e,profile,category),section=sectionBasis(e,profile);
  const missing=[...basis.missing.map(k=>'index:'+k)];
  if(!positive(allowable))missing.push('allowableMPa');
  if(!id(profile.source))missing.push('allowableSource');
  if(!id(profile.codeEdition))missing.push('codeEdition');
  if(!id(basis.basis)||basis.basis==='UNSPECIFIED'||(!basis.source&&e.type!=='PIPE'))missing.push('indexSource');
  if(pressureForceN===null)missing.push('pressureAxialBasis');
  if(basis.missing.length||pressureForceN===null)return {status:'PARTIAL',stressMPa:null,ratio:null,allowableMPa:allowable??null,missing,indices:basis,section};
  const recovery=recoverMemberSections({...input,section,indexed:{...basis.indices,axialOffsetN:pressureForceN}});
  const peak=recovery.indexedGoverning,stressMPa=peak.indexedStressMPa,ratio=positive(allowable)?stressMPa/allowable:null;
  return {status:ratio!=null&&ratio>1?'EXCEEDS':missing.length?'PARTIAL':'WITHIN_SCREEN',stressMPa,ratio,allowableMPa:allowable??null,
    positionMm:peak.positionMm+input.offsetMm,components:{axialMPa:peak.indexedAxialMPa,bendingMPa:peak.indexedBendingMPa,torsionMPa:peak.indexedTorsionMPa},
    indices:basis,section,pressureForceN,missing,source:profile.source??null,codeEdition:profile.codeEdition??null};
}
function pressureForce(e){
  if(!e.pressure)return null;
  if(e.pressure.axialMembraneMPa===null)return null;
  return e.pressure.axialMembraneMPa*e.areaMm2;
}
function getProfile(project,e,combo){
  const p=project.stressBasis??{},s=project.memberStressBasis?.[e.sourceMemberId]??{},m=project.memberStressBasis?.[combo.memberId]??{},c=combo.stressBasis??{};
  const present=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!=null&&v!==''));
  const result={...present(p),...present(s),...present(m),...present(c)};
  result.indices={};
  for(const k of ['SUSTAINED','DISPLACEMENT','OCCASIONAL'])result.indices[k]={...p.indices?.[k],...s.indices?.[k],...m.indices?.[k],...c.indices?.[k]};
  return result;
}
function checkFrame(frame){
  if(!frame||frame.status!=='CALCULATED'||frame.results?.contactConverged===false)throw Error('Complete solved load state unavailable; partial contact/load stage not used for full-load comparison.');
  return frame.results.elementResults;
}
export function solveStressProjectKernel({geometry,project={}}={}){
  const frames=Object.create(null),caseKinds=Object.create(null),combinations=Object.create(null),warnings=[];
  for(const c of project.cases??[]){
    if(!id(c?.id)||Object.hasOwn(frames,c.id)){warnings.push('Duplicate or missing case ID.');continue;}
    const settings=mergeSettings(project.frameSettings,c.settings);
    if(c.settings?.pressure)settings.casePressure={...c.settings.pressure,...c.settings.casePressure};
    caseKinds[c.id]=c.kind;
    if(c.kind==='SUSTAINED'||c.kind==='OCCASIONAL'){settings.loadCase='MECHANICAL_ONLY';settings.includeMovements=false;}
    else if(c.kind==='OPERATING')settings.loadCase='OPERATING';
    else if(c.kind==='THERMAL_ONLY')settings.loadCase='THERMAL_ONLY';
    else{frames[c.id]={status:'UNDEFINED',warnings:['Unknown load case kind.']};continue;}
    try{frames[c.id]=solveSpatialFrameKernel(geometry,settings);}catch(e){frames[c.id]={status:'UNDEFINED',warnings:[e.message]};}
    if(frames[c.id].status!=='CALCULATED')warnings.push(c.id+': '+(frames[c.id].warnings??[]).join('; '));
  }
  for(const c of project.combinations??[]){
    if(!id(c?.id)||Object.hasOwn(combinations,c.id)){warnings.push('Duplicate or missing combination ID.');continue;}
    const records=Object.create(null);
    try{
      const a=checkFrame(frames[c.caseId]),b=c.referenceCaseId?checkFrame(frames[c.referenceCaseId]):null;
      const category=c.category;
      if(!['SUSTAINED','DISPLACEMENT','OCCASIONAL'].includes(category))throw Error('Unknown stress combination category.');
      if(category==='SUSTAINED'&&caseKinds[c.caseId]!=='SUSTAINED')throw Error('Select a sustained load state for sustained evaluation.');
      if(category==='OCCASIONAL'&&(caseKinds[c.caseId]!=='OCCASIONAL'||caseKinds[c.referenceCaseId]!=='SUSTAINED'))throw Error('Occasional evaluation needs a combined occasional state and a sustained reference.');
      if(category!=='SUSTAINED'&&!b)throw Error('A reference solved load state is required.');
      if(b&&(Object.keys(a).length!==Object.keys(b).length||Object.keys(a).some(k=>!Object.hasOwn(b,k))))throw Error('Case meshes differ.');
      for(const [k,e] of Object.entries(a)){
        try{
          const p=getProfile(project,e,{...c,memberId:k}),pressure=e.pressure;
          let rec;
          if(category==='SUSTAINED')rec=evaluate(e,e.recoveryInput,p,'SUSTAINED',p.hotAllowableMPa,pressureForce(e));
          if(category==='DISPLACEMENT'){
            const input=difference(e,b[k]);
            const allow=positive(p.displacementAllowableMPa)?p.displacementAllowableMPa:positive(p.coldAllowableMPa)&&positive(p.hotAllowableMPa)&&positive(p.stressRangeFactor)?p.stressRangeFactor*(1.25*p.coldAllowableMPa+.25*p.hotAllowableMPa):null;
            rec=evaluate(e,input,p,'DISPLACEMENT',allow,0);
            rec.allowableBasis=positive(p.displacementAllowableMPa)?'EXPLICIT_RANGE_ALLOWABLE':'BASIC_RANGE_EXPRESSION_NO_SUSTAINED_MARGIN';
            if(e.pressure?.internalMPa!==b[k].pressure?.internalMPa||e.pressure?.externalMPa!==b[k].pressure?.externalMPa||e.pressure?.axialBasis!==b[k].pressure?.axialBasis){rec.warnings=['Pressure changes between states; force range includes pressure extension but local membrane fatigue range is not included.'];if(rec.status==='WITHIN_SCREEN')rec.status='PARTIAL';}
          }
          if(category==='OCCASIONAL'){
            const allow=positive(p.occasionalAllowableMPa)?p.occasionalAllowableMPa:positive(p.hotAllowableMPa)&&positive(p.occasionalFactor)?p.hotAllowableMPa*p.occasionalFactor:null;
            const sustained=evaluate(b[k],b[k].recoveryInput,p,'SUSTAINED',p.hotAllowableMPa,pressureForce(b[k]));
            const extra=evaluate(e,difference(e,b[k]),p,'OCCASIONAL',allow,0);
            const sum=sustained.stressMPa!=null&&extra.stressMPa!=null?sustained.stressMPa+extra.stressMPa:null;
            const missing=[...new Set([...sustained.missing,...extra.missing])];
            const ratio=sum!=null&&positive(allow)?sum/allow:null;
            rec={status:ratio!=null&&ratio>1?'EXCEEDS':ratio===null||missing.length?'PARTIAL':'WITHIN_SCREEN',stressMPa:sum,ratio,allowableMPa:allow??null,missing,sustained,increment:extra,basis:'CONSERVATIVE_SUM_OF_MEMBER_MAXIMA'};
            if(e.pressure?.internalMPa!==b[k].pressure?.internalMPa||e.pressure?.externalMPa!==b[k].pressure?.externalMPa||e.pressure?.axialBasis!==b[k].pressure?.axialBasis){rec.warnings=['Noncoincident pressure basis; occasional membrane increment not included.'];if(rec.status==='WITHIN_SCREEN')rec.status='PARTIAL';}
          }
          if(pressure&&e.type==='PIPE'){
            rec.pressureDesign=finite(p.corrosionMm)&&finite(p.millTolerancePct)?pressureDesignThickness({pressureMPa:pressure.internalMPa,odMm:e.section.nominalOD,nominalWallMm:e.section.nominalWall,allowableMPa:p.hotAllowableMPa,
              weldEfficiency:p.weldEfficiency,weldReduction:p.weldReduction,y:p.y,corrosionMm:p.corrosionMm,millTolerancePct:p.millTolerancePct}):null;
            if(!rec.pressureDesign){rec.missing=[...(rec.missing??[]),'pressureDesignInputs'];if(rec.status==='WITHIN_SCREEN')rec.status='PARTIAL';}
            else if(rec.pressureDesign.status==='PARTIAL'&&rec.status==='WITHIN_SCREEN')rec.status='PARTIAL';
          }
          if(pressure){rec.pressureBasis=pressure.axialBasis;
            if(pressure.externalMPa>pressure.internalMPa||pressure.axialBasis==='MEMBRANE_ONLY'||pressure.axialBasis==='UNSPECIFIED'){
              rec.warnings=[...(rec.warnings??[]),...pressure.warnings];if(rec.status==='WITHIN_SCREEN')rec.status='PARTIAL';
            }
          }
          records[k]={...rec,sourceMemberId:e.sourceMemberId,type:e.type};
        }catch(err){records[k]={status:'UNDEFINED',diagnostic:err.message};}
      }
      const all=Object.values(records);
      combinations[c.id]={category,caseId:c.caseId,referenceCaseId:c.referenceCaseId??null,records,status:all.some(r=>r.status==='EXCEEDS'||r.pressureDesign?.status==='EXCEEDS')?'EXCEEDS':all.length&&all.every(r=>r.status==='WITHIN_SCREEN')?'WITHIN_SCREEN':'PARTIAL'};
    }catch(e){combinations[c.id]={category:c.category,status:'UNDEFINED',records,diagnostic:e.message};warnings.push(c.id+': '+e.message);}
  }
  const equipment=project.equipment?.connections?.length?solveEquipmentProjectKernel({geometry,project:{...project.equipment,requireAllowableSource:true},solvedFrames:frames}):null;
  const rows=Object.values(combinations);
  return {methodId:'INDEXED_PIPING_STRESS_SCREEN',engineeringLevel:'SCREENING',status:rows.some(c=>c.status==='EXCEEDS')||equipment?.status==='FAILED'?'FAILED':rows.length&&rows.every(c=>c.status==='WITHIN_SCREEN')&&(!equipment||equipment.status==='CALCULATED')?'CALCULATED':'PARTIAL',
    warnings:[...warnings,'Explicit edition, indices and allowable basis required for meaningful comparisons. No licensed code tables or full code compliance asserted.','Independent nonlinear states are solved separately from installation; cyclic friction history and operating-support sustained redistribution are not inferred.'],
    results:{frames,caseKinds,combinations,equipment:equipment?.results??null,equipmentStatus:equipment?.status??null}};
}
