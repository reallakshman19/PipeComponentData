// CRF-4-1 FIT.xlsm, Flow Induced Turbulence, rows 18–41 and U34:U42,
// R52:AB54. Source blob d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e.
// SI; standard and advanced correlations have distinct applicability ranges.
const num=x=>x==null||x===''||typeof x==='boolean'?null:Number.isFinite(Number(x))?Number(x):null;
export const FIT_SOURCE='CRF-4-1 FIT.xlsm · Flow Induced Turbulence · T2.2 workbook correlation';
export function fitSupportClass(D,L){
 const boundaries=[-0.000012346*D*D+.02*D+2.0563,-0.000011886*D*D+.025262*D+3.3601,-0.000015968*D*D+.033583*D+4.429];
 return {boundaries,category:L<=boundaries[0]?'STIFF':L<=boundaries[1]?'MEDIUM_STIFF':L<=boundaries[2]?'MEDIUM':'FLEXIBLE'};
}
const applicableFrequency=f=>Number.isFinite(f)&&f>1&&f<=3;
export function fitFactor(D,t,category,frequency=null){
 if(frequency!==null&&(category!=='FLEXIBLE'||!applicableFrequency(frequency)))return null;
 if(!(D>=60&&D<=762&&t>0&&2*t<D))return null;
 const r=D/t,ln=Math.log(D),small=D<=219,large=D>=273;
 let a,b,exp=false;
 if(category==='STIFF'){a=446187+646*D+.000917*D**3;b=.1*ln-1.3739;}
 else if(category==='MEDIUM_STIFF'){a=283921+370*D;b=.1106*ln-1.501;}
 else if(category==='MEDIUM'&&large){a=150412+209*D;b=.0815*ln-1.3269;}
 else if(category==='MEDIUM'&&small){a=13.1-.00475*D+.0000141*D**2;b=-.132+.000228*D-.000000372*D**2;exp=true;}
 else if(category==='FLEXIBLE'&&large){a=41.21*D+49397;b=.0815*ln-1.3842;if(frequency!==null){a*=frequency**(.0001665*D+.84615);b+=.0191*(frequency-1);}}
 else if(category==='FLEXIBLE'&&small){a=.0000132*D**2-.00442*D+12.22;b=.000284*D-.000000462*D**2-.164;exp=true;if(frequency!==null){a=(.000013175*D**2-.0044213*D+12.217)*(.0529*Math.log(frequency)+1);b=(-.0000004622*D**2+.0002835*D-.164)*(1-.1407*Math.log(frequency));}}
 else return null;
 const fv=exp?Math.exp(a*r**b):a*r**b;
 return Number.isFinite(fv)&&fv>0?{a,b,fv,form:exp?'EXPONENTIAL':'POWER'}:null;
}
export function calculateFIT({odMm,wallMm,spanM,densityKgM3,phase,velocityMps,flowBasis='VELOCITY',massFlowKgHr,gasViscosityPaS,gasMassKgHr,liquidMassKgHr,gasDensityKgM3,liquidDensityKgM3,supportClass='AUTO',frequencyHz}){
 const D=num(odMm),t=num(wallMm),L=num(spanM),warnings=[];
 let category=null,boundaries=null;
 const unavailable=message=>({status:'UNDEFINED',odMm:D,wallMm:t,spanM:L,category,boundaries,lof:null,refinedLof:null,warnings:[...warnings,message],source:FIT_SOURCE});
 if(!(D>=60&&D<=762&&t>0&&2*t<D&&L>0))return unavailable('FIT correlation requires OD 60–762 mm, valid wall and positive support span.');
 const automatic=fitSupportClass(D,L);category=!supportClass||supportClass==='AUTO'?automatic.category:supportClass;boundaries=automatic.boundaries;
 if(category!==automatic.category)warnings.push('Entered support category differs from span-based classification.');
 const factor=fitFactor(D,t,category);if(!factor)return unavailable('No workbook correlation for this diameter and support class; no extrapolation.');
 let rho=num(densityKgM3),v=num(velocityMps),fvf=1;
 if(phase==='MULTIPHASE'){
   const mg=num(gasMassKgHr),ml=num(liquidMassKgHr),rg=num(gasDensityKgM3),rl=num(liquidDensityKgM3);
   if(!(mg>0&&ml>0&&rg>0&&rl>0))return unavailable('Enter both phase mass flows and densities.');
   const volume=mg/rg+ml/rl;rho=(mg+ml)/volume;v=volume/3600/(Math.PI*((D-2*t)/1000)**2/4);
 }else if(phase==='GAS'||phase==='LIQUID'){
   if(flowBasis==='MASS_FLOW'){const mass=num(massFlowKgHr);v=rho>0&&mass!==null&&mass>=0?mass/rho/3600/(Math.PI*((D-2*t)/1000)**2/4):null;}
   else if(flowBasis&&flowBasis!=='VELOCITY')return unavailable('Select velocity or mass flow basis.');
   if(!(rho>0&&v!==null&&v>=0))return unavailable('Enter positive process density and nonnegative velocity.');
   if(phase==='GAS'){const mu=num(gasViscosityPaS);if(!(mu>0))return unavailable('Enter gas dynamic viscosity in Pa·s.');fvf=Math.sqrt(mu/.001);}
 }else return unavailable('Select FIT fluid phase.');
 const momentum=rho*v*v,lof=momentum*fvf/factor.fv;
 if(!Number.isFinite(lof)||!(factor.fv>0))return unavailable('FIT correlation returned a nonfinite result.');
 if(lof>=1)warnings.push('Standard FIT LOF is at least 1; review the vibration assessment.');
 let refined=null;
 if(category==='FLEXIBLE'&&lof>=1){
   if(applicableFrequency(frequencyHz)){const f=fitFactor(D,t,category,frequencyHz);const value=f?momentum*fvf/f.fv:null;if(Number.isFinite(value))refined={...f,frequencyHz,lof:value};else warnings.push('Advanced factor unavailable; standard LOF retained.');}
   else warnings.push('Advanced flexible-system correlation requires fundamental frequency above 1 Hz and at most 3 Hz; standard LOF retained.');
 }
 return {status:'CALCULATED',source:FIT_SOURCE,odMm:D,wallMm:t,spanM:L,category,automaticCategory:automatic.category,boundaries:automatic.boundaries,densityKgM3:rho,velocityMps:v,viscosityFactor:fvf,momentumPa:momentum,...factor,lof,refinedLof:refined?.lof??null,refined,warnings};
}
