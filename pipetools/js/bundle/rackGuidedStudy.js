import { MM_PER_FT } from '../../../src/engine/units.js';
import { prepareRackStudy, evaluateRackCandidate } from './rackDesignStudy.js';
import { reconcileConstraintScreen } from '../common/designConstraintReview.js';

const finite = Number.isFinite;
export const guidedObjectives = {
  force: { label: 'Mapped support force', unit: 'N' },
  stress: { label: 'Nominal member stress', unit: 'MPa' },
  clearance: { label: 'Minimum sampled clearance', unit: 'mm' },
};

function projectConstraints(project) {
  const g = project.globalSettings ?? {}, cases = g.rackCases ?? [];
  const settings = [g.frameSettings, ...cases.flatMap(c=>[c.settings,...Object.values(c.lineOverrides??{}).map(l=>l.settings)])];
  const allowable = project.lines?.some(l=>l.allowableStressPsi>0||l.physicalRoute?.settings?.allowableStressMPa>0)
    || settings.some(s=>s?.allowableStressMPa>0||s?.allowableStressPsi>0||Object.values(s?.memberCaseOverrides??{}).some(m=>m?.allowableMPa>0));
  const clearance = project.structuralSettings?.rackSpacingMargin;
  return {
    minClearance: finite(clearance)&&clearance>=0 ? clearance : null,
    maxNominalUtilization: allowable ? 1 : null,
  };
}

export function guidedRackBaseline(project, assets, result) {
  if (!result) return null;
  const plan = prepareRackStudy(project, projectConstraints(project));
  const row=reconcileConstraintScreen(evaluateRackCandidate(project,assets,{id:'BASE',patch:{}},plan,result),plan.limits);
  return {row,limits:plan.limits,envelope:result.results?.envelope?.requiredCenteredWidthMm};
}

function sourceBays(project, result, lineId) {
  const g = project.globalSettings ?? {};
  const bays = g.bays?.length ? g.bays : [{id:'B1',spanFt:g.anchorDistanceFt??200,centerFraction:0.5}];
  return bays.map(bay => ({ ...bay, route: result?.results?.bayResults?.find(b=>b.id===bay.id)?.lines.find(l=>l.id===lineId) }));
}

function candidateFits(project, line, bay, depth, width) {
  const g=project.globalSettings??{}, span=Number(bay.spanFt), center=bay.route.centerFraction*span;
  const left=center-width/2, right=center+width/2;
  const limits=line.loopOverrides??{};
  const radius=g.methodology==='FRAME_GEOMETRY' ? Number(limits.elbowRadiusFt??0) : 0;
  if (!(depth*MM_PER_FT>=1&&width>2*radius&&depth>2*radius&&left>radius&&right<span-radius)) return false;
  if (finite(g.maxLoopHeightFt)&&depth>g.maxLoopHeightFt) return false;
  if (limits.guideLeftFt!=null&&!(limits.guideLeftFt>0&&limits.guideLeftFt<left-radius)) return false;
  if (limits.guideRightFt!=null&&!(limits.guideRightFt>0&&limits.guideRightFt<span-right-radius)) return false;
  return !(bay.supportStationsFt??g.supportStationsFt??[]).some(s=>finite(s)&&s>left&&s<right);
}

function candidates(project,line,bay,step) {
  const before={H_ft:bay.route.heightMm/MM_PER_FT,W_ft:bay.route.widthMm/MM_PER_FT};
  const requestedDepth=line.loopOverrides?.bayDimensions?.[bay.id]?.H_ft??line.loopOverrides?.H_ft;
  const out=[];
  for (const [key,label] of [['H_ft','Loop leg (Y)'],['W_ft','Loop width (X)']]) for (const delta of [-step,step]) {
    const value=Number((before[key]+delta).toFixed(9)), after={...before,[key]:value};
    if (Math.abs(value-before[key])<1e-7||!candidateFits(project,line,bay,after.H_ft,after.W_ft)) continue;
    // The sizing kernel derives depth from width when the owner has left depth blank.
    const keepDepth=key==='W_ft'&&requestedDepth==null;
    const fields={ [key]:value, ...(keepDepth?{H_ft:before.H_ft}:{}) };
    const changes=[{lineId:line.id,bayId:bay.id,field:label,before:before[key],after:value,unit:'ft'}];
    if(keepDepth)changes.push({lineId:line.id,bayId:bay.id,field:'Loop leg (Y) held at baseline',before:before.H_ft,after:before.H_ft,unit:'ft'});
    out.push({
      id:'R'+(out.length+1), label:label+(delta<0?' −': ' +')+step+' ft', reviewChanges:changes,
      patch:{bayDimensions:{[line.id]:{[bay.id]:fields}}},
    });
  }
  return out;
}

export function prepareGuidedRackStudy(project,result,options={}) {
  const line=project.lines?.find(l=>l.id===options.lineId);
  const bays=sourceBays(project,result,line?.id);
  const bay=bays.find(b=>b.id===options.bayId)??(bays.length===1?bays[0]:null);
  const step=Number(project.globalSettings?.defaultSpacingFt??2.5);
  const objective=Object.hasOwn(guidedObjectives,options.objective)?options.objective:'force';
  const model={line,bays,bay,step,objective,plan:null};
  if (!result) return {...model,issue:'The source calculation must finish before comparison.'};
  if (!line) return {...model,issue:'Choose a Section Designer line.'};
  if (line.physicalRoute) return {...model,issue:'Imported geometry is included in every calculation. Choose a schematic U-loop to vary dimensions.'};
  if (!bay) return {...model,issue:'Choose the bay to compare.'};
  if (!(bay.route?.heightMm>=1&&bay.route?.widthMm>0)) return {...model,issue:'This bay has no resolved U-loop. Review the loop leg, loop width and pipe section in Section Designer.'};
  if (!(finite(step)&&step>0)) return {...model,issue:'Enter a positive nesting step in Section Designer.'};
  const guidedCandidates=candidates(project,line,bay,step);
  if(!guidedCandidates.length)return {...model,issue:'No one-step change fits the bay geometry, loop limits and declared support stations.'};
  const base=prepareRackStudy(project,{...projectConstraints(project),objective});
  const plan={...base,heights:[],guidedCandidates,count:guidedCandidates.length};
  return {...model,plan};
}

export function guidedCriterion(row,key,limits={}) {
  const useRatio=key==='stress'&&finite(limits.nominalUtilization);
  const metric=useRatio?'nominalUtilization':key;
  const value=row?.metrics?.[metric], limit=limits[metric];
  if (!finite(limit)||!finite(value)||!row?.criterionCoverage?.[metric]) return 'Unassessed';
  return (key==='clearance'?value<limit:value>limit)?'Exceeds limit':'Within limit';
}
