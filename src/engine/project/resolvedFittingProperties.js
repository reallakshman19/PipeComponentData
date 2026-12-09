// One source-member fitting decision, before physical or meshed assembly.
import {weldingElbowFactors,B31J_ELBOW_METHOD} from '../props/bendFactors.js';
import {resolveMemberConstitutive} from './resolvedMemberProperties.js';
import {sub,dot,norm,finite} from '../flexibility/vector.js';
const positive=v=>Number.isFinite(v)&&v>0,xyz=n=>[n.x,n.y,n.z];
const fittingTypes=new Set(['ELBOW','BEND','ARC','TEE','OLET','REDUCER','FLANGE','VALVE']);
export function fittingContext(geometry,settings={}){
 const rigidNodes=new Set();
 for(const s of geometry.segments??[])if(['FLANGE','RIGID'].includes(String(s.type).toUpperCase())||s.meta?.rigid===true){rigidNodes.add(s.startNodeId);rigidNodes.add(s.endNodeId);}
 for(const l of settings.rigidLinks??geometry.rigidLinks??[])if(l.enabled!==false){rigidNodes.add(l.masterNodeId);rigidNodes.add(l.slaveNodeId);}
 return {rigidNodes};
}
function pressureForFactors(s,settings){
 const m=s.meta??{},p={...settings.pressure,...m.pressure,...settings.pressureOverrides?.[m.sourceMemberId??s.id],...settings.pressureOverrides?.[s.id],...settings.casePressure};
 return p.internalMPa??settings.pressureMPa??m.pressureMPa??null;
}
export function resolveFittingProperties(s,a,b,settings={},context={rigidNodes:new Set()}){
 const m=s.meta??{},type=String(s.type??'PIPE').toUpperCase(),arc=m.arc,warnings=[];
 const k=m.bendingFlexibility??settings.bendingFlexibility??1,i=m.bendingStressFactor??settings.bendingStressFactors?.[type]??1;
 const explicitScalar=m.bendingStressFactor!=null||settings.bendingStressFactors?.[type]!=null;
 if(!positive(k)||!positive(i))throw Error(s.id+': invalid scalar fitting factor');
 const normal=arc?.normal??m.localPlaneNormal,axis=a&&b?sub(xyz(b),xyz(a)):null;
 const plane=finite(normal,3)&&norm(normal)>0&&(arc||axis&&norm(axis)>0&&Math.abs(dot(normal,axis))/(norm(normal)*norm(axis))<1-1e-10);
 const R=arc&&a&&finite(arc.centerMm,3)?norm(sub(xyz(a),arc.centerMm)):null;
 const od=m.pipe?.od_mm??m.od_mm??s.diameter,wall=m.pipe?.wall_mm??m.wall_mm??s.thickness;
 let df=m.bendFactors??null,automaticUnavailable=false,stressFactors=null;
 if(m.bendFactorMethod===B31J_ELBOW_METHOD){
  let result;
  if(context.rigidNodes.has(s.startNodeId)||context.rigidNodes.has(s.endNodeId))result={factors:null,warnings:['Unflanged bend method is not applicable to a directly attached flange or rigid link.']};
  else if(!arc||!plane||!['PIPE','ELBOW','BEND','ARC'].includes(type))result={factors:null,warnings:['Selected B31J bend method requires actual circular elbow geometry and bend plane.']};
  else{
   let E=null;
   if(m.bendPressureCorrection==='YES')try{E=resolveMemberConstitutive(s,settings).E;}catch(error){warnings.push(error.message);}
   result=weldingElbowFactors({odMm:od,wallMm:wall,bendRadiusMm:R,sweepRad:arc.sweepRad,pressureCorrection:m.bendPressureCorrection,pressureMPa:pressureForFactors(s,settings),modulusMPa:E});
  }
  warnings.push(...result.warnings);
  if(result.factors)df=result.factors;
  else {automaticUnavailable=true;warnings.push('Automatic bend factors unavailable; explicit factors or nominal section mechanics retained.');}
 }else if(!df&&m.bendFactorMethod==null&&settings.bendFlexibilityModel==='CLASSICAL_SCREENING'&&arc){
  const h=wall*R/((od-wall)/2)**2;
  if(positive(h)&&od>2*wall&&wall>0&&R>od/2&&plane){const flex=Math.max(1,1.65/h);df={method:'LEGACY_UNPRESSURIZED_BEND_SCREENING',source:'Explicit classical unpressurized bend screening; no code compliance claim',h,flexibilityInPlane:flex,flexibilityOutOfPlane:flex,sifInPlane:Math.max(1,.9/h**(2/3)),sifOutOfPlane:Math.max(1,.75/h**(2/3))};}
  else {automaticUnavailable=true;warnings.push('Classical bend screening unavailable for supplied section/radius; nominal factors retained.');}
 }else if(m.bendFactorMethod&&m.bendFactorMethod!==B31J_ELBOW_METHOD){automaticUnavailable=true;warnings.push('Selected fitting rule unavailable: '+m.bendFactorMethod);}
 if(df&&(!plane||type==='REDUCER')){warnings.push('Directional fitting factors not applied without a supported section and defined bend plane; nominal section mechanics retained.');df=null;automaticUnavailable=true;}
 if(df){
  const vals=[df.flexibilityInPlane??k,df.flexibilityOutOfPlane??k,df.sifInPlane??i,df.sifOutOfPlane??i];
  if(!vals.every(positive)){warnings.push('Invalid directional fitting factors; nominal section mechanics retained.');df=null;automaticUnavailable=true;}
  else {if((positive(df.sifInPlane)||explicitScalar)&&(positive(df.sifOutOfPlane)||explicitScalar))stressFactors={inPlane:vals[2],outOfPlane:vals[3]};
   df={...df,flexibilityInPlane:vals[0],flexibilityOutOfPlane:vals[1],sifInPlane:stressFactors?.inPlane??null,sifOutOfPlane:stressFactors?.outOfPlane??null};if(!String(df.source??'').trim())warnings.push('Directional bend factors are user inputs without recorded source/edition.');}
 }
 const isFitting=fittingTypes.has(type)||!!arc;
 if(!df&&explicitScalar)stressFactors={inPlane:i,outOfPlane:i};
 const status=df?(automaticUnavailable?'EXPLICIT_FALLBACK':df.method??'USER_DIRECTIONAL_FACTORS'):explicitScalar?'USER_SCALAR_SCREEN':isFitting||automaticUnavailable?'UNAVAILABLE':'NOMINAL_SECTION';
 if((isFitting||df)&&!stressFactors)warnings.push('Local fitting stress factors unavailable; nominal section stress only, not a code fitting assessment.');
 if(arc&&!df&&m.bendingFlexibility==null)warnings.push('Curved member uses nominal/global flexibility; unity is not a code elbow factor.');
 return {factors:df,scalarFlexibility:k,scalarSif:i,planeNormal:plane?normal:null,stressFactors,status,automaticUnavailable,warnings};
}
export function applyFittingResolution(s,resolution){
 return {...s,meta:{...s.meta,bendFactors:resolution.factors??undefined,bendingFlexibility:resolution.scalarFlexibility,bendingStressFactor:resolution.scalarSif,localPlaneNormal:resolution.planeNormal??undefined,fittingResolution:resolution}};
}
