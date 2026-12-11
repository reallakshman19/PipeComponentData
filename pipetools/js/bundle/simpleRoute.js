// Existing signed-axis editor -> canonical physical route. Dimensions ft, mechanical inputs SI.
import {SUPPORT_PRESETS} from '../../../src/engine/frame/supportPresets.js';
const finite=Number.isFinite,add=(a,b)=>a.map((v,i)=>v+b[i]),scale=(a,k)=>a.map(v=>v*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],present=v=>v!=null&&v!=='';
const axes=['x','y','z'];
function boundary(input={},prefix='',type='FREE'){
 const pick=k=>input[prefix?prefix+k[0].toUpperCase()+k.slice(1):k],meta={},movement={},loads={};
 for(const k of axes){const m=pick('move'+k.toUpperCase()+'Mm'),f=pick('force'+k.toUpperCase()+'N');if(present(m)){if(!finite(m))throw Error('Invalid prescribed movement');movement[k]=m;}if(present(f)){if(!finite(f))throw Error('Invalid nodal force');loads[k]=f;}}
 const mass=pick('pointMassKg');if(present(mass)){if(!finite(mass)||mass<0)throw Error('Invalid added point mass');meta.massKg=mass;}
 if(Object.keys(movement).length)meta.movement=movement;if(Object.keys(loads).length)meta.loads=loads;
 if(!SUPPORT_PRESETS.includes(type))throw Error('Unknown restraint '+type);
 return {type:type.toLowerCase(),meta};
}
export function buildSimpleRoute(state,{convertInp,sectionFor,defaultSection}){
 const h=state.simpHeader,si=state.units==='SI',src=state.simpSegments,coords=[[0,0,0]],legs=[],warnings=[];
 const sectionValid=s=>finite(s?.odMm)&&finite(s?.wallMm)&&s.wallMm>0&&s.odMm>2*s.wallMm;
 for(const [i,s] of src.entries()){
  const len=convertInp(s.len,'lenLg',si),axis='XYZ'.indexOf(String(s.axis).replace('-','')),dir=[0,0,0];if(!finite(len)||len<=0||axis<0||!/^[-]?[XYZ]$/.test(s.axis))throw Error('Invalid signed axis/length on leg '+(i+1));dir[axis]=s.axis.startsWith('-')?-1:1;
  const own=present(s.nps)||present(s.sch)||s.sectionRef,section=own?sectionFor({...h,...s,sectionRef:s.sectionRef??null,nps:s.nps||h.nps,sch:s.sch||h.sch}):defaultSection;
  if(!sectionValid(section))throw Error('Unavailable section on leg '+(i+1));
  const type=s.componentType??'PIPE';if(!['PIPE','REDUCER','RIGID'].includes(type))throw Error('Unknown component on leg '+(i+1));
  const outlet=type==='REDUCER'?{odMm:s.outletOdMm,wallMm:s.outletWallMm}:section;if(!sectionValid(outlet))throw Error('Reducer outlet OD and wall required on leg '+(i+1));
  const radius=present(s.bendRadiusMm)?s.bendRadiusMm/304.8:0;if(!finite(radius)||radius<0)throw Error('Invalid elbow radius on leg '+(i+1));
  legs.push({s,len,dir,section,outlet,type,radius});coords.push(add(coords.at(-1),scale(dir,len)));warnings.push(...(section.warnings??[]));
 }
 for(let i=0;i<legs.length;i++){const l=legs[i],next=legs[i+1],r=l.radius,prev=legs[i-1]?.radius??0;if(l.len<=r+prev)throw Error('Elbow tangent lengths overlap on leg '+(i+1));if(r&&(!next||Math.hypot(...cross(l.dir,next.dir))!==1||l.type!=='PIPE'||next.type!=='PIPE'||l.outlet.odMm!==next.section.odMm||l.outlet.wallMm!==next.section.wallMm||r*304.8<=l.section.odMm/2))throw Error('Elbow requires two perpendicular matching pipe sections and a valid radius at leg '+(i+1));if(next&&(l.outlet.odMm!==next.section.odMm||l.outlet.wallMm!==next.section.wallMm))warnings.push('Section transition at leg '+(i+1)+' has no matching reducer; nominal connected mechanics only.');}
 const nodes=[{id:'N0',pos:coords[0],...boundary(h,'start',h.startRestraint??'ANCHOR')}],segments=[],canvasSegments=[],rowIds=[];
 const memberMeta=(section)=>({sectionSource:{basis:section.basis,sourceId:section.sourceId??null},...(finite(section.weightKgPerM)&&section.weightKgPerM>=0?{massKgPerM:section.weightKgPerM}:{})});
 for(const [i,l] of legs.entries()){
  const {s,section,type,outlet,dir,radius:r}=l,id=String(s.id),end='N'+(i+1),last=i===legs.length-1,corner=coords[i+1],from=nodes.at(-1).id,at=add(corner,scale(dir,-r)),bc=last?boundary(h,'end',h.endRestraint??'ANCHOR'):boundary(s,'',s.endSupport??'FREE');
  if(last){const extra=boundary(s);bc.meta={...bc.meta,...(extra.meta.massKg!=null?{massKg:(bc.meta.massKg??0)+extra.meta.massKg}:{}),...(extra.meta.loads?{loads:Object.fromEntries(axes.map(k=>[k,(bc.meta.loads?.[k]??0)+(extra.meta.loads[k]??0)]))}:{})};}
  nodes.push({id:end,pos:at,...bc});
  const meta=memberMeta(section);if(type==='RIGID'){
   delete meta.massKgPerM;meta.rigid=true;
   for(const [key,target] of [['componentMassKg','massKg'],['containedMassKg','fluidMassKg'],['bodyCogFraction','massCenterFraction']])if(present(s[key])){if(!finite(s[key])||s[key]<0||key==='bodyCogFraction'&&s[key]>1)throw Error('Invalid rigid body '+key);meta[target]=s[key];}
   warnings.push('Rigid body '+id+': leg length is face-to-face body length; no pipe rate or pipe body stress assigned. Explicit dry/contained mass and COG preferred; missing data remains partial.');
  }if(type==='REDUCER'){delete meta.massKgPerM;Object.assign(meta,{outletOdMm:outlet.odMm,outletWallMm:outlet.wallMm});if(present(s.componentMassKg)){if(!finite(s.componentMassKg)||s.componentMassKg<0)throw Error('Invalid reducer mass');meta.massKg=s.componentMassKg;}warnings.push('Reducer '+id+': tapered section, no local reducer SIF inferred.');}
  segments.push({id,type,startNode:from,endNode:end,diameter:section.odMm,thickness:section.wallMm,meta});rowIds.push(id);
  if(r){const next=legs[i+1],b=add(corner,scale(next.dir,r)),center=add(at,scale(next.dir,r)),eid=end+':T';nodes.push({id:eid,pos:b,type:'free'});const em=memberMeta(section);delete em.massKgPerM;segments.push({id:id+':ELBOW',type:'ELBOW',startNode:end,endNode:eid,diameter:section.odMm,thickness:section.wallMm,meta:{...em,arc:{centerMm:scale(center,304.8),normal:cross(dir,next.dir),sweepRad:Math.PI/2},...(s.bendFactorMethod==='B31J2017_UNFLANGED_90'?{bendFactorMethod:s.bendFactorMethod,bendPressureCorrection:'NO'}:{})}});warnings.push('Leg '+(i+1)+': node load/support is at the incoming elbow tangent, not the theoretical corner.');}
  canvasSegments.push({axis:s.axis.replace('-',''),len:s.axis.startsWith('-')?-l.len:l.len});
 }
 const gravity=h.gravityMode==='ON',mechanicalOnly=h.thermalMode==='MECHANICAL_ONLY',settings={staticAnalysisMethod:h.staticAnalysisMethod,accelerationMmS2:gravity?[0,0,-9806.65]:[0,0,0],...(mechanicalOnly?{thermalEnabled:false}:{})};
 if(mechanicalOnly)warnings.push('Mechanical-only calculation selected; thermal expansion is intentionally excluded.');
 for(const k of ['densityKgM3','fluidDensityKgM3','insulationMm','insulationDensityKgM3'])if(present(h[k])){if(!finite(h[k])||h[k]<0)throw Error('Invalid '+k);settings[k]=h[k];}
 if(present(h.pressureMPa)){if(!finite(h.pressureMPa)||h.pressureMPa<0)throw Error('Invalid pressure');settings.pressure={internalMPa:h.pressureMPa,externalMPa:0,axialBasis:h.pressureAxialBasis??'MEMBRANE_ONLY'};warnings.push('Pressure basis '+settings.pressure.axialBasis+'; no automatic nozzle or separate pressure-surface thrust inferred.');}
 if(gravity)warnings.push('Gravity is global -Z. Missing mass contributions are not known zero. Added point mass is separate extra weight; use an explicit RIGID leg for finite-length rigid valve/flange bodies.');else if(nodes.some(n=>n.meta?.massKg>0))warnings.push('Added point masses retained; gravity disabled, no weight applied.');
 const end=coords.at(-1),thermalEnd=legs.reduce((v,l)=>l.type==='RIGID'?v:add(v,scale(l.dir,l.len)),[0,0,0]),total=legs.reduce((sum,l)=>sum+l.len-l.radius*(2-Math.PI/2),0);
 return {nodes,segments,settings,canvasSegments,rowIds,end,thermalEnd,total,warnings,includeSIF:segments.some(s=>s.meta.bendFactorMethod),caseId:mechanicalOnly||gravity||present(h.pressureMPa)||nodes.some(n=>Object.keys(n.meta?.loads??{}).length||Object.keys(n.meta?.movement??{}).length)?'STATIC':'THERMAL'};
}
