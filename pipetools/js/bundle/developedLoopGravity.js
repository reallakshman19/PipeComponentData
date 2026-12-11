// Actual developed geometry and separate uniform pipe-equivalent gravity cases.
import {buildLoopRoute} from '../../../src/engine/rack/loopRoute.js';
import {solveCommonStatic} from '../../../src/engine/flexibility/staticDispatch.js';
import {PSI_TO_MPA,GRAVITY_MM_S2} from '../../../src/engine/units.js';
const MM=304.8,finite=Number.isFinite;
const cases=['dead','operating','hydro'];
export function developedLoopGravity({id,startFt,endFt,mass,geometryInput,physicalRoute,odMm,wallMm,modulusPsi,staticAnalysisMethod,corrosionMm,millTolerance}){
 const {anchorFt:S,widthFt:W,heightFt:H}=geometryInput??{};
 if(![S,W,H,startFt,endFt].every(finite)||S<=0||W<=0||W>=S||H<0||startFt===endFt)return {status:'UNAVAILABLE',warnings:['Invalid developed gravity geometry.'],cases:[]};
 const route=physicalRoute??buildLoopRoute(geometryInput);
 if(route.error||!finite(route.centerlineLengthFt)||!mass)return {status:'UNAVAILABLE',warnings:[route.error??'Developed length or mass unavailable.'],cases:[]};
 const lengthM=route.centerlineLengthFt*.3048,projectedM=Math.abs(endFt-startFt)*.3048;
 const rows=cases.map(name=>{
  const massKg=finite(mass[name])&&mass[name]>=0?mass[name]*lengthM:null;
  return {name,massKg,weightN:massKg===null?null:massKg*GRAVITY_MM_S2/1000,reactions:null};
 });
 const available=rows.filter(row=>row.massKg!==null);
 const warnings=['Uniform pipe-equivalent developed mass; distinct fitting weights not included. Physical anchor/guide reactions are not nominal rack-bent allocations.'];
 if(available.length!==rows.length)warnings.push('Mass unavailable for '+rows.filter(row=>row.massKg===null).map(row=>row.name).join(', ')+' gravity cases.');
 if(!available.length)return {status:'UNAVAILABLE',lengthM,projectedM,cases:rows,warnings};
 if(!(modulusPsi>0))return {status:'MASS_ONLY',lengthM,projectedM,cases:rows,warnings:[...warnings,'Elastic modulus unavailable for gravity reactions.']};
 const dir=Math.sign(endFt-startFt);
 // Rotate the local route about global Z for reverse line direction; gravity stays -Z.
 const nodes=route.nodes.map(n=>({id:n.id,x:(startFt+dir*n.pos[0])*MM,y:dir*n.pos[1]*MM,z:n.pos[2]*MM,restraint:n.type.toUpperCase()}));
 const sections=route.segments.map(s=>({...s,startNodeId:s.startNode,endNodeId:s.endNode,type:s.type??'PIPE',diameter:odMm,thickness:wallMm,material:'Explicit pipe properties',meta:{...s.meta,...(s.meta?.arc?{arc:{...s.meta.arc,centerMm:[startFt*MM+dir*s.meta.arc.centerMm[0],dir*s.meta.arc.centerMm[1],s.meta.arc.centerMm[2]]}}:{}),modulusMPa:modulusPsi*PSI_TO_MPA,explicitModulusOverride:true,thermalStrain:0,explicitStrainOverride:true,corrosionMm,millTolerance}}));
 // Same linear stiffness and boundary conditions for the three uniform mass cases.
 // Use the largest actual rate and scale the recovered wrench, not the projected station estimates.
 const rate=Math.max(...available.map(row=>mass[row.name]));
 const geometry={unit:'mm',nodes,segments:sections.map(s=>({...s,meta:{...s.meta,massKgPerM:rate}}))};
 const settings={staticAnalysisMethod,thermalEnabled:false,accelerationMmS2:[0,0,-GRAVITY_MM_S2],fluidDensityKgM3:0,insulationMm:0,nodeOverrides:route.nodeOverrides};
 let frame;try{frame=solveCommonStatic(geometry,settings);}catch(e){return {status:'MASS_ONLY',lengthM,projectedM,cases:rows,warnings:[...warnings,e.message]};}
 const result=frame?.results,solvedMass=result?.totalMassKg,expected=rate*lengthM;
 const supports=nodes.filter(n=>n.restraint==='ANCHOR'||Object.hasOwn(route.nodeOverrides,n.id));
 const valid=finite(solvedMass)&&Math.abs(solvedMass-expected)<=1e-7*Math.max(1,expected)&&supports.every(n=>Array.isArray(result?.nodeResults?.[n.id]?.reaction)&&result.nodeResults[n.id].reaction.length===6&&result.nodeResults[n.id].reaction.every(finite));
 if(!valid)return {status:'MASS_ONLY',lengthM,projectedM,cases:rows,warnings:[...warnings,...(frame?.warnings??[]),'Physical gravity reaction or mass closure unavailable.']};
 for(const row of available){
  const factor=rate===0?0:mass[row.name]/rate;
  row.reactions=supports.map(n=>({lineId:id,nodeId:n.id,stationMm:n.x,offsetMm:n.y,forceN:result.nodeResults[n.id].reaction.slice(0,3).map(v=>-v*factor),momentNmm:result.nodeResults[n.id].reaction.slice(3).map(v=>-v*factor)}));
  row.verticalResidualN=row.reactions.reduce((a,r)=>a+r.forceN[2],row.weightN);
 }
 const closed=available.every(r=>Math.abs(r.verticalResidualN)<=Math.max(1e-4,r.weightN*1e-7));
 return {status:closed&&available.length===rows.length?'CALCULATED':'PARTIAL',lengthM,projectedM,cases:rows,methodId:frame.methodId,warnings:[...warnings,...(frame.warnings??[]),...(!closed?['Vertical gravity force closure failed.']:[])]};
}
