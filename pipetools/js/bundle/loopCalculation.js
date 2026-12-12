import { N_PER_LBF } from '../../../src/engine/units.js';
import { buildLoopRoute } from '../../../src/engine/rack/loopRoute.js';
import { evaluateLoopGeometry } from '../../../src/engine/rack/loopGeometry.js';
import { calcLoopFromSpreadsheet } from '../../../spl2-bundle/js/spl2/spl2_loop_algo.js';
import { assessLoopCode } from './basicCodeCases.js';
import { bundleInstallF, bundlePipeSection, convertInp, convertOut, materialProblems, resolveBundleMaterial } from './bundleProperties.js';

function geometryIssues({anchorFt, heightFt, widthFt, shape}) {
  const issues = [];
  if (!(anchorFt > 0)) issues.push({field:'s',message:'Projected distance S must be positive.'});
  if (!Number.isFinite(heightFt) || heightFt < 0) issues.push({field:'h',message:'Loop leg (Y) must be zero or positive.'});
  if (shape === 'U' && heightFt > 0 && !(widthFt > 0)) issues.push({field:'w',message:'U-loop width W must be positive.'});
  return issues;
}

function worksheetIssues(shape, depth, guide, allowable, reference){
  const issues = [];
  if (shape !== 'U' || depth === 0) issues.push({message:'The archived worksheet requires a four-elbow U-loop with a positive loop leg.'});
  if (!(guide > 0)) issues.push({field:'g',message:'The archived worksheet requires a positive guide distance G.'});
  if (!(allowable > 0)) issues.push({field:'stress',message:'The archived worksheet requires a positive allowable stress.'});
  if (!(reference > 0)) issues.push({field:'installTemp',message:'The archived worksheet requires a reference modulus at installation temperature.'});
  return issues;
}

