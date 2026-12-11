import {createClearanceIndexSession} from './clearanceIndex.js';
import {summarizeRackResults,frameMassCoverage} from '../frame/resultMeaning.js';
import {supportExtrema} from '../frame/supportExtrema.js';
import {solveCommonCases} from '../flexibility/staticDispatch.js';
import {rackLineCaseSpec} from './caseSelection.js';
import {reconcileRackCompatibility} from './rackCompatibility.js';
import {rackDerivedAssessments} from './caseProvenance.js';
import {authoredRangeCoverage,caseAssessmentCoverage} from './caseAssessmentCoverage.js';
import {clearanceModel,minimumClearance,clearanceStateCoverage} from './clearance.js';
import {resolveSpacingRules} from './spacingRules.js';
const finite=Number.isFinite;
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
export function transferRackReactions(model,frame,lineId,groups={}){
 for(const n of model.nodes){
  const id=n.meta?.rackGroup,r=frame.results?.nodeResults?.[n.id]?.reaction;
  if(!id||!Array.isArray(r)||r.length!==6||!r.every(finite))continue;
  const top=finite(n.meta?.rackBeamTopMm)?n.meta.rackBeamTopMm:n.z;
  const cantilever=n.meta.rackCantileverId;
  const refY=finite(n.meta.rackReferenceYmm)?n.meta.rackReferenceYmm:0;
  const g=groups[id]??={id,stationMm:n.x,elevationMm:top,...(cantilever?{referenceYmm:refY,supportKind:'CANTILEVER',cantileverId:cantilever}:{}),forceN:[0,0,0],momentNmm:[0,0,0],pipeOnRackForceN:[0,0,0],pipeOnRackMomentNmm:[0,0,0],contributors:[]};
  const arm=[n.x-g.stationMm,n.y-(g.referenceYmm??0),n.z-g.elevationMm];
  const shift=cross(arm,r.slice(0,3));
  for(let i=0;i<3;i++){g.forceN[i]+=r[i];g.momentNmm[i]+=r[i+3]+shift[i];g.pipeOnRackForceN[i]-=r[i];g.pipeOnRackMomentNmm[i]-=r[i+3]+shift[i];}
  g.contributors.push({lineId,nodeId:n.id,x_mm:n.x,y_mm:n.y,z_mm:n.z,reaction:r,...(cantilever?{leverArmMm:arm}:{})});
 }
 return groups;
}
// Shared physical case solve for whole-rack and selected-line views. Clearance is a separate consumer.
export function solveRackLineCaseSet(geometries,baseSettings,cases=[],opts={}){
 const warnings=[],ids=Object.keys(geometries),lineCalculations={};
 const seen=new Set(['BASE']),unique=[];
 for(const c of cases){if(!c?.id||seen.has(c.id)){warnings.push('Missing, reserved or duplicate rack case ID.');continue;}seen.add(c.id);unique.push(c);}
 const specs=Object.fromEntries(ids.map(id=>[id,rackLineCaseSpec({...opts.project,globalSettings:{...opts.project?.globalSettings,frameSettings:baseSettings,rackCases:unique,rackRanges:opts.ranges??[],rackNozzlesJson:opts.nozzlesJson}},id,geometries[id],opts.assets)]));
 const coupling=reconcileRackCompatibility(specs,opts.project?.globalSettings?.rackCouplingJson,opts.expectedLineIds??ids,opts.project?.globalSettings?.compareColdState===true);
 if(coupling)warnings.push(...coupling.warnings);
 for(const [id,spec] of Object.entries(coupling?.specs??specs)){lineCalculations[id]=solveCommonCases(spec);warnings.push(...spec.warnings,...lineCalculations[id].warnings.map(w=>id+': '+w));}
 return {unique,specs,effectiveSpecs:coupling?.specs??specs,coupling,lineCalculations,warnings};
}
export function solveRackCaseSet(geometries,baseSettings,cases=[],opts={}){
 const results={},ids=Object.keys(geometries),expectedIds=[...new Set([...(opts.expectedLineIds??ids),...ids])],samples=opts.clearanceSubdivisions??8;
 const lines=new Map((opts.project?.lines??[]).map(line=>[line.id,line]));
 if(!Number.isInteger(samples)||samples<1||samples>64)throw Error('Clearance subdivisions must be 1–64.');
 const {unique,specs,coupling,lineCalculations,warnings}=solveRackLineCaseSet(geometries,baseSettings,cases,opts);
 for(const c of unique){
  const frames={},groups={},failedLines=[],lineSummary={},envelopes={},caseWarnings=[],memberAssessments={},assessmentCoverage=[];
  for(const id of ids){
   const model=geometries[id];
   try{
    const calculation=lineCalculations[id].results.cases[c.id],frame=calculation?.frame;
    if(!frame?.results?.nodeResults)throw Error(calculation?.warnings?.join('; ')||'Case equilibrium unavailable.');
    memberAssessments[id]=calculation.members;const definition=specs[id].cases.find(x=>x.id===c.id),coverage=caseAssessmentCoverage(calculation,id,c.id,definition,model.segments);assessmentCoverage.push(coverage);
    frames[id]=frame;transferRackReactions(model,frame,id,groups);
    caseWarnings.push(...frame.warnings.map(w=>id+': '+w));
    const components=Object.values(frame.results.componentResults??frame.results.memberResults??{}).map(x=>x.nominalMaxEquivalentStressMPa??x.sampledNominalVMMPa).filter(finite);
    const peak=components.length?Math.max(...components):null;
    lineSummary[id]={status:coverage.assessment,assessmentBasis:coverage.assessmentBasis,frameStatus:frame.status,massCoverage:frameMassCoverage(frame),massKg:frame.results.totalMassKg,peakNominalStressMPa:peak,firstFrequencyHz:frame.results.modal?.modes?.[0]?.frequencyHz??null};
    if(frame.status==='CALCULATED'||frame.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D'&&frame.results?.nodeResults){envelopes[id]=clearanceModel(model,frame,samples);caseWarnings.push(...envelopes[id].warnings.map(w=>id+': '+w));}
   }catch(e){failedLines.push(id);caseWarnings.push(id+': '+e.message);}
  }
  const pairs=[],indexSession=createClearanceIndexSession();
  for(let i=0;i<expectedIds.length;i++)for(let j=i+1;j<expectedIds.length;j++){
   const a=expectedIds[i],b=expectedIds[j],hit=envelopes[a]&&envelopes[b]?minimumClearance(envelopes[a],envelopes[b],indexSession):null;
   const limit=opts.spacingRules?resolveSpacingRules(opts.spacingRules,lines.get(a),lines.get(b)).values.clearanceMm:null;
   pairs.push({a,b,minimumClearanceMm:hit?.clearanceMm??null,criticalSegments:hit?.criticalSegments??null,criticalSources:hit?.criticalSources??null,geometryAccuracy:hit?.geometryAccuracy??null,coverage:clearanceStateCoverage({operating:hit},['operating']),...(limit!=null?{requestedClearanceMm:limit}:{})});
  }
  for(const id of expectedIds)if(!Object.hasOwn(geometries,id)&&!failedLines.includes(id)){failedLines.push(id);caseWarnings.push(id+': requested rack line geometry unavailable.');}
  const resultMeaning=summarizeRackResults(expectedIds,geometries,frames,groups);
  const status=Object.values(lineSummary).some(l=>l.status==='FAILED')?'FAILED':!Object.keys(frames).length?'UNDEFINED':failedLines.length||coupling?.records[c.id]&&coupling.records[c.id].status!=='CALCULATED'||Object.values(lineSummary).some(l=>l.status!=='CALCULATED')?'PARTIAL':'CALCULATED';
  results[c.id]={id:c.id,category:c.category??'OPERATING',status,frames,memberAssessments,assessmentCoverage,supportGroups:groups,lineSummary,clearancePairs:pairs,failedLines,totalMassKg:resultMeaning.mass.knownMassKg,resultMeaning,warnings:[...new Set(caseWarnings)]};
 }
 const supportEnvelope={};
 for(const c of Object.values(results)){
  for(const g of Object.values(c.supportGroups)){
   const r=supportEnvelope[g.id]??={id:g.id,force:Array(3).fill(null),moment:Array(3).fill(null)};
   for(const [k,v] of [['force',g.pipeOnRackForceN],['moment',g.pipeOnRackMomentNmm]])for(let i=0;i<3;i++)if(r[k][i]===null||Math.abs(v[i])>Math.abs(r[k][i].value))r[k][i]={value:v[i],caseId:c.id};
  }
 }
 const derived=rackDerivedAssessments(lineCalculations,specs,coupling?.records);
 return {cases:results,lineCalculations,derived,rangeAssessmentCoverage:authoredRangeCoverage(lineCalculations,specs),...(coupling?{coupling:coupling.records,coldFrames:coupling.coldFrames}:{}),supportEnvelope,signedSupportExtrema:supportExtrema(Object.values(results).flatMap(c=>Object.values(c.supportGroups).map(g=>({caseId:c.id,groupId:g.id,status:c.status,pointMm:[g.stationMm,g.referenceYmm??0,g.elevationMm],forceN:g.pipeOnRackForceN,momentNmm:g.pipeOnRackMomentNmm})))),clearanceEnvelope:summarizeCaseClearances(Object.values(results)),warnings:[...warnings,'Case envelopes are component-wise extrema, not simultaneous resultant vectors.',coupling?'Configured rack translations use shared compatibility; other directions retain independent support assumptions. Full steel frame and pipe-to-pipe contact not modeled.':'Rack lines are solved separately; structural steel flexibility and pipe-to-pipe contact not modeled.']};
}

// The smallest observed gap alone does not establish coverage of every requested case.
export function summarizeCaseClearances(cases){
 const pairs=new Map();
 for(const c of cases)for(const p of c.clearancePairs??[]){
  const key=JSON.stringify([p.a,p.b]),entry=pairs.get(key)??{a:p.a,b:p.b,observed:[],best:null};
  entry.observed.push({caseId:c.id,state:p.coverage?.state??'UNRECORDED',minimumClearanceMm:p.minimumClearanceMm??null,geometryAccuracy:p.geometryAccuracy??null,issues:p.coverage?.issues??[]});
  if(finite(p.minimumClearanceMm)&&(!entry.best||p.minimumClearanceMm<entry.best.minimumClearanceMm))entry.best={...p,caseId:c.id};
  pairs.set(key,entry);
 }
 return [...pairs.values()].map(e=>{
  const byCase=new Map(e.observed.map(x=>[x.caseId,x])),states=cases.map(c=>byCase.get(c.id)??{caseId:c.id,state:'UNAVAILABLE',minimumClearanceMm:null,issues:[]});
  const state=!e.best?'UNAVAILABLE':states.every(x=>x.state==='COMPLETE_FOR_MODEL'&&finite(x.minimumClearanceMm))?'COMPLETE_FOR_MODEL':'PARTIAL';
  return {...(e.best??{a:e.a,b:e.b,caseId:null,minimumClearanceMm:null,criticalSegments:null,criticalSources:null}),caseCoverage:{state,states,expected:states.length,available:states.filter(x=>finite(x.minimumClearanceMm)).length}};
 });
}
