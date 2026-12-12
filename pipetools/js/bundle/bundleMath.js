import {buildSimpleRoute} from './simpleRoute.js';
import {assessBasicRoute,assessLoopCode,bundleOperatingCases} from './basicCodeCases.js';
import {developedLoopGravity} from './developedLoopGravity.js';
import {MAX_RACK_STATIONS,bundleLineMass,straightSpanLoads,commonStationLoads,bundleClearance,signedThermalLoads} from './bundleRackLoads.js';
import {circularSection} from '../../../src/engine/props/sectionProps.js';
import { solveGc3dKernel } from '../../../src/engine/screening/gc3d.js';
import { evaluateLoopGeometry } from '../../../src/engine/rack/loopGeometry.js';
import { N_PER_LBF } from '../../../src/engine/units.js';
import { bundlePipeSection, convertInp, convertOut, bundleInstallF, resolveBundleMaterial, materialProblems } from './bundleProperties.js';

export * from './bundleProperties.js';
export { solveLoop } from './loopCalculation.js';

export function solveRack(state) {
 const isSI=state.units==='SI',g=state.globals??{},u=(v,t)=>convertInp(v,t,isSI),out=(v,t)=>convertOut(v,t,isSI),finite=Number.isFinite,pipesForCanvas=[];
 const minFreq=g.rackMinFrequencyHz,clearanceMm=g.rackClearanceMm;
 const forceDisplay=(n)=>finite(n)?(isSI?n:n/N_PER_LBF):null;
 const rateDisplay=(n)=>finite(n)?(isSI?n:n/1.48816394357):null;
 const insulationDensityKgM3=finite(g.insulationDensity)?u(g.insulationDensity,'dens')*16.0185:null;
 const rows=state.rackRows.map((row,idx)=>{
  const allowStress=Object.hasOwn(row,'allowablePsi')?row.allowablePsi:g.rackAllowableStressPsi;
  const tempF=u(row.temp,'temp'),installF=bundleInstallF(row,g.ambientTemp,isSI),props=resolveBundleMaterial(row,tempF,installF);
  const section=bundlePipeSection(row,state.pipeCatalogRows),dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
  const insulIn=u(row.insul,'lenSm'),insulationMm=insulIn==null?null:insulIn*25.4;
  const startAnch=u(row.startAnch,'lenLg'),endAnch=u(row.endAnch,'lenLg'),spacing=u(row.spacing,'lenLg'),length=Math.abs(endAnch-startAnch);
  const loopWidth=u(row.loopWidth,'lenLg'),loopDepth=u(row.loopDepth,'lenLg'),radius=u(row.elbowRadius,'lenSm');
  const warnings=[...props.warnings,...section.warnings],fail=msg=>({id:row.id,valid:false,status:'PARTIAL',errors:[msg],warnings:[...warnings,msg],supportLoads:[],thermalLoads:[]});
  if(![startAnch,endAnch,length].every(finite)||length<=0)return fail('Enter two distinct, finite anchor stations.');
  const mass=bundleLineMass({odMm:section.odMm,wallMm:section.wallMm,insulationMm,sg:row.sg,dryKgM:section.weightKgPerM,densityKgM3:g.rackPipeDensityKgM3,insulationDensityKgM3});
  if(!mass)return fail('Pipe OD or wall is missing or invalid. Select an exact pipe section.');
  if(mass.dryBasis==='USER_CONFIGURED_DENSITY')warnings.push('Dry mass estimated from nominal annulus and configured density.');
  if(mass.dry===null)warnings.push('Dry gravity requires catalog dry mass or a configured metal density.');
  if(mass.ins===null)warnings.push('Gravity load requires insulation thickness and, for a positive thickness, insulation density.');
  if(mass.fluid===null)warnings.push('Operating load and frequency require a non-negative fluid specific gravity.');
  const supportLoads=straightSpanLoads({id:row.id,startFt:startAnch,endFt:endAnch,spacingFt:spacing,mass});
  const stationIssue=supportLoads.length?null:`Set positive support spacing that produces at most ${MAX_RACK_STATIONS.toLocaleString('en-US')} stations per line.`;
  const peak=(key)=>{
   const values=supportLoads.map((station)=>station[key]).filter(finite);
   return values.length?Math.max(...values.map(Math.abs)):null;
  };
  const corrosion=u(row.corrosion??0,'lenSm'),millTolerance=row.millTolerance??0,sec=circularSection({od:dIn,wall:tIn,corrosion,millTolerance});
  const thermalReady=[tempF,installF,loopWidth,loopDepth,props.ec,props.exp].every(finite)&&props.ec>0&&sec;
  const guideLeftFt=u(row.guideLeft,'lenLg'),guideRightFt=u(row.guideRight,'lenLg');
  const geometryInput={anchorFt:length,widthFt:loopWidth,heightFt:loopDepth,leftRunFt:u(row.leftRun,'lenLg'),elbowRadiusFt:radius==null?null:radius/12,guideLeftFt,guideRightFt,endRestraint:row.endRestraint??'ANCHOR'};
  const staticAnalysisMethod=row.staticAnalysisMethod??g.staticAnalysisMethod,modulusPsi=props.ec===null?null:props.ec*1e6;
  const frame=thermalReady?evaluateLoopGeometry({...geometryInput,odIn:dIn,wallIn:tIn,modulusPsi,expansionInPer100ft:props.exp,allowablePsi:allowStress,staticAnalysisMethod,installTempF:installF,operateTempF:tempF,corrosionIn:corrosion,millTolerance,bendFactorMethod:row.bendFactorMethod,material:row.mat,includeCodeBasis:row.loadCaseMode==='COMBINED'||!!row.codeCaseSpecText?.trim()}):{stressPsi:null,warnings:['Thermal screening requires temperature, material properties, loop dimensions and an effective pipe section.']};
  const caseInputs={basis:frame.codeBasis,dryKgM:mass.dry,startFt:startAnch,endFt:endAnch,fluidDensityKgM3:mass.fluid===null?null:row.sg*1000,insulationMm,insulationDensityKgM3,pressureMPa:row.pressureMPa,pressureAxialBasis:row.pressureAxialBasis};
  const codeAssessment=assessLoopCode({text:row.codeCaseSpecText,...caseInputs,bundle:true});
  const combined=row.loadCaseMode==='COMBINED'?bundleOperatingCases(caseInputs):null;
  const gravity=developedLoopGravity({id:row.id,startFt:startAnch,endFt:endAnch,mass,physicalRoute:frame.route,geometryInput,odMm:section.odMm,wallMm:section.wallMm,modulusPsi,staticAnalysisMethod,corrosionMm:corrosion*25.4,millTolerance});
  warnings.push(...(frame.warnings??[]),...gravity.warnings,...(combined?.warnings??[]));
  const thermalLoads=signedThermalLoads(row.id,frame,startAnch,endAnch),anchorForces=(frame.anchorReactions??[]).map(n=>n.reaction?.[0]).filter(finite);
  const stress=frame.stressPsi,force=anchorForces.length?Math.max(...anchorForces.map(Math.abs)):null;
  const maxSpan=supportLoads.length?Math.min(spacing,length):null,lIn=maxSpan*12,wOp=mass.operating===null?null:mass.operating/1.48816394357;
  const freq=sec&&props.ec>0&&wOp>0&&lIn>0&&finite(g.freqFactorC)?(g.freqFactorC*Math.PI/2)*Math.sqrt((props.ec*1e6*sec.inertia*386.4)/((wOp/12)*lIn**4)):null;
  const operatingPeak=peak('operatingN'),friction=finite(operatingPeak)&&finite(g.frictionFactor)&&g.frictionFactor>=0?operatingPeak*g.frictionFactor:null;
  const wind=u(g.windForce,'wind'),windBent=finite(wind)&&finite(maxSpan)&&finite(insulIn)&&insulIn>=0?out((dIn+2*insulIn)/12*maxSpan*wind,'force'):null;
  const failed=frame.status==='FAILED'||finite(stress)&&allowStress>0&&stress>allowStress||finite(freq)&&finite(minFreq)&&freq<minFreq;
  const status=failed?'FAIL':frame.status==='PASSED'&&finite(freq)&&finite(minFreq)&&allowStress>0?'PASS':'PARTIAL';
  pipesForCanvas.push({lineId:row.id,nps:row.nps,lineNo:idx+1,od_in:dIn,insul_in:insulIn,wall_in:tIn,spacing_ft:supportLoads.length?spacing:null,loopWidth,loopDepth,guideDist:u(row.guideDist,'lenLg'),startAnch,endAnch,w_op:wOp,spanFreq:freq,route:frame.route});
  return {id:row.id,valid:true,status,allowStress:out(allowStress,'stress'),od:out(dIn,'lenSm'),thk:out(tIn,'lenSm'),effectiveWall:sec?out(sec.effectiveWall,'lenSm'):null,
   pipeWt:rateDisplay(mass.dry),contWt:rateDisplay(mass.fluid),insWt:rateDisplay(mass.ins),hydroWt:rateDisplay(mass.water),noBents:supportLoads.length||null,expRate:out(props.exp,'exp'),
   deadBent:forceDisplay(peak('deadN')),opBent:forceDisplay(operatingPeak),hydroBent:forceDisplay(peak('hydroN')),fricBent:forceDisplay(friction),
   fricAnch:friction===null?null:forceDisplay(supportLoads.reduce((sum,x)=>sum-Math.min(0,x.operatingN)*g.frictionFactor,0)),windBent,thermalDisp:out(finite(props.exp)?length*props.exp/100:null,'lenSm'),
   force:forceDisplay(force),stress:out(stress,'stress'),freq,guideLeft:out(guideLeftFt,'lenLg'),guideRight:out(guideRightFt,'lenLg'),sectionBasis:section.basis,sourceId:section.sourceId,massBasis:mass.dryBasis,mass,supportLoads,stationIssue,thermalLoads,gravity,combined,codeAssessment,methodId:frame.methodId,stressBasis:frame.stressBasis,warnings};
 });
 const clearance=pipesForCanvas.length===rows.length?bundleClearance(pipesForCanvas,clearanceMm):null;
 if(clearance)for(const p of pipesForCanvas){const x=clearance.positions.find(q=>q.lineId===p.lineId);p.centerMm=x.centerMm;p.envelopeMm=x.envelopeMm;}
 return {valid:rows.some(r=>r.valid),rows,globalStatus:!rows.length?'-':rows.some(r=>r.status==='FAIL')?'FAIL':rows.some(r=>r.status!=='PASS')||!clearance?'PARTIAL':'PASS',pipesForCanvas,clearance,stationLoads:commonStationLoads(rows),stationCoverageComplete:rows.every(r=>r.supportLoads.length&&[r.mass?.dead,r.mass?.operating,r.mass?.hydro].every(finite)),developedGravityComplete:rows.every(r=>r.gravity?.status==='CALCULATED'),thermalLoads:rows.flatMap(r=>r.thermalLoads??[])};
}