export function solveLoop(state) {
  const lp = state.loop, isSI = state.units === 'SI';
  const input = (key,type) => convertInp(lp[key],type,isSI);
  const out = (value,type) => convertOut(value,type,isSI);
  const tempF = input('temp','temp'), installF = bundleInstallF(lp,state.globals.ambientTemp,isSI), allowable = input('stress','stress');
  const properties = resolveBundleMaterial(lp,tempF,installF);
  const {ec,exp,referenceEc} = properties;
  const section = bundlePipeSection(lp,state.pipeCatalogRows);
  const OD = section.odMm/25.4, wall = section.wallMm/25.4;
  const shape = lp.shape??'U', archived = lp.model === 'LEGACY_WORKBOOK';
  const S = input('s','lenLg'), G = input('g','lenLg'), H = input('h','lenLg'), W = input('w','lenLg');
  const radiusIn = input('elbowRadius','lenSm');
  const geometry = {shape,anchorFt:S,widthFt:W,heightFt:H,leftRunFt:input('leftRun','lenLg'),elbowRadiusFt:radiusIn==null?null:radiusIn/12,
    guideLeftFt:input('guideLeft','lenLg'),guideRightFt:input('guideRight','lenLg'),endRestraint:lp.endRestraint??'ANCHOR'};
  const dimensions = {s:S,g:G,h:H,w:W,specs:{nps:lp.nps,sch:lp.sch,tempF:Number.isFinite(tempF)?Math.round(tempF):null,mat:lp.mat}};
  const drawable = geometryIssues(geometry);
  const route = !drawable.length && buildLoopRoute(geometry);
  const base = {isSI,physical:!archived,requestedModel:lp.model??'FRAME_GEOMETRY',shape,sectionBasis:section.basis,sourceId:section.sourceId,
    warnings:[...properties.warnings,...section.warnings],canvasDims:route&&!route.error?{...dimensions,route}:null};
  const invalid = (errors,status='MISSING_DATA') => ({...base,valid:false,status,errors,error:errors.map(x=>x.message).join(' ')});

  const prerequisites = [...drawable,...materialProblems(properties,tempF,installF)];
  if (!(OD > 2*wall && wall > 0)) prerequisites.push({field:'sch',message:'Select a pipe section with valid OD and wall thickness.'});
  const legacyErrors = worksheetIssues(shape,H,G,allowable,referenceEc);
  const worksheet = prerequisites.length || legacyErrors.length ? null : calcLoopFromSpreadsheet(S,G,H,W,OD,wall,referenceEc,exp,allowable,ec);
  const workbook = worksheet?.status === 'PASS' || worksheet?.status === 'FAIL' ? worksheet : null;
  if (archived) {
    const errors = [...prerequisites, ...legacyErrors, ...(worksheet&&!workbook?worksheet.warnings.map(message=>({message})):[])];
    if (!workbook) return invalid(errors,'NOT_APPLICABLE');
    return {...base,valid:true,methodId:'LEGACY_WORKBOOK',status:workbook.status,
      ecDisplay:out(referenceEc,'mod'),hotModulusDisplay:out(ec,'mod'),governingStressDisplay:out(workbook.max_stress,'stress'),utilization:workbook.max_stress/allowable,
      expDisplay:out(exp,'exp'),odDisplay:out(OD,'lenSm'),wallDisplay:out(wall,'lenSm'),inertiaDisplay:out(workbook.I,'inertia'),beta:workbook.beta,
      totalLengthDisplay:out(workbook.L_total,'lenLg'),netExpDisplay:out(workbook.delta_Lx,'lenSm'),fxDisplay:out(workbook.Fx,'force'),fhotDisplay:out(workbook.Fhot,'force'),
      fzDisplay:out(workbook.Fz,'force'),saDisplay:out(workbook.Sa,'stress'),sbDisplay:out(workbook.Sb,'stress'),canvasDims:dimensions,
      assumptions:['Archived Kellogg worksheet. The elbow centerline radius is 1.5 times pipe outside diameter.'],
      codeAssessment:assessLoopCode({text:lp.codeCaseSpecText}),warnings:[...base.warnings,...workbook.warnings]};
  }

  if (route?.error) prerequisites.push({field:route.error.startsWith('GL')?'guideLeft':route.error.startsWith('GR')?'guideRight':'h',message:route.error});
  if (prerequisites.length) return invalid(prerequisites);
  const frame = evaluateLoopGeometry({...geometry,odIn:OD,wallIn:wall,modulusPsi:ec*1e6,expansionInPer100ft:exp,allowablePsi:allowable,
    staticAnalysisMethod:lp.staticAnalysisMethod,installTempF:installF,operateTempF:tempF,bendFactorMethod:lp.bendFactorMethod,material:lp.mat,includeCodeBasis:!!lp.codeCaseSpecText?.trim()});
  if (frame.stressPsi==null) return invalid((frame.warnings?.length?frame.warnings:['Physical loop calculation is unavailable.']).map(message=>({message})),frame.status);
  const inertia=Math.PI/64*(OD**4-(OD-2*wall)**4);
  const axialForces=frame.anchorReactions.map(n=>n.reaction?.[0]).filter(Number.isFinite);
  const peakForce=axialForces.length?Math.max(...axialForces.map(Math.abs))/N_PER_LBF:null;
  return {...base,valid:true,shape:frame.route.shape,methodId:frame.methodId,governingSegmentId:frame.governingSegmentId,
    empiricalComparison:workbook?{methodId:'LEGACY_WORKBOOK',status:workbook.status,stressDisplay:out(workbook.max_stress,'stress'),forceDisplay:out(workbook.Fx,'force'),warnings:workbook.warnings,guideDisplay:lp.g}:null,
    codeAssessment:assessLoopCode({text:lp.codeCaseSpecText,basis:frame.codeBasis,dryKgM:section.weightKgPerM}),
    stressBasis:frame.stressBasis,elbowCount:frame.elbowCount,bendFactors:frame.bendFactors,nominalStressDisplay:out(frame.nominalStressPsi,'stress'),
    anchorReactions:[...frame.anchorReactions,...frame.guideReactions].map(n=>({nodeId:n.nodeId,force:n.reaction?.slice(0,3).map(v=>isSI?v:v/N_PER_LBF)??null,moment:n.reaction?.slice(3,6).map(v=>isSI?v/1000:v/(N_PER_LBF*304.8))??null})),
    endDisplacement:frame.endDisplacementMm?.map(v=>isSI?v:v/25.4)??null,ecDisplay:out(ec,'mod'),expDisplay:out(exp,'exp'),odDisplay:out(OD,'lenSm'),wallDisplay:out(wall,'lenSm'),inertiaDisplay:out(inertia,'inertia'),
    beta:null,totalLengthDisplay:out(frame.centerlineLengthFt,'lenLg'),netExpDisplay:out(exp*S/100,'lenSm'),fxDisplay:out(peakForce,'force'),fhotDisplay:null,fzDisplay:null,
    saDisplay:out(frame.stressPsi,'stress'),sbDisplay:null,governingStressDisplay:out(frame.stressPsi,'stress'),utilization:allowable>0?frame.stressPsi/allowable:null,
    status:frame.status==='PASSED'?'PASS':frame.status==='FAILED'?'FAIL':'PARTIAL',warnings:[...base.warnings,...frame.warnings],canvasDims:{...dimensions,route:frame.route}};
}
