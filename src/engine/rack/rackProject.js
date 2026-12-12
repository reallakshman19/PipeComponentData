import {createClearanceIndexSession} from './clearanceIndex.js';
import {physicalRackRoute,rackPhysicalLineSettings} from './physicalRoute.js';
import {summarizeRackResults} from '../frame/resultMeaning.js';
import {supportExtrema} from '../frame/supportExtrema.js';
import {rackScheduleRows} from '../frame/staticResults.js';
import {rackBaseSettings,selectRackLineCase,rackLineCaseSpec} from './caseSelection.js';
import {mergeRackBoundary} from './supportOwnership.js';
import {solveRackCaseSet,transferRackReactions} from './rackCases.js';
import { clearanceModel,minimumClearance,clearanceStateCoverage,rackEnvelopeWidth } from './clearance.js';
import { MM_PER_FT, UNIT_CONTRACTS } from '../units.js';
import { projectRackLineToCanonical } from '../adapters/rackToCanonical.js';
import {solveCommonStatic,isPhysicalMethod} from '../flexibility/staticDispatch.js';
import { solvePipeRackKernel } from './loopOrder.js';
import { solveRackLayoutKernel } from './rackLayout.js';
import {rackLayoutDependency,rackLayoutStatus} from './analysisAuthority.js';
import { rackPipeBearing } from './pipeBearing.js';
import { buildRackLoopBay, rackLoopBayOperating } from './loopBayEnvelope.js';
import { designRevision, rackCatalogRevision } from './rackRevision.js';
import { resolveSpacingRules } from './spacingRules.js';
import { buildStationHardware } from './stationHardware.js';
import { assessStationClearance } from './stationClearance.js';
import { attachRackCantilevers, bracketsForLine, rackCantileverGeometry } from './rackCantilevers.js';
import { outboardLine } from './rackColumnWidth.js';

