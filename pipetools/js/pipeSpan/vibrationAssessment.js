import {number} from './fitScreening.js';
// The excitation comparison is a frequency separation screen, not a response
// amplitude or fatigue estimate. All frequencies and thresholds are user data.
export function assessFrequencySeparation(input,frequency){
 const empty=(status,reason)=>({status,reason,rows:[],nearest:null,targetPct:null});
 if((input.gravityCase??'OPERATING')!=='OPERATING')return empty('NOT_APPLICABLE','Operating excitation only.');
 const raw=String(input.excitationHzCsv??'').trim();
 if(!raw)return empty('NOT_REQUESTED','Enter excitation frequencies (including relevant harmonics).');
 const excitations=raw.split(/[,;\s]+/).map(number),target=number(input.excitationMarginPct);
 if(excitations.some(f=>!(f>0))||excitations.length>100)return empty('UNDEFINED','Enter 1–100 positive excitation frequencies in Hz.');
 if(input.excitationMarginPct!=null&&input.excitationMarginPct!==''&&!(target>=0&&target<=100&&target!==null))return empty('UNDEFINED','Enter a separation target from 0 to 100%.');
 const planes=[['VERTICAL',frequency],['LATERAL',frequency.lateral]].filter(([,f])=>f?.modes?.length);
 const rows=planes.flatMap(([plane,f])=>f.modes.flatMap(m=>excitations.map(excitationHz=>{
  const separationPct=100*Math.abs(excitationHz-m.frequencyHz)/m.frequencyHz;
  return {plane,mode:m.mode,naturalHz:m.frequencyHz,excitationHz,separationPct,ratio:excitationHz/m.frequencyHz,withinTarget:target===null?null:separationPct<=target};
 })));
 if(!rows.length)return empty('UNDEFINED','No calculated modes available.');
 const nearest=rows.reduce((a,b)=>b.separationPct<a.separationPct?b:a);
 const complete=frequency.status==='CALCULATED'&&frequency.lateral?.status==='CALCULATED';
 const warnings=['Separation = 100 × |excitation − natural| / natural; compares only extracted bending modes. No response amplitude, fatigue or damping calculation.'];
 if(!complete)warnings.push('One or both bending-plane mode sets are incomplete; comparison covers available modes only.');
 for(const [plane,f] of planes)if(excitations.some(x=>x>f.modes.at(-1).frequencyHz))warnings.push(plane+': excitation exceeds highest extracted mode; higher-mode proximity is unresolved.');
 return {status:complete?'CALCULATED':'PARTIAL',rows,nearest,targetPct:target,excitationsHz:excitations,withinTarget:target===null?null:rows.some(x=>x.withinTarget),warnings};
}
// Invert STANDARD FIT only. Advanced screening has an applicability threshold;
// inverting it could give a flow whose standard LOF is no longer eligible.
export function calculateFitFlowLimit(input,fit){
 const empty=(status,reason)=>({status,reason,rows:[],governing:null,targetLof:null});
 if((input.gravityCase??'OPERATING')!=='OPERATING')return empty('NOT_APPLICABLE','Operating flow only.');
 const target=number(input.fitTargetLof);
 if(input.fitTargetLof==null||input.fitTargetLof==='')return empty('NOT_REQUESTED','Enter a target standard LOF.');
 if(!(target>0))return empty('UNDEFINED','Target standard LOF must be positive.');
 const basis=input.fitPhase==='MULTIPHASE'?'TOTAL_MASS_KGH':input.fitFlowBasis;
 const units={VELOCITY:'m/s',MASS_KGH:'kg/h',VOLUME_M3H:'m³/h',TOTAL_MASS_KGH:'kg/h'};
 if(!units[basis])return empty('UNDEFINED','Select applicable operating flow basis.');
 const rows=(fit.rows??[]).filter(s=>s.status==='CALCULATED').map(s=>{
  const velocityLimitMps=Math.sqrt(target*s.Fv/(s.densityKgM3*s.FVF));
  const volumeLimitM3H=velocityLimitMps*Math.PI*(s.boreMm/1000)**2/4*3600;
  const massLimitKgH=volumeLimitM3H*s.densityKgM3;
  const limit=basis==='VELOCITY'?velocityLimitMps:basis==='VOLUME_M3H'?volumeLimitM3H:massLimitKgH;
  const phaseMass=input.fitPhase==='MULTIPHASE'?number(input.fitGasKgH)+number(input.fitLiquidKgH):null;
  const scale=phaseMass>0?massLimitKgH/phaseMass:null;
  return {sectionId:s.sectionId,chainageMm:s.chainageMm,boreMm:s.boreMm,cls:s.cls,densityKgM3:s.densityKgM3,Fv:s.Fv,FVF:s.FVF,targetLof:target,velocityLimitMps,volumeLimitM3H,massLimitKgH,limit,unit:units[basis],currentVelocityMps:s.velocityMps,utilization:s.velocityMps/velocityLimitMps,gasLimitKgH:scale===null?null:number(input.fitGasKgH)*scale,liquidLimitKgH:scale===null?null:number(input.fitLiquidKgH)*scale};
 }).filter(s=>Number.isFinite(s.limit)&&s.limit>0);
 if(!rows.length)return empty('UNDEFINED','No valid standard FIT samples to invert.');
 const governing=rows.reduce((a,b)=>b.limit<a.limit?b:a),warnings=['Target-LOF flow estimate only, not a safe operating limit. Holds density, viscosity, support class and geometry fixed. Uses standard FIT, never an advanced applicability-dependent factor.'];
 if(basis==='TOTAL_MASS_KGH')warnings.push('Gas and liquid flow limits scale together at the declared mass split and phase densities.');
 if(basis==='VELOCITY')warnings.push('Local velocity limits; governing minimum applies only to the declared equal-velocity basis.');
 const complete=fit.status==='CALCULATED'&&rows.length===fit.rows.length;
 if(!complete)warnings.push('Some samples unresolved; governing limit covers valid samples only.');
 return {status:complete?'CALCULATED':'PARTIAL',basis,unit:units[basis],targetLof:target,rows,governing,warnings};
}
