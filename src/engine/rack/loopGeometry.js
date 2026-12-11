import {buildLoopRoute} from './loopRoute.js';
import {B31J_ELBOW_METHOD,weldingElbowFactors} from '../props/bendFactors.js';
import { solveGc3dKernel } from '../screening/gc3d.js';

export function evaluateLoopGeometry({anchorFt,widthFt,heightFt,odIn,wallIn,modulusPsi,expansionInPer100ft,allowablePsi,corrosionIn=0,millTolerance=0,staticAnalysisMethod,installTempF,operateTempF,endRestraint='ANCHOR',leftRunFt,elbowRadiusFt,guideLeftFt,guideRightFt,bendFactorMethod,material,includeCodeBasis=false,shape='U'}={}){
 const valid=[anchorFt,heightFt,odIn,wallIn,modulusPsi,expansionInPer100ft].every(Number.isFinite)&&anchorFt>0&&heightFt>=0&&['L','Z','U'].includes(shape)&&(heightFt===0||shape!=='U'||Number.isFinite(widthFt)&&widthFt>0&&widthFt<anchorFt)&&odIn>2*wallIn&&wallIn>0&&modulusPsi>0;
 if(!valid||!['ANCHOR','FREE'].includes(endRestraint))return {status:'MISSING_DATA',stressPsi:null,ratio:null,warnings:['Invalid loop geometry or unavailable material properties.']};
 const requested=bendFactorMethod===B31J_ELBOW_METHOD;
 const factorCheck=requested&&heightFt>0?weldingElbowFactors({odMm:odIn*25.4,wallMm:wallIn*25.4,bendRadiusMm:(elbowRadiusFt??0)*304.8,sweepRad:Math.PI/2,pressureCorrection:'NO'}):null;
 const applyFactors=Boolean(factorCheck?.factors);
 const route=buildLoopRoute({anchorFt,widthFt,heightFt,leftRunFt,elbowRadiusFt,guideLeftFt,guideRightFt,endRestraint,shape,bendFactorMethod:applyFactors?B31J_ELBOW_METHOD:undefined});
 if(route.error)return {status:'MISSING_DATA',stressPsi:null,ratio:null,warnings:[route.error]};
 const {nodes,segments,nodeOverrides}=route;
 const r=solveGc3dKernel({unit:'ft',nodes,segments,includeSIF:applyFactors,settings:{staticAnalysisMethod,nodeOverrides},params:{material,od_in:odIn,wt_in:wallIn,E_psi:modulusPsi,expansionInPer100ft,Sa_psi:Number.isFinite(allowablePsi)&&allowablePsi>0?allowablePsi:null,corrosionAllowance_in:corrosionIn,millTolerance_pct:millTolerance,tInstall:installTempF,tOperate:operateTempF}});
 const output=r.results??{},nodeResults=output.nodeResults??[];
 const anchorReactions=nodeResults.filter(n=>nodes.find(x=>x.id===n.nodeId)?.type==='anchor').map(n=>({nodeId:n.nodeId,reaction:Array.isArray(n.reaction)&&n.reaction.length===6&&n.reaction.every(Number.isFinite)?n.reaction:null}));
 const end=nodeResults.find(n=>n.nodeId===nodes.at(-1).id),guideReactions=nodeResults.filter(n=>Object.hasOwn(nodeOverrides,n.nodeId)).map(n=>({nodeId:n.nodeId,reaction:n.reaction??null}));
 const stresses=(r.results?.legResults??[]).map(l=>l.SE_psi).filter(Number.isFinite),stressPsi=stresses.length?Math.max(...stresses):null;
 const governing=(output.legResults??[]).filter(l=>Number.isFinite(l.SE_psi)).reduce((best,l)=>!best||l.SE_psi>best.SE_psi?l:best,null);
 const nominal=(output.legResults??[]).map(l=>l.nominalStressPsi).filter(Number.isFinite),frame=output.frame?.results??{};
 const elbowResults=segments.filter(s=>s.type==='ELBOW').map(s=>{const fit=frame.inputRecords?.[s.id]?.fitting??frame.componentMesh?.[s.id]?.fittingResolution;const leg=output.legResults?.find(l=>l.segmentId===s.id);return {id:s.id,factors:fit?.factors??null,nominalStressPsi:leg?.nominalStressPsi??null,screenStressPsi:leg?.SE_psi??null};});
 const factorsApplied=applyFactors&&elbowResults.length===route.elbowCount&&route.elbowCount>0&&elbowResults.every(e=>e.factors?.method===B31J_ELBOW_METHOD),incomplete=requested&&heightFt>0&&!factorsApplied;
 return {status:incomplete&&r.status==='PASSED'?'PARTIAL':r.status,methodId:r.results?.frame?.analysisMethod?.actual??r.methodId,nominalStressPsi:nominal.length?Math.max(...nominal):null,governingSegmentId:governing?.segmentId??null,stressPsi,ratio:r.results?.maxRatio??null,heightFt,widthFt,geometry:heightFt===0?'STRAIGHT':shape+'_LOOP',anchorReactions,guideReactions,endDisplacementMm:end?.displacementMm?.slice(0,3)??null,centerlineLengthFt:route.centerlineLengthFt,stressBasis:factorsApplied?'B31J2017_UNPRESSURIZED_SCREEN':route.elbowCount?'NOMINAL_CURVED_MEMBER':'NOMINAL_STRAIGHT_MEMBER',elbowCount:route.elbowCount,bendFactors:factorsApplied?elbowResults[0].factors:null,elbowResults,route,endRestraint,...(includeCodeBasis?{codeBasis:{geometry:output.geometry,frameSettings:output.frameSettings,datumIds:output.datumIds}}:{}),warnings:[...(r.warnings||[]),...(factorCheck?.warnings??[]),factorsApplied?'B31J-2017 unflanged 90-degree elbow screening, pressure correction explicitly omitted; not a code compliance check.':'Nominal section screening; elbow flexibility/SIF not included.','Guides are linear transverse restraints; no gaps, friction, lift-off or contact.']};
}