export function buildRackProjectGeometry(project = {}, assets = {}) {
  const lines = project.lines || [];
  const g = project.globalSettings || {};
  const ss = project.structuralSettings || {};
  const bays = Array.isArray(g.bays) && g.bays.length
    ? g.bays
    : [{ id: 'B1', spanFt: g.anchorDistanceFt ?? 200, centerFraction: 0.5 }];

  if (!lines.length || bays.some((b) => !(Number(b.spanFt) > 0))) {
    return {lines,g,ss,bayResults:[],geometries:{},warnings:['Rack needs >=1 line and positive bay spans.'],invalid:true};
  }

  const maxSpan = Math.max(...bays.map((b) => Number(b.spanFt)));
  const layout = solveRackLayoutKernel(lines, { ...g, anchorDistanceFt: maxSpan }, ss, assets);
  const endMm = bays.reduce((sum, bay) => sum + Number(bay.spanFt) * MM_PER_FT, 0);
  const cantileverGeometry = rackCantileverGeometry(ss, layout, endMm);
  layout.revisions = { project: designRevision('rack', project), catalog: rackCatalogRevision(assets), rules: layout.spacingRules.version };
  const warnings = [...(layout.diagnostics || []).map((d) => d.message)];
  const clearance = layout.clearanceMm;
  const bayResults = [];
  const geometries = {};
  const actual=new Set();
  for(const line of lines){
    const route=physicalRackRoute(line);if(!route)continue;actual.add(line.id);
    if(route.error){warnings.push(line.id+': '+route.error);continue;}
    geometries[line.id]=route.geometry;
    warnings.push(line.id+': actual physical route used once in global coordinates; bay layout remains schematic.',...route.warnings.map(w=>line.id+': '+w));
  }
  const schematic=lines.filter(l=>!actual.has(l.id));

  let startMm = 0;
  for (const bay of bays) {
    const baySpanFt = Number(bay.spanFt);
    const baySchematic=schematic.map(l=>{const v=l.loopOverrides?.bayDimensions?.[bay.id];return v?{...l,loopOverrides:{...l.loopOverrides,...v}}:l;});
    const loopRes = baySchematic.length?solvePipeRackKernel(baySchematic, { ...g, anchorDistanceFt: baySpanFt }, g.methodology ?? 'GUIDED_CANTILEVER', {}, assets):{lines:[],diagnostics:[],sortedLineIds:[]};
    warnings.push(...(loopRes.diagnostics??[]).map(d=>d.message));
    const bayLines = [];
    for (const item of loopRes.lines) {
      const pos = layout.layout.find((p) => p.id === item.id && !p.isFutureSlot);
      if (!pos){warnings.push(item.id+' / '+bay.id+': no rack position; bay geometry unavailable.');continue;}
      if(!Number.isFinite(item.dimensions.H_ft)||!Number.isFinite(item.dimensions.W_ft)){warnings.push(item.id+' / '+bay.id+': loop geometry unresolved; enter the loop leg (Y), or zero for a straight run, and loop width (X).');continue;}
      const wMm = item.dimensions.W_ft * MM_PER_FT;
      const hMm = item.dimensions.H_ft * MM_PER_FT;
      // Explicit owner per-line center; retain bay source center if requested legs cannot fit.
      const sourceCenter=Number(bay.centerFraction??0.5),requested=item.loopOverrides?.bayCenterFractions?.[bay.id],spanMm=baySpanFt*MM_PER_FT;
      const fits=v=>Number.isFinite(v)&&v>0&&v<1&&(Math.abs(hMm)<1||v*spanMm-wMm/2>0&&v*spanMm+wMm/2<spanMm);
      const centerFraction=requested==null?sourceCenter:fits(requested)?requested:sourceCenter;
      if(requested!=null&&!fits(requested))warnings.push(item.id+' / '+bay.id+': requested loop center outside bay tangent; source center retained.');
      const bearing = rackPipeBearing(pos.y_mm, pos.odMm, pos.insulationThk);
      const geom = projectRackLineToCanonical({ ...item, tier: pos.tier }, {
        bay: { ...bay, spanFt: baySpanFt, startMm, centerFraction },
        x_mm: pos.x_mm, y_mm: bearing.centerMm, beamTopMm: bearing.beamTopMm, widthMm: wMm, heightMm: hMm,
        outboardSupport: outboardLine(pos), cantileverStationsMm: bracketsForLine(cantileverGeometry, pos).map(row => row.stationMm),
        globalSettings: g, assets,
      });
      if (!geom){warnings.push(item.id+' / '+bay.id+': pipe section unavailable; bay geometry not generated.');continue;}
      warnings.push(...[...(geom.warnings??[]),...(geom.advisories??[])].map(w=>item.id+' / '+bay.id+': '+w));
      bayLines.push({ id: item.id, bayId: bay.id, tier: pos.tier, centerFraction, widthMm: wMm, heightMm: hMm, baselineMm: pos.x_mm, elevationMm: bearing.centerMm, beamTopMm: bearing.beamTopMm, requiredLengthFt: item.dimensions.L_req_ft });
      const target = geometries[item.id] ??= { unit: 'mm', nodes: [], segments: [],warnings:[] };target.warnings.push(...(geom.warnings??[]));
      const existingEnd = target.nodes.at(-1);
      if (!existingEnd) {
        target.nodes.push(...geom.nodes);
        target.segments.push(...geom.segments);
      } else {
        const first=geom.nodes[0],gap=Math.hypot(first.x-existingEnd.x,first.y-existingEnd.y,first.z-existingEnd.z);
        if(gap>1e-6){warnings.push(item.id+' / '+bay.id+': noncontiguous bay; kept as separate anchored span, no fabricated connecting member.');target.nodes.push(...geom.nodes);target.segments.push(...geom.segments);target.discontinuous=true;}
        else{const merged=mergeRackBoundary(existingEnd,first);target.nodes[target.nodes.length-1]=merged.node;target.warnings.push(...merged.warnings);warnings.push(...merged.warnings.map(w=>item.id+': '+w));target.nodes.push(...geom.nodes.slice(1));target.segments.push({ ...geom.segments[0], startNodeId: existingEnd.id }, ...geom.segments.slice(1));}
      }
    }
    bayResults.push({ id: bay.id, spanFt: baySpanFt, startMm, endMm: startMm + baySpanFt * MM_PER_FT, lines: bayLines, sortedLineIds: loopRes.sortedLineIds });
    startMm += baySpanFt * MM_PER_FT;
  }

  const actualLineIds = [...actual];
  const cantileverSupports = attachRackCantilevers(cantileverGeometry, lines, geometries, layout, actualLineIds);
  warnings.push(...cantileverSupports.diagnostics.map(item => item.message));
  const loopBay = buildRackLoopBay(ss, layout, lines, geometries, actualLineIds);
  const stationHardware = buildStationHardware(lines, geometries, layout.layout, assets);
  warnings.push(...(loopBay?.warnings ?? []));
  return {lines,g,ss,layout,warnings,clearance,bayResults,geometries,actualLineIds,loopBay,stationHardware,cantileverSupports};
}

