import { getSifData } from '../screening/sif.js';

const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export function resolveFittingMechanics(seg,section,settings={}){
  const m=seg.meta??{},type=String(seg.type??'PIPE').toUpperCase();
  const explicit={...settings.fittingProperties?.[type],...m.fittingProperties};
  const warnings=[];
  const elbow=['ELBOW','BEND','ARC'].includes(type);
  let classical=null;
  const mode=explicit.model??settings.bendFlexibilityModel??'EXPLICIT_ONLY';
  if(!['EXPLICIT_ONLY','CLASSICAL_SCREENING'].includes(mode))throw Error('Unknown fitting flexibility model on '+seg.id);
  if(elbow&&mode==='CLASSICAL_SCREENING'){
    const R=m.bendRadiusMm;
    if(positive(R)){
      classical=getSifData('ELBOW',{wallIn:section.nominalSection.nominalWall,meanRadiusIn:section.nominalSection.meanRadius,bendRadiusIn:R});
      warnings.push(seg.id+': legacy unpressurized, unflanged bend screening; not B31J, no pressure or flange correction.');
    }else warnings.push(seg.id+': no established bend radius for classical screening; explicit factors or nominal straight stiffness used.');
  }
  const scalar=m.bendingFlexibility??settings.bendingFlexibility;
  const s=m.bendingStressFactor??settings.bendingStressFactors?.[type];
  const out={
    inPlaneFlexibility:explicit.inPlaneFlexibility??scalar??classical?.k??1,
    outOfPlaneFlexibility:explicit.outOfPlaneFlexibility??scalar??classical?.k??1,
    torsionalFlexibility:explicit.torsionalFlexibility??1,
    inPlaneSif:explicit.inPlaneSif??s??classical?.i_i??1,
    outOfPlaneSif:explicit.outOfPlaneSif??s??classical?.i_o??1,
    characteristicH:classical?.h??null,
    basis:classical?'LEGACY_UNPRESSURIZED_BEND_SCREENING':Object.entries(explicit).some(([k,v])=>k!=='model'&&v!=null)||scalar!=null||s!=null?'EXPLICIT_ENGINEERING_INPUT':'NOMINAL_SECTION',
    source:explicit.source??null,warnings,
  };
  if(![out.inPlaneFlexibility,out.outOfPlaneFlexibility,out.torsionalFlexibility,out.inPlaneSif,out.outOfPlaneSif].every(positive))throw Error('Invalid flexibility or stress factor on '+seg.id);
  if((out.inPlaneFlexibility!==out.outOfPlaneFlexibility||out.inPlaneSif!==out.outOfPlaneSif)&&!m.localZDirection)warnings.push(seg.id+': directional factors use the displayed local member axes; no separate fitting plane supplied.');
  if(['VALVE','FLANGE','GASKET'].includes(type)&&!m.componentStiffness&&!settings.componentStiffness?.[type])warnings.push(seg.id+': body stiffness not supplied; nominal pipe-section surrogate, not rigid valve or bolted-joint compliance.');
  if(['TEE','OLET','WELDOLET','SOCKOLET'].includes(type)&&out.basis==='NOMINAL_SECTION')warnings.push(seg.id+': tee junction represented as connected beams; local stress concentration not established.');
  return out;
}
export function resolveBodyStiffness(seg,settings,base){
  const raw={...settings.componentStiffness?.[seg.type],...seg.meta?.componentStiffness};
  const out={EA:raw.EA_N??base.EA,EIy:raw.EIy_Nmm2??base.EIy,EIz:raw.EIz_Nmm2??base.EIz,GJ:raw.GJ_Nmm2??base.GJ};
  if(!Object.values(out).every(positive))throw Error('Invalid body stiffness on '+seg.id);
  return {...out,basis:Object.values(raw).some(v=>v!=null)?'EXPLICIT_BODY_STIFFNESS':'SECTION_AND_FLEXIBILITY'};
}