export function sizeLoopGeometry(input={},options={}){
 if(options.heightFt!=null)return {...evaluateLoopGeometry({...input,heightFt:options.heightFt}),sizingMode:'USER_HEIGHT'};
 const maxHeight=options.maxHeightFt??input.anchorFt;
 if(!(maxHeight>0)||!Number.isFinite(maxHeight))return {status:'MISSING_DATA',stressPsi:null,heightFt:null,warnings:['Provide a positive maximum loop height.']};
 const run=h=>evaluateLoopGeometry({...input,heightFt:h});
 const straight=run(0);
 if(!Number.isFinite(straight.ratio))return straight;
 if(straight.ratio<=1)return {...straight,sizingMode:'STRAIGHT_SUFFICIENT',searchMaxFt:maxHeight};
 // Sample physical heights, then refine the first sampled crossing; not a global optimum guarantee.
 const samples=32;let prev=straight,best=straight;
 for(let i=1;i<=samples;i++){
   let cur=run(maxHeight*i/samples);
   if(!Number.isFinite(cur.ratio))continue;
   if(cur.ratio<best.ratio)best=cur;
   if(cur.ratio<=1){
      let lo=prev.heightFt,hi=cur.heightFt;
      for(let k=0;k<24;k++){const mid=(lo+hi)/2,c=run(mid);if(c.ratio!==null&&c.ratio<=1){hi=mid;cur=c;}else lo=mid;}
      return {...cur,sizingMode:'FIRST_SAMPLED_FEASIBLE',searchMaxFt:maxHeight};
   }
   prev=cur;
 }
 return {...best,sizingMode:'NO_FEASIBLE_HEIGHT_IN_SEARCH',searchMaxFt:maxHeight,warnings:[...best.warnings,'No feasible height found in sampled search; adjust width, height limit or engineering basis.']};
}