// Single source resolver used by both linked workspaces, including selected-line fallback.
export function resolveRackLineInput(project={},assets={},caseId='BASE'){
 const matched=project.lines?.find(l=>l.id===project.selectedLineId);
 if(project.requireSelectedLine&&!matched){const error='Linked rack line '+project.selectedLineId+' is unavailable. Select an existing source line; no other line has been substituted.';return {id:project.selectedLineId,geometry:null,settings:null,caseId,spec:null,warnings:[error],error};}
 const line=matched??project.lines?.[0],id=line?.id;
 const built=buildRackProjectGeometry(project,assets),blocked=built.cantileverSupports?.blockedLineIds.includes(id);
 const geometry=blocked?null:built.geometries[id]??null,selected=selectRackLineCase(project,id,caseId,assets),spec=rackLineCaseSpec(project,id,geometry,assets);
 return {id,geometry,settings:selected.settings,caseId:selected.caseId,definition:selected.definition,spec,warnings:[...new Set([...built.warnings,...selected.warnings,...spec.warnings,...(project.globalSettings?.rackCouplingJson?['Selected-line calculation is independent; use Whole rack for shared support compatibility.']:[])])],error:geometry?null:built.warnings.join(' ')||'Selected rack line unavailable.'};
}
export function solveRackProjectKernel(project={},assets={}){
  const {lines,g,ss,layout,warnings,bayResults,geometries,invalid,actualLineIds=[],loopBay:coldBay,stationHardware,cantileverSupports}=buildRackProjectGeometry(project,assets);
  if(invalid)return {methodId:'RACK_MULTI_BAY_SPATIAL_PROJECT',status:'UNDEFINED',warnings,results:{bayResults:[],frameResults:{},supportGroups:{},clearancePairs:[]}};
  const baseSettings=rackBaseSettings(g,assets);
  const couplingRequested=typeof g.rackCouplingJson==='string'?!!g.rackCouplingJson.trim():g.rackCouplingJson!=null;
  const blocked=new Set(cantileverSupports.blockedLineIds), analyzable=Object.fromEntries(Object.entries(geometries).filter(([id])=>!blocked.has(id)));
  const caseSet=(couplingRequested||actualLineIds.length||g.rackCases?.length||g.rackRanges?.length||g.rackNozzlesJson||g.nozzleDefinitions?.length||baseSettings.nozzleDefinitions?.length)?solveRackCaseSet(analyzable,{...baseSettings,nozzleDefinitions:baseSettings.nozzleDefinitions??g.nozzleDefinitions},g.rackCases??[],{clearanceSubdivisions:g.clearanceSubdivisions??8,ranges:g.rackRanges??[],nozzlesJson:g.rackNozzlesJson,project,assets,spacingRules:layout.spacingRules,expectedLineIds:lines.map(l=>l.id)}):null;
  const frameResults = {},coldFrameResults={},failedLines=[...blocked];
  const supportGroups = {};
  for (const [id, model] of Object.entries(analyzable)) {
    const settings=rackPhysicalLineSettings(lines.find(l=>l.id===id),baseSettings);
    let res;try{const base=caseSet?.lineCalculations?.[id]?.results?.cases?.BASE;res=base?base.frame:solveCommonStatic(model,settings);if(!res?.results?.nodeResults)throw Error(res?.warnings?.join('; ')||base?.warnings?.join('; ')||'Base static solution unavailable.');}catch(e){failedLines.push(id);warnings.push(id+': '+e.message);continue;}
    if(g.compareColdState===true){try{if(caseSet?.coupling){const cold=caseSet.coldFrames?.[id];if(cold)coldFrameResults[id]=cold;else warnings.push(id+' cold: coupled comparison unavailable; independent comparison omitted.');}else coldFrameResults[id]=solveCommonStatic(model,{...settings,thermalEnabled:false});}catch(e){warnings.push(id+' cold: '+e.message);}}
    frameResults[id] = res;
    warnings.push(...(res.warnings ?? []).map(message => `${id}: ${message}`));
    transferRackReactions(model,res,id,supportGroups);
     if(actualLineIds.includes(id))for(const n of model.nodes??[]){const f=res.results.nodeResults?.[n.id]?.reaction;if(!n.meta?.rackGroup&&f?.some(v=>Math.abs(v)>1e-6))warnings.push(id+' / '+n.id+': reaction belongs to an unmapped physical support; not assigned to a rack bent.');}
  }

  const clearancePairs=[],ids=Object.keys(geometries),samples=g.clearanceSubdivisions??8,indexSession=createClearanceIndexSession();
  if(!Number.isInteger(samples)||samples<1||samples>64)throw Error('Clearance subdivisions must be 1–64.');
  const models=Object.fromEntries(ids.map(id=>[id,{static:clearanceModel(geometries[id],null,samples,frameResults[id]?.results?.clearanceBasis),operating:(frameResults[id]?.status==='CALCULATED'||frameResults[id]?.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D'&&frameResults[id]?.results?.nodeResults)?clearanceModel(geometries[id],frameResults[id],samples):null,cold:(coldFrameResults[id]?.status==='CALCULATED'||coldFrameResults[id]?.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D'&&coldFrameResults[id]?.results?.nodeResults)?clearanceModel(geometries[id],coldFrameResults[id],samples):null}]));
  const loopBay = rackLoopBayOperating(coldBay, layout, lines, geometries, actualLineIds, models);
  const stationClearance = assessStationClearance(stationHardware, layout, geometries, models, caseSet, samples, g.compareColdState === true);
  const pairLines = new Map(lines.map(line => [line.id, line]));
  warnings.push(...(loopBay?.warnings ?? []));
  for(const [id,m] of Object.entries(models))for(const v of Object.values(m))if(v)warnings.push(...v.warnings.map(w=>id+': '+w));
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
    const a=ids[i],b=ids[j],states={};
    const limit=resolveSpacingRules(layout.spacingRules,pairLines.get(a),pairLines.get(b)).values.clearanceMm;
    for(const key of ['static','operating','cold'])if(models[a][key]&&models[b][key])states[key]=minimumClearance(models[a][key],models[b][key],indexSession);
    const valid=Object.entries(states).filter(([,v])=>v&&Number.isFinite(v.clearanceMm));
    const governing=valid.reduce((best,x)=>!best||x[1].clearanceMm<best[1].clearanceMm?x:best,null);
    const min=governing?.[1].clearanceMm??null;
    clearancePairs.push({a,b,minimumClearanceMm:min,criticalSegments:governing?.[1].criticalSegments??null,criticalSources:governing?.[1].criticalSources??null,geometryAccuracy:governing?.[1].geometryAccuracy??null,governingState:governing?.[0]??null,states,coverage:clearanceStateCoverage(states,g.compareColdState===true?['static','operating','cold']:['static','operating']),requestedClearanceMm:limit,basis:isPhysicalMethod(baseSettings)?'PHYSICAL_ARC_AND_SAMPLED_INTEGRATED_CENTERLINE':'PHYSICAL_ARC_CAPSULE_AND_SAMPLED_SOLVED_MESH_ENVELOPES'});
    if(min!==null&&min<limit)warnings.push(a+'/'+b+': '+governing[0]+' clearance '+min.toFixed(1)+' mm < '+limit+' mm.');
    if(!states.operating)warnings.push(a+'/'+b+': operating displacement clearance unavailable.');
  }
  const envelope=rackEnvelopeWidth(layout.layout.filter(row => !outboardLine(row)),ss);
  warnings.push(isPhysicalMethod(baseSettings)?'Physical displacement clearance adaptively sampled from integrated strain fields; not a conservative continuous minimum, partial input states remain partial.':'Clearance uses physical arc, tapered pipe/insulation and explicit body envelope capsules; displaced positions sampled from solved mesh. Polynomial frame interpolation adds a chord-error capsule enclosure for represented geometry only. Not a swept-motion or detailed solid collision check. Body envelopes require source dimensions.');

  if(caseSet)warnings.push(...caseSet.warnings);
  const resultMeaning=summarizeRackResults(lines.map(l=>l.id),geometries,frameResults,supportGroups);
  const totalMassKg=resultMeaning.mass.knownMassKg,totalSupportForceN=resultMeaning.support.knownForceN,maxResidual=resultMeaning.residual.value;
  if(resultMeaning.mass.state!=='COMPLETE')warnings.push('Rack mass is incomplete; numeric value is the known applied subtotal, not total physical mass.');
  if(resultMeaning.support.state!=='COMPLETE')warnings.push('Rack reactions are incomplete; only mapped known support contributions are reported.');
  const layoutAuthority=rackLayoutStatus(rackLayoutDependency(lines,actualLineIds,geometries),layout);
  if(!layoutAuthority.requiredForEquilibrium&&layout.status==='NOT_QUALIFIED')warnings.push('Schematic layout is incomplete; actual canonical routes own the equilibrium and clearance model. Layout diagnostics retained; no schematic width or layout acceptance inferred.');
  const status = Object.keys(frameResults).length === lines.length && !failedLines.length && Object.values(frameResults).every(r=>r.status==='CALCULATED') && !Object.values(geometries).some(g=>g.discontinuous||g.warnings?.some(w=>w.startsWith('Support station')||w.includes('differing explicit end restraints'))) && bayResults.every(b=>b.lines.length===lines.length-actualLineIds.length) && (!caseSet?.coupling||caseSet.coupling.BASE?.status==='CALCULATED') && (!layoutAuthority.requiredForEquilibrium||layout.status !== 'NOT_QUALIFIED') && (!loopBay||loopBay.status==='FITS'&&loopBay.operating?.status==='FITS') ? 'CALCULATED'
    : Object.keys(frameResults).length ? 'PARTIAL' : 'UNDEFINED';

  return {
    methodId: isPhysicalMethod(baseSettings)?'RACK_MULTI_BAY_PHYSICAL_FLEXIBILITY':'RACK_MULTI_BAY_SPATIAL_PROJECT',
    engineeringLevel: 'LINEAR_ELASTIC_FRAME',
    unitSystem: UNIT_CONTRACTS.METRIC_FRAME,
    status,
    warnings: [...new Set(warnings)],
    residualMetrics: { freeResidualMax: maxResidual },
    formulaIds: ['PIPERACK_LOOP_ORDER',isPhysicalMethod(baseSettings)?'PHYSICAL_FORCE_FLEXIBILITY_3D':'EULER_BERNOULLI_3D_12X12','RACK_BENT_LOAD_TRANSFER'],
    results: { layout,layoutAuthority,bayResults,geometries,actualLineIds,baseSettings,frameResults,coldFrameResults,supportGroups,signedSupportExtrema:supportExtrema(rackScheduleRows({supportGroups,caseSet,status})),clearancePairs,stationClearance,envelope,cantileverSupports,...(loopBay?{loopBay}:{}),failedLines,totalMassKg,totalSupportForceN,resultMeaning,caseSet },
  };
}
