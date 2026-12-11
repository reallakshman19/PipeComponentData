import {solveRackProjectKernel} from '../../../src/engine/rack/rackProject.js';
import {parseRackCoupling} from '../../../src/engine/rack/rackCompatibility.js';
import {lineAlternatives,individualPatches,rackLinePatches} from './rackLineAlternatives.js';
import {designTradeoffs,objectiveAxes} from '../common/designTradeoffs.js';
import {parsePhysicalProfiles,applyPhysicalDesign,physicalDesignWarnings} from './physicalDesignVariants.js';
import {physicalDesignImpact,unresolvedPhysicalImpact} from './physicalDesignImpact.js';
import {nestingMargins,buildNestingProfiles} from './rackNestingProfiles.js';
import {parseBayProfiles,applyBayCenters,bayCenterViolations} from './rackBayProfiles.js';
import {adaptiveSteps,chooseAdaptiveSeed,adaptiveRackPatch} from './rackAdaptiveDesign.js';
import {spacingBounds,applySpacingPositions,spacingViolations,spacingPatch,parseSpacingProfiles} from './rackSpacingDesign.js';
import {parseCoordinatedProfiles,coordinatedRackPatch} from './rackCoordinatedProfiles.js';
import {parseBayDimensions,applyBayDimensions,bayDimensionViolations} from './rackBayDimensions.js';
import {nozzleStudyMetrics,reconcileNozzleComparison} from '../common/designDiagnosis.js';
import {rackDecision} from '../common/designDecision.js';
import {reconcileConstraintScreen} from '../common/designConstraintReview.js';
import {rackStudyCoverage} from './rackStudyCoverage.js';
import {utilizationKeys,utilizationStudy,reconcileUtilizationComparison} from '../common/utilizationStudy.js';
const finite=Number.isFinite;
export const rackObjectives={force:'Minimize mapped support force',stress:'Minimize nominal member stress',nominalUtilization:'Minimize sourced nominal utilization',codeUtilization:'Minimize sourced code utilization',clearance:'Maximize sampled clearance',movement:'Minimize shared translation',width:'Minimize schematic envelope',nozzle:'Minimize sourced nozzle interaction',nozzleForce:'Minimize simultaneous nozzle force',nozzleMoment:'Minimize simultaneous nozzle moment'};
const values=(raw,label,positive=false)=>{const s=String(raw??'').trim();return s?[...new Set(s.split(/[,;\s]+/).filter(Boolean).map(x=>{if(x.toLowerCase()==='keep')return null;const v=Number(x);if(!finite(v)||v<0||positive&&v===0)throw Error(label+': invalid '+x);return v;}))]:[null];};
const limit=(raw,label)=>{if(raw==null||String(raw).trim()==='')return null;const v=Number(raw);if(!finite(v)||v<0)throw Error(label+' must be nonnegative.');return v;};
export function prepareRackStudy(project,config={}){
 const lineIds=[...new Set(config.lineIds??[])],lines=project.lines??[];
 if(lineIds.some(id=>!lines.some(l=>l.id===id&&!l.physicalRoute)))throw Error('Only existing schematic lines can receive loop dimensions.');
 const heights=values(config.heights,'Loop leg (Y)'),widths=values(config.widths,'Loop width (X)',true),scales=values(config.stiffnessScales,'Stiffness scale');
 if((heights.some(v=>v!==null)||widths.some(v=>v!==null))&&!lineIds.length)throw Error('Select schematic lines to vary.');
 if(scales.some(v=>v!==null)&&!parseRackCoupling(project.globalSettings?.rackCouplingJson).length)throw Error('Define source-backed rack stiffness ports before scaling.');
 const objective=config.objective??'force';if(!Object.hasOwn(rackObjectives,objective))throw Error('Unknown objective');
 const limits={force:limit(config.maxForce,'Maximum force'),stress:limit(config.maxStress,'Maximum stress'),nominalUtilization:limit(config.maxNominalUtilization,'Maximum nominal utilization'),codeUtilization:limit(config.maxCodeUtilization,'Maximum code utilization'),clearance:limit(config.minClearance,'Minimum clearance'),movement:limit(config.maxMovement,'Maximum movement'),width:limit(config.maxWidth,'Maximum width'),nozzle:limit(config.maxNozzle,'Maximum nozzle interaction'),nozzleForce:limit(config.maxNozzleForce,'Maximum nozzle force'),nozzleMoment:limit(config.maxNozzleMoment,'Maximum nozzle moment')};
 const individual=lineAlternatives(project,config.individual??{},config.lineMode??'profiles');
 const physicalProfiles=parsePhysicalProfiles(project,config.physicalProfiles);
 const nestMargins=nestingMargins(config.nestingMargins),bayProfiles=parseBayProfiles(project,config.bayProfiles),steps=adaptiveSteps(config.adaptiveSteps),adaptiveBounds={depth:limit(config.maxAdaptiveDepth,'Maximum adaptive loop leg (Y), ft'),width:limit(config.maxAdaptiveWidth,'Adaptive max width (ft)')};const transverseSteps=adaptiveSteps(config.transverseSteps),transverseBounds=spacingBounds(project,config.transverseBounds);const bayDimensionProfiles=parseBayDimensions(project,config.bayDimensionProfiles),spacingMode=config.spacingMode??'tier';if(!['tier','pair'].includes(spacingMode))throw Error('Unknown spacing mode');const coordinatedProfiles=parseCoordinatedProfiles(config.coordinatedProfiles,bayProfiles,bayDimensionProfiles);const spacingProfiles=parseSpacingProfiles(project,config.spacingProfiles,transverseBounds);const count=spacingProfiles.length+heights.length*widths.length*scales.length*individual.count*physicalProfiles.length+nestMargins.length+bayProfiles.length+steps.length+transverseSteps.length+coordinatedProfiles.length+bayDimensionProfiles.length;if(!Number.isSafeInteger(count)||count<1)throw Error('No enumerable candidates.');
 return {spacingProfiles,nozzleTarget:{lineId:String(config.nozzleLine??'').trim(),id:String(config.nozzleId??'').trim(),caseId:String(config.nozzleCase??'').trim()},lineIds,heights,widths,scales,individual,physicalProfiles,nestMargins,bayProfiles,steps,adaptiveBounds,transverseSteps,transverseBounds,coordinatedProfiles,bayDimensionProfiles,spacingMode,objective,axes:objectiveAxes(config,rackObjectives,objective),limits,count};
}
export function rackCandidate(project,patch){
 const changes=rackLinePatches(patch);
 if([...changes.keys()].some(id=>!(project.lines??[]).some(l=>l.id===id&&!l.physicalRoute)))throw Error('Schematic line is missing or now has an actual route.');
 const lines=(project.lines??[]).map(l=>!changes.has(l.id)?l:{...l,loopOverrides:{...l.loopOverrides,...changes.get(l.id)}});
 const g={...project.globalSettings};
 if(Object.hasOwn(patch,'couplingTarget')){parseRackCoupling(patch.couplingTarget);g.rackCouplingJson=patch.couplingTarget;}
 else if(patch.scale!=null){const source=parseRackCoupling(g.rackCouplingJson);if(!source.length)throw Error('Source stiffness unavailable.');g.rackCouplingJson=JSON.stringify(source.map(r=>({...r,stiffnessNPerMm:r.stiffnessNPerMm*patch.scale,...(r.crossStiffness?{crossStiffness:r.crossStiffness.map(c=>({...c,stiffnessNPerMm:c.stiffnessNPerMm*patch.scale}))}:{})})));parseRackCoupling(g.rackCouplingJson);}
 return applyPhysicalDesign(applySpacingPositions(applyBayDimensions(applyBayCenters({...project,lines,globalSettings:g},patch.bayCenters),patch.bayDimensions),patch.spacingPositions),patch.physicalEdits);
}
export function evaluateRackCandidate(project,assets,entry,plan,baselineResult=null){
 let candidate,result;try{candidate=baselineResult?project:rackCandidate(project,entry.patch);result=baselineResult??solveRackProjectKernel(candidate,assets);}catch(e){return {...entry,status:'INVALID',metrics:{},violations:[],unknown:[e.message],warnings:[]};}
 const d=rackDecision(result),r=result.results??{},n=project.lines?.length??0,pairCount=n*(n-1)/2,expectedCases=1+(project.globalSettings?.rackCases?.length??0),unknown=[],violations=[];
 const nozzle=nozzleStudyMetrics(r.caseSet?.derived?.equipment??[],r.caseSet?.derived?.equipmentWarnings??[],plan.nozzleTarget);
 const utilization=utilizationStudy(r.caseSet?.lineCalculations??{},r.caseSet?.coupling??null,[...Object.values(r.caseSet?.cases??{}).flatMap(c=>c.assessmentCoverage??[]),...(r.caseSet?.rangeAssessmentCoverage??[])]),metrics={nominalUtilization:utilization.nominalUtilization.metric,codeUtilization:utilization.codeUtilization.metric,force:d.support?.value??null,stress:d.member?.value??null,clearance:d.clearance?.minimumClearanceMm??null,movement:d.movement?Math.abs(d.movement.displacementMm):null,width:r.actualLineIds?.length?null:r.envelope?.requiredCenteredWidthMm??null,...nozzle.metrics};
 const pairs=r.clearancePairs??[],named=Object.values(r.caseSet?.cases??{}),coupling=Object.values(r.caseSet?.coupling??{}),requested=typeof candidate.globalSettings.rackCouplingJson==='string'?!!candidate.globalSettings.rackCouplingJson.trim():candidate.globalSettings.rackCouplingJson!=null;
 if(result.status!=='CALCULATED'||d.coverage.lines!==n)unknown.push('Rack numerical/geometry coverage incomplete',...rackStudyCoverage(result,(project.lines??[]).map(l=>l.id)));
 // The schematic kernel may retain an earlier legal geometry after an invalid override.
 // Do not rank that fallback as if the requested dimensions were actually realized.
 const changes=rackLinePatches(entry.patch);
 if(entry.patch.nestingNotes?.length)unknown.push(...entry.patch.nestingNotes);
 violations.push(...bayCenterViolations(r.bayResults??[],entry.patch.bayCenters),...spacingViolations(r.bayResults??[],entry.patch.spacingPositions),...bayDimensionViolations(r.bayResults??[],entry.patch.bayDimensions));
 if(entry.patch.spacingPositions)for(const [id,x] of Object.entries(entry.patch.spacingPositions)){const b=plan.transverseBounds?.[id];if(b&&(x<b.lo-1e-8||x>b.hi+1e-8))violations.push(id+': transverse owner bound exceeded');}
 if(entry.patch.spacingPositions)for(const d of r.layout?.diagnostics??[])if(d.severity==='ERROR'&&r.layoutAuthority?.requiredForEquilibrium!==false)violations.push(d.message);
 const realizationIssues=[...violations];
 const physicalIssues=physicalDesignWarnings(candidate,entry.patch.physicalEdits);if(physicalIssues.length)violations.push(...physicalIssues);
 const impact=physicalDesignImpact(project,candidate,entry.patch.physicalEdits,assets);
 const impactIssues=unresolvedPhysicalImpact(impact),impactAdvisories=impact.some(r=>r.nodes.length||r.members.length)?['Edited physical route: actual changed identities recorded; review recalculated geometry and loads.']:[];
 if(impactIssues.length)unknown.push('Edited physical route: unresolved engineering references require review',...impactIssues);
 for(const [id,change] of changes){
  const bays=(r.bayResults??[]).flatMap(b=>(b.lines??[]).filter(l=>l.id===id).map(l=>({...l,bayId:b.id,startMm:b.startMm,endMm:b.endMm})));
  const eq=(a,b)=>finite(a)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b));
  if(!bays.length||bays.some(l=>Object.hasOwn(change,'H_ft')&&!Object.hasOwn(candidate.lines.find(x=>x.id===id)?.loopOverrides?.bayDimensions?.[l.bayId]??{},'H_ft')&&!eq(l.heightMm,change.H_ft*304.8)||Object.hasOwn(change,'W_ft')&&!Object.hasOwn(candidate.lines.find(x=>x.id===id)?.loopOverrides?.bayDimensions?.[l.bayId]??{},'W_ft')&&!eq(l.widthMm,change.W_ft*304.8)))violations.push(id+': requested loop dimensions not realized in every bay');
  for(const [side,key] of [['left','guideLeftFt'],['right','guideRightFt']])if(Object.hasOwn(change,key)){
   const nodes=r.geometries?.[id]?.nodes??[];
   if(!bays.length||bays.some(b=>{const g=nodes.filter(n=>n.meta?.designGuideSide===side&&n.meta?.designGuideBay===b.bayId);return change[key]===null?g.length!==0:g.length!==1||!eq(g[0].x,side==='left'?b.startMm+change[key]*304.8:b.endMm-change[key]*304.8);}))violations.push(id+': requested '+side+' guide not realized in every bay');
  }
 }
 if((changes.size||Object.keys(entry.patch.bayCenters??{}).length||Object.keys(entry.patch.bayDimensions??{}).length||Object.keys(entry.patch.spacingPositions??{}).length)&&(project.globalSettings?.rackCases??[]).some(c=>[c.settings,...Object.values(c.lineOverrides??{}).map(v=>v.settings)].some(s=>Object.keys(s?.memberCaseOverrides??{}).length||Object.keys(s?.nodeOverrides??{}).length)))unknown.push('Review member/node-specific case associations after changed schematic geometry');
 const assessmentCoverage=[...named.flatMap(c=>c.assessmentCoverage??[]),...(r.caseSet?.rangeAssessmentCoverage??[])];if(d.coverage.cases!==expectedCases||named.some(c=>c.status!=='CALCULATED'))unknown.push('Named case coverage incomplete');
 for(const a of assessmentCoverage)if(a.assessmentBasis==='REQUESTED_NOT_EVALUATED'||a.kind==='RANGE'&&a.issues.length)unknown.push('Requested member assessment unavailable / '+a.lineId+' / '+a.caseId);
 for(const a of assessmentCoverage)for(const issue of a.issues??[])if(issue.status==='FAILED')violations.push('Recorded failed assessment / '+[issue.lineId,issue.caseId,issue.id].filter(Boolean).join(' / '));
 if(r.resultMeaning?.support?.state!=='COMPLETE')unknown.push('Mapped support coverage incomplete');
 if(n>1&&(pairs.length!==pairCount||pairs.some(p=>!finite(p.minimumClearanceMm)||!finite(p.states?.operating?.clearanceMm))||named.some(c=>(c.clearancePairs??[]).length!==pairCount||c.clearancePairs.some(p=>!finite(p.minimumClearanceMm)))))unknown.push('Displaced clearance coverage incomplete');
 for(const [caseId,casePairs] of [['BASE',pairs],...named.map(c=>[c.id,c.clearancePairs??[]])])for(const p of casePairs)if(p.coverage?.state!=='COMPLETE_FOR_MODEL')unknown.push(caseId+': '+p.a+'/'+p.b+' component envelope coverage incomplete; clearance is a known-model subset.');
 for(const p of d.stationChecks)if(p.coverage.state!=='COMPLETE_FOR_MODEL')unknown.push(p.a+'/'+p.b+' station clearance coverage incomplete in '+p.governingState);
 if(requested&&(coupling.length!==expectedCases||coupling.some(c=>c.status!=='CALCULATED')))unknown.push('Requested shared compatibility unavailable');
 if((plan.objective==='nozzle'||plan.axes?.includes('nozzle')||plan.limits.nozzle!=null)&&!nozzle.authority.complete)unknown.push('Nozzle objective requires complete sourced vendor interaction records; available values remain visible in decision summary.');
 if(['nozzleForce','nozzleMoment'].some(k=>plan.objective===k||plan.axes?.includes(k)||plan.limits[k]!=null)&&!nozzle.complete)unknown.push('Selected nozzle wrench coverage incomplete; no full objective inferred.');
 for(const key of utilizationKeys)if((plan.objective===key||plan.axes?.includes(key)||plan.limits[key]!=null)&&!utilization[key].complete)unknown.push(key+': complete recorded source-backed utilization unavailable.');
 if(!finite(metrics[plan.objective]))unknown.push('Objective unavailable');
 for(const [k,max] of Object.entries(plan.limits)){if(max===null)continue;const v=metrics[k];if(!finite(v))unknown.push(k+' unavailable');else if(k==='clearance'?v<max:v>max)violations.push(k+' exceeds entered constraint');}
 for(const p of pairs)if(finite(p.minimumClearanceMm)&&finite(p.requestedClearanceMm)&&p.minimumClearanceMm<p.requestedClearanceMm)violations.push(p.a+'/'+p.b+' below owner clearance margin');
 for(const c of named)for(const p of c.clearancePairs??[]){const limit=p.requestedClearanceMm??candidate.structuralSettings?.rackSpacingMargin;if(finite(p.minimumClearanceMm)&&finite(limit)&&p.minimumClearanceMm<limit)violations.push(c.id+': '+p.a+'/'+p.b+' below owner clearance margin');}
 for(const p of d.stationChecks)if(finite(p.minimumClearanceMm)&&p.minimumClearanceMm<p.requestedClearanceMm)violations.push(p.a+'/'+p.b+' station hardware is below the clearance limit in '+p.governingState);
 const status=result.status==='UNDEFINED'?'INVALID':violations.length?'EXCEEDS':unknown.length?'UNASSESSED':'WITHIN_SCREEN';
 const criterionCoverage={force:finite(metrics.force)&&r.resultMeaning?.support?.state==='COMPLETE'&&d.coverage.cases===expectedCases,stress:finite(metrics.stress)&&result.status==='CALCULATED'&&d.coverage.lines===n&&d.coverage.cases===expectedCases,clearance:finite(metrics.clearance)&&!unknown.some(x=>/clearance|envelope coverage/i.test(x)),nominalUtilization:utilization.nominalUtilization.complete};
 return {...entry,status,metrics,criterionCoverage,decision:d,nozzleStudy:nozzle,utilizationStudy:utilization,impact,assessmentCoverage,coverageIssues:rackStudyCoverage(result,(project.lines??[]).map(l=>l.id)),layoutAuthority:r.layoutAuthority??null,realizationIssues:[...realizationIssues,...violations.filter(v=>v.includes('not realized'))],violations:[...new Set(violations)],unknown:[...new Set(unknown)],warnings:[...new Set([...(result.warnings??[]),...impactAdvisories])],basis:requested?'EXPLICIT_SHARED_STIFFNESS':'INDEPENDENT_SUPPORTS',lines:n};
}
export function solveRackStudy(project,assets,plan,progress){
 const rows=[],baseline=reconcileConstraintScreen(evaluateRackCandidate(project,assets,{id:'BASE',patch:{lineIds:[],height:null,width:null,scale:null}},plan),plan.limits);let i=0;
 for(const height of plan.heights)for(const width of plan.widths)for(const scale of plan.scales)for(const individual of individualPatches(plan.individual))for(const physical of plan.physicalProfiles??[{id:'Keep physical routes',edits:[]}]){rows.push(evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:{lineIds:plan.lineIds,height,width,scale,individual,physicalProfile:physical.id,physicalEdits:physical.edits}},plan));progress?.({done:rows.length,total:plan.count},rows.at(-1));}
 for(const profile of buildNestingProfiles(project,assets,plan.nestMargins??[],plan.limits.clearance)){rows.push(evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:{lineIds:[],height:null,width:null,scale:null,individual:profile.individual,nestingProfile:profile.id,nestingNotes:profile.notes}},plan));progress?.({done:rows.length,total:plan.count},rows.at(-1));}
 for(const profile of plan.spacingProfiles??[]){const row=evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:{lineIds:[],height:null,width:null,scale:null,spacingProfile:profile.id,spacingPositions:profile.positions}},plan);rows.push(row);progress?.({done:rows.length,total:plan.count},row);}
 for(const profile of plan.bayProfiles??[]){rows.push(evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:{lineIds:[],height:null,width:null,scale:null,bayCenters:profile.centers,bayProfile:profile.id}},plan));progress?.({done:rows.length,total:plan.count},rows.at(-1));}
 for(const profile of plan.bayDimensionProfiles??[]){rows.push(evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:{lineIds:[],height:null,width:null,scale:null,bayDimensions:profile.dimensions,bayDimensionProfile:profile.id}},plan));progress?.({done:rows.length,total:plan.count},rows.at(-1));}
 for(const entry of plan.guidedCandidates??[]){const row=evaluateRackCandidate(project,assets,entry,plan);rows.push(row);progress?.({done:rows.length,total:plan.count},row);}
 for(const profile of plan.coordinatedProfiles??[]){const next=coordinatedRackPatch(project,assets,profile,plan.transverseBounds??{},plan.limits,rackCandidate),entry={id:'R'+(++i),patch:next.patch};const row=next.reason?{...entry,status:'INVALID',metrics:{},violations:[],unknown:[next.reason],warnings:[],realizationIssues:[next.reason]}:evaluateRackCandidate(project,assets,entry,plan);rows.push(row);progress?.({done:rows.length,total:plan.count},row);}
 const refinement=[];for(const step of plan.steps??[]){const seed=chooseAdaptiveSeed([baseline,...rows],plan.limits.clearance),next=adaptiveRackPatch(project,assets,seed,step,plan.limits,plan.adaptiveBounds??{},rackCandidate);if(!next.patch){refinement.push({step,source:seed?.id??null,reason:next.reason});continue;}const row=evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:next.patch},plan);rows.push(row);refinement.push({step,source:seed.id,candidate:row.id,pair:next.patch.adaptivePair,clearance:row.metrics.clearance??null,status:row.status});progress?.({done:rows.length,total:plan.count},row);}
 for(const step of plan.transverseSteps??[]){const seed=chooseAdaptiveSeed([baseline,...rows],plan.limits.clearance),next=spacingPatch(project,assets,seed,step,plan.limits,plan.transverseBounds??{},rackCandidate,plan.spacingMode);if(!next.patch){refinement.push({kind:'transverse',step,source:seed?.id??null,reason:next.reason});continue;}const row=evaluateRackCandidate(project,assets,{id:'R'+(++i),patch:next.patch},plan);rows.push(row);refinement.push({kind:'transverse',step,source:seed.id,candidate:row.id,pair:next.patch.spacingPair,clearance:row.metrics.clearance??null,status:row.status});progress?.({done:rows.length,total:plan.count},row);}
 const ratioKeys=utilizationKeys.filter(k=>plan.objective===k||plan.axes?.includes(k)||plan.limits[k]!=null);
 for(let j=0;j<rows.length;j++)rows[j]=reconcileConstraintScreen(reconcileUtilizationComparison(baseline,reconcileNozzleComparison(baseline,rows[j]),ratioKeys),plan.limits);
 const rank={WITHIN_SCREEN:0,UNASSESSED:1,EXCEEDS:2,INVALID:3},score=r=>finite(r.metrics[plan.objective])?(plan.objective==='clearance'?-1:1)*r.metrics[plan.objective]:Infinity;
 rows.sort((a,b)=>rank[a.status]-rank[b.status]||score(a)-score(b)||Number(a.id.slice(1))-Number(b.id.slice(1)));
 const search={within:rows.filter(r=>r.status==='WITHIN_SCREEN').length,unassessed:rows.filter(r=>r.status==='UNASSESSED').length,exceeds:rows.filter(r=>r.status==='EXCEEDS').length,invalid:rows.filter(r=>r.status==='INVALID').length,nested:rows.filter(r=>r.patch.nestingProfile).length,coordinated:rows.filter(r=>r.patch.coordinatedProfile).length};
 const tradeoffs=designTradeoffs(rows,baseline,plan.axes??[plan.objective],['clearance']);
 return {rows,baseline,tradeoffs,search,refinement,plannedCount:plan.count,objective:plan.objective,recommendedId:rows.find(r=>r.status==='WITHIN_SCREEN')?.id??null};
}