export function solveSimplified(state){
 const isSI=state.units==='SI',h=state.simpHeader,tempF=convertInp(h.temp,'temp',isSI),sa=convertInp(h.sa,'stress',isSI);
 const mechanicalOnly=h.thermalMode==='MECHANICAL_ONLY',installF=bundleInstallF(h,state.globals.ambientTemp,isSI);
 const props=resolveBundleMaterial(h,tempF,installF,{thermal:!mechanicalOnly}),ec=props.ec,exp100=mechanicalOnly?0:props.exp;
 const section=bundlePipeSection(h,state.pipeCatalogRows),d=section.odMm/25.4,t=section.wallMm/25.4;
 const errors=materialProblems(props,tempF,installF,!mechanicalOnly);
 if(!(d>2*t&&t>0))errors.push({field:'sch',message:'Route defaults need a pipe section with valid OD and wall thickness.'});
 if(!state.simpSegments.length)errors.push({message:'Add one or more route legs.'});
 if(errors.length)return {valid:false,errors,error:errors.map(x=>x.message).join(' '),warnings:[...props.warnings,...section.warnings]};
 let route;try{route=buildSimpleRoute(state,{convertInp,sectionFor:row=>bundlePipeSection(row,state.pipeCatalogRows),defaultSection:section});}catch(e){return {valid:false,error:e.message};}
 const {nodes,segments,canvasSegments,total,settings}=route,expVector=(route.thermalEnd??route.end).map(v=>v*exp100/100);
 const frame=solveGc3dKernel({unit:'ft',nodes,segments,includeSIF:route.includeSIF,settings,params:{material:h.mat,od_in:d,wt_in:t,E_psi:ec*1e6,expansionInPer100ft:exp100,Sa_psi:sa,tOperate:tempF,tInstall:bundleInstallF(h,state.globals.ambientTemp,isSI)}});
 if(!frame.results?.legResults?.length)return {valid:false,error:frame.warnings?.join('; ')??'Frame unavailable.'};
 const peak=(a,k)=>{const x=a.map(l=>l[k]).filter(Number.isFinite);return x.length?Math.max(...x):null;},rows=route.rowIds.map(id=>{const a=frame.results.legResults.filter(l=>l.segmentId===id||l.segmentId===id+':ELBOW'),stress=peak(a,'SE_psi'),ratio=peak(a,'ratio'),moment=peak(a,'momentInLbf');return {id,expDisplay:convertOut(a.every(l=>Number.isFinite(l.deltaIn))?a.reduce((v,l)=>v+l.deltaIn,0):null,'lenSm',isSI),momentDisplay:convertOut(moment==null?null:moment/12,'moment',isSI),stressDisplay:convertOut(stress,'stress',isSI),status:ratio==null||a.some(l=>!Number.isFinite(l.ratio))?'PARTIAL':ratio<=1?'PASS':'FAIL'};});
 const codeAssessment=assessBasicRoute({text:h.codeCaseSpecText,geometry:frame.results.geometry,frameSettings:frame.results.frameSettings,datumIds:frame.results.datumIds});
 const [dx,dy,dz]=expVector,mag=Math.hypot(...expVector),maxStress=peak(frame.results.legResults,'SE_psi'),force=peak(frame.results.legResults,'forceLbf'),pass=frame.status==='PASSED';
 return {valid:true,isSI,odDisplay:convertOut(d,'lenSm',isSI),wallDisplay:convertOut(t,'lenSm',isSI),ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(exp100,'exp',isSI),inertiaDisplay:convertOut(Math.PI/64*(d**4-(d-2*t)**4),'inertia',isSI),dxDisplay:convertOut(dx,'lenSm',isSI),dyDisplay:convertOut(dy,'lenSm',isSI),dzDisplay:convertOut(dz,'lenSm',isSI),flexU:mag>0?total/mag:null,maxStressDisplay:convertOut(maxStress,'stress',isSI),maxForceDisplay:convertOut(force,'force',isSI),rows,status:frame.status==='FAILED'?'SCREEN EXCEEDS LIMIT':pass?'STATIC SCREEN PASS':'PARTIAL — STATIC SCREEN',pass,canvasSegments,caseId:route.caseId,methodId:frame.results.frame?.analysisMethod?.actual,rawDx:dx,rawDy:dy,rawDz:dz,actualEndDisplacement:(frame.results.nodeResults.at(-1)?.displacementMm??[]).slice(0,3).map(v=>isSI?v:v/25.4),sectionBasis:section.basis,sourceId:section.sourceId,frame:frame.results.frame,geometry:frame.results.geometry,frameSettings:frame.results.frameSettings,datumIds:frame.results.datumIds,screeningStatus:frame.status,codeAssessment,signedReactions:frame.results.nodeResults.filter(n=>n.reaction!=null).map(n=>({nodeId:n.nodeId,reaction:n.reaction})),warnings:[...props.warnings,...section.warnings,...route.warnings,...frame.warnings]};
}
