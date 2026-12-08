// CRF-4-1 FIT.xlsm, Flow Induced Turbulence!U34:U42, R52:AB60.
// Corrected class selection; no extrapolation beyond the applicable OD bands.
export const FIT_SOURCE={repository:'reallakshman19/CRF-4-1',commit:'00896fb92a603d122590348ec4df01ecaacd921a',blob:'d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e',sheet:'Flow Induced Turbulence',method:'EI AVIFF T2.2 / corrected workbook equations'};
export const number=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;
export const CLASSES=['STIFF','MEDIUM_STIFF','MEDIUM','FLEXIBLE'];
export function spanClass(D,L){
 if(!(D>=60&&D<=762&&L>0))return null;
 const limits=[-0.000012346*D*D+.02*D+2.0563,-.000011886*D*D+.025262*D+3.3601,-.000015968*D*D+.033583*D+4.429];
 return {name:CLASSES[limits.findIndex(x=>L<=x)<0?3:limits.findIndex(x=>L<=x)],limits};
}
export function vibrationFactor(D,t,cls,frequency=null){
 if(!(D>=60&&D<=762&&t>0&&2*t<D)||!CLASSES.includes(cls))return null;
 // NPS 8 nominal OD 219.1 mm and NPS 10 OD 273.05 mm; do not interpolate the gap.
 const small=D<=219.1,large=D>=273,log=Math.log(D);let a,b,exp=false;
 if(cls==='STIFF'){a=446187+646*D+.000917*D**3;b=.1*log-1.3739;}
 else if(cls==='MEDIUM_STIFF'){a=283921+370*D;b=.1106*log-1.501;}
 else if(!small&&!large)return null;
 else if(cls==='MEDIUM'&&large){a=150412+209*D;b=.0815*log-1.3269;}
 else if(cls==='MEDIUM'){a=13.1-.00475*D+.0000141*D*D;b=-.132+.000228*D-.000000372*D*D;exp=true;}
 else if(large){a=41.21*D+49397;b=.0815*log-1.3842;
  if(frequency!==null){if(!(frequency>=1&&frequency<=3))return null;a*=frequency**(.0001665*D+.84615);b+=.0191*(frequency-1);}
 }else{a=.000013175*D*D-.0044213*D+12.217;b=-.0000004622*D*D+.0002835*D-.164;exp=true;
  if(frequency!==null){if(!(frequency>=1&&frequency<=3))return null;a*=1+.0529*Math.log(frequency);b*=1-.1407*Math.log(frequency);}
 }
 const Fv=exp?Math.exp(a*(D/t)**b):a*(D/t)**b;
 return Fv>0&&Number.isFinite(Fv)?{a,b,Fv,expression:exp?'exp(a*(D/t)^b)':'a*(D/t)^b'}:null;
}
export function fluidMomentum(input,boreMm,density){
 const phase=input.fitPhase,mode=input.fitFlowBasis,area=Math.PI*(boreMm/1000)**2/4;
 let rho=number(density),v=null,FVF=1;
 if(!(area>0)||!['LIQUID','GAS','MULTIPHASE'].includes(phase))return null;
 if(phase==='MULTIPHASE'){
  const rg=number(input.fitGasDensity),rl=number(input.fitLiquidDensity),mg=number(input.fitGasKgH),ml=number(input.fitLiquidKgH);
  if(!(rg>0&&rl>0&&mg!==null&&ml!==null&&mg>=0&&ml>=0&&mg+ml>0))return null;
  const Q=mg/rg+ml/rl;rho=(mg+ml)/Q;v=Q/3600/area;
 }else{
  if(!(rho>0))return null;
  const value=number(input.fitFlowValue);
  if(value===null||value<0)return null;
  if(mode==='VELOCITY')v=value;
  else if(mode==='MASS_KGH')v=value/rho/3600/area;
  else if(mode==='VOLUME_M3H')v=value/3600/area;
  else return null;
  if(phase==='GAS'){const mu=number(input.fitGasViscosityPaS);if(!(mu>0))return null;FVF=Math.sqrt(mu/.001);}
 }
 const momentumPa=rho*v*v;
 return Number.isFinite(momentumPa)?{densityKgM3:rho,velocityMps:v,momentumPa,FVF,boreMm}:null;
}
export function screenFIT({D,t,L,input,density,frequency=null}){
 const cls=input.fitSupportClass&&input.fitSupportClass!=='AUTO'?input.fitSupportClass:spanClass(D,L)?.name;
 const flow=fluidMomentum(input,D-2*t,density),factor=vibrationFactor(D,t,cls);
 if(!flow||!factor)return {status:'UNDEFINED',D,t,L,cls:cls??null,reason:!flow?'Enter applicable phase and flow properties.':'Outside supported diameter, wall or support-class basis.'};
 const lof=flow.momentumPa/factor.Fv*flow.FVF;
 if(!Number.isFinite(lof))return {status:'UNDEFINED',reason:'Nonfinite FIT result.'};
 const applicable=cls==='FLEXIBLE'&&lof>=1&&frequency>=1&&frequency<=3;
 const advanced=applicable?vibrationFactor(D,t,cls,frequency):null;
 return {status:'CALCULATED',D,t,L,cls,...flow,...factor,lof,advancedFrequencyHz:applicable?frequency:null,advancedFv:advanced?.Fv??null,advancedLof:advanced?flow.momentumPa/advanced.Fv*flow.FVF:null,source:FIT_SOURCE};
}
