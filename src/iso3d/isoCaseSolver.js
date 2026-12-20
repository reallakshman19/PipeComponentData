import { isoCaseAllowables } from './isoCaseAllowables.js';
import { readIsoCaseProfile } from './isoCaseInputs.js';

const physicalIssue = (segments,settings) => {
  const missing = segments.filter(seg=>!seg.meta?.rigid && !['VALVE','FLANGE','RIGID','OLET'].includes(seg.type) &&
    !(Number.isFinite(settings.memberCaseOverrides?.[seg.id]?.tOperate??seg.meta?.tOperate) &&
      Number.isFinite(settings.memberCaseOverrides?.[seg.id]?.tInstall??seg.meta?.tInstall)));
  return missing.length ? `Set operating and installation temperature on ${missing.map(seg=>seg.id).join(', ')}.` : null;
};
function operatingSettings(profile,segments) {
  const {enabled,nodeOverrides,memberOverrides,...common}=profile;
  const pairs=segments.map(seg=>{
    const {internalMPa,externalMPa,axialBasis,...patch}={...common,...memberOverrides?.[seg.id]};
    const pressure=Object.fromEntries(Object.entries({internalMPa,externalMPa,axialBasis}).filter(([,value])=>value!=null));
    if (Object.keys(pressure).length) patch.pressure={...seg.meta?.pressure,...pressure};
    return [seg.id,patch];
  });
  return {nodeOverrides,memberCaseOverrides:Object.fromEntries(pairs)};
}
function sameMechanics(profile,segments) {
  const loadKeys=['internalMPa','externalMPa','fluidDensityKgM3','insulationMm','insulationDensityKgM3','tOperate','tInstall'];
  return !profile.axialBasis && !Object.values(profile.memberOverrides??{}).some(over=>Object.keys(over).length) &&
    !Object.values(profile.nodeOverrides).some(o=>o.restraint||o.springs||o.loads) &&
    loadKeys.every(key=>profile[key]==null||segments.every(seg=>seg.meta?.[key]===profile[key]));
}
function operatingProfile(doc) {
  const raw=doc.caseInputs?.OPE2;
  if (!raw?.enabled) return {reason:'Enable and configure OPE2 in Case inputs.'};
  try {
    return {profile:readIsoCaseProfile(raw,doc.nodes,doc.segments)};
  } catch(error) { return {reason:error.message}; }
}
export function runIsoCaseSuite(engine,doc,geometry,settings,componentRows) {
  const {segments}=geometry, registry=doc.caseInputs?.registry;
  // The sketch supplies member temperatures. Optional profiles only override their stated inputs.
  const {tOperate,tInstall,...baseSettings}=settings;
  const cases=[], ranges=[], definitions={};
  function add(id,category,options={}) {
    const {reason=null,settings={},from,to,profile}=options;
    const allowables=isoCaseAllowables(segments,registry,id,profile);
    definitions[id]={id,category,reason,allowables,...(from?{from,to}:{})};
    if (reason) return;
    const definition={id,category,settings,
      memberAllowablesMPa:Object.fromEntries(Object.entries(allowables).map(([member,basis])=>[member,basis.value]))};
    if (from) ranges.push({...definition,from,to});
    else cases.push(definition);
  }
  const op1Issue=physicalIssue(segments,{});
  const operating=operatingProfile(doc);
  const op2Settings=operating.profile?operatingSettings(operating.profile,segments):{};
  const op2Issue=operating.reason??physicalIssue(segments,op2Settings);
  add('SUS','SUSTAINED');
  add('OPE1','OPERATING',{reason:op1Issue});
  add('OPE2','OPERATING',{reason:op2Issue,settings:op2Settings,profile:operating.profile});
  let sus2='SUS';
  if (!op2Issue && (!sameMechanics(operating.profile,segments) || segments.some(seg=>seg.meta?.hot2AllowableMPa>0))) {
    sus2='SUS2';
    add(sus2,'SUSTAINED',{settings:op2Settings,profile:operating.profile});
  }
  add('EXP','DISPLACEMENT_RANGE',{reason:op1Issue,from:'SUS',to:'OPE1'});
  if (operating.profile) add('EXP2','DISPLACEMENT_RANGE',{reason:op2Issue,from:sus2,to:'OPE2',profile:operating.profile});
  if (doc.caseInputs?.operatingRange) add('EXP12','DISPLACEMENT_RANGE',{reason:op1Issue??op2Issue,from:'OPE1',to:'OPE2',profile:operating.profile});
  add('HYD','SUSTAINED',{settings:{fluidDensityOverrideKgM3:1000}});
  const out=engine.runSolver('piping-load-cases',{geometry,cases,ranges,
    baseSettings:{...baseSettings,engineeringData:registry,caseResultSharing:false}}, {assets:{componentRows}});
  return {...out,isoCaseDefinitions:definitions};
}
