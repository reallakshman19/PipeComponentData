import {rackEndPreset,applyRackEnd} from '../rack/supportOwnership.js';
import { MM_PER_FT } from '../units.js';
import { resolveRackLineSection } from '../props/catalogBridge.js';
import { resolveMaterialProperties } from '../props/materialProps.js';
import { readFinite } from '../../validation/preSolveChecks.js';

import {supportPreset,SUPPORT_PRESETS} from '../frame/supportPresets.js';

export function projectRackLineToCanonical(line = {}, opts = {}) {
  const g = opts.globalSettings || {};
  const bay = opts.bay || { id: 'B1', spanFt: g.anchorDistanceFt ?? 200, centerFraction: 0.5, startMm: 0 };
  const assets = opts.assets || {};
  const pipe=resolveRackLineSection(line,assets);
  if (pipe.missing) return null;

  const materialOptions={
    rangePolicy: line.materialRangePolicy ?? g.materialRangePolicy,
    allowFamilyScreening:line.allowFamilyScreening??g.allowFamilyScreening,
    materialCurves: line.materialCurves ?? g.materialCurves?.[line.material],
    modulusPsi: line.modulusPsi ?? line.materialProps?.modulusPsi,
    expansionInPer100ft: line.expansionInPer100ft ?? line.materialProps?.expansionInPer100ft,
  };
  const declaredMaterial=line.material||g.frameSettings?.defaultMaterial||null;
  const declaredOperate=line.tOperate??g.frameSettings?.tOperate??null;
  const declaredInstall=line.tInstall??g.tInstall??g.frameSettings?.tInstall??null;
  const sourceInputBasis={material:declaredMaterial??null,operateF:declaredOperate,installF:declaredInstall,materialBasis:declaredMaterial?'DECLARED':'LEGACY_SCREENING',operatingBasis:declaredOperate==null?'LEGACY_SCREENING':'DECLARED',installationBasis:declaredInstall==null?'LEGACY_SCREENING':'DECLARED'};
  // Retain the editable legacy screening calculation without presenting its assumed values as sourced.
  const mat=resolveMaterialProperties(declaredMaterial??'Carbon Steel',declaredOperate??70,declaredInstall??70,materialOptions);

  const startMm = Number(bay.startMm || 0);
  const spanMm = Number(bay.spanFt ?? g.anchorDistanceFt ?? 200) * MM_PER_FT;
  const centerMm = startMm + spanMm * Number(bay.centerFraction ?? 0.5);
  const baseX = Number(opts.x_mm ?? line.spacing_override ?? 0);
  const elevZ = Number(opts.y_mm ?? 4600);
  const tier = Number(line.tier || 1);

  const wMm = Number(opts.widthMm ?? (Number(line.loopOverrides?.W_ft ?? opts.defaultW_ft ?? 10) * MM_PER_FT));
  const dirSign = line.loopDir === 'South' ? 1 : -1;
  const hMm = dirSign * Number(opts.heightMm ?? (Number(line.loopOverrides?.H_ft ?? opts.defaultH_ft ?? 10) * MM_PER_FT));
  const riseFt=line.is3DLoop?readFinite(line.loopRiseFt):null;
  const raisedZ=riseFt>0?elevZ+riseFt*MM_PER_FT:null;

  const x1 = centerMm - wMm / 2;
  const x2 = centerMm + wMm / 2;
  const apexY = baseX + hMm;
  const leftSup = startMm + Math.min(spanMm * 0.1, Math.max(500, (x1 - startMm) / 2));
  const rightSup = startMm + spanMm - Math.min(spanMm * 0.1, Math.max(500, (startMm + spanMm - x2) / 2));

  let rawPts = Math.abs(hMm) >= 1
    ? [
      [startMm, baseX, 'ANCHOR', `A-${Math.round(startMm)}`],
      [leftSup, baseX, 'SUPPORT', `S-${Math.round(leftSup)}`],
      [x1, baseX, 'FREE', null],
      ...(raisedZ==null?[]:[[x1,baseX,'FREE',null,null,raisedZ]]),
      [x1, apexY, 'FREE', null, null, raisedZ],
      [x2, apexY, 'FREE', null, null, raisedZ],
      ...(raisedZ==null?[]:[[x2,baseX,'FREE',null,null,raisedZ]]),
      [x2, baseX, 'FREE', null],
      [rightSup, baseX, 'SUPPORT', `S-${Math.round(rightSup)}`],
      [startMm + spanMm, baseX, 'ANCHOR', `A-${Math.round(startMm + spanMm)}`],
    ]
    : [
      [startMm, baseX, 'ANCHOR', `A-${Math.round(startMm)}`],
      [leftSup, baseX, 'SUPPORT', `S-${Math.round(leftSup)}`],
      [rightSup, baseX, 'SUPPORT', `S-${Math.round(rightSup)}`],
      [startMm + spanMm, baseX, 'ANCHOR', `A-${Math.round(startMm + spanMm)}`],
    ];
  const warnings=[],advisories=[];
  if(line.is3DLoop&&raisedZ==null)advisories.push('A positive vertical rise is required for a spatial loop. This schematic uses the plan geometry.');
  if(raisedZ!=null&&Math.abs(hMm)<1)advisories.push('A spatial loop also requires a positive loop leg (Y). This schematic uses a straight run.');
  if(!declaredMaterial||declaredOperate==null||declaredInstall==null)advisories.push('Material or temperature input unspecified; editable legacy screening basis retained (Carbon Steel / 70 °F only for missing fields). Confirm actual material and temperatures.');
  const stations=opts.outboardSupport ? [] : bay.supportStationsFt??g.supportStationsFt;
  if(Array.isArray(stations)){
    rawPts=rawPts.filter(p=>p[2]!=='SUPPORT');
    const valid=[];
    for(const v of stations){
      if(!Number.isFinite(v)||v<=0||v*MM_PER_FT>=spanMm){warnings.push('Support station '+v+' ft is outside the open bay interval; not applied.');continue;}
      const x=startMm+v*MM_PER_FT;
      if(!valid.some(s=>Math.abs(s-x)<1e-6))valid.push(x);
    }
    for(const x of valid.sort((a,b)=>a-b)){
      const tag='S-'+Number(x.toFixed(6));
      const at=rawPts.findIndex(p=>Math.abs(p[0]-x)<1e-6&&Math.abs(p[1]-baseX)<1e-6&&(p[5]??elevZ)===elevZ);
      if(at>=0){rawPts[at]=[x,baseX,'SUPPORT',tag];continue;}
      const i=rawPts.findIndex((p,i)=>i>0&&Math.abs(p[1]-baseX)<1e-6&&Math.abs(rawPts[i-1][1]-baseX)<1e-6&&x>rawPts[i-1][0]&&x<p[0]);
      if(i<0){warnings.push('Support station '+((x-startMm)/MM_PER_FT)+' ft does not intersect the baseline pipe route; not applied.');continue;}
      rawPts.splice(i,0,[x,baseX,'SUPPORT',tag]);
    }
  }else warnings.push('Legacy generated support positions; supply actual bay support stations for physical rack load schedules.');
  // Put authored guides on the real straight tangent, not only in the preliminary sizing model.
  const guideStations=[];
  const guides = [['left',line.loopOverrides?.guideLeftFt],['right',line.loopOverrides?.guideRightFt]];
  if (opts.outboardSupport && guides.some(([, offset]) => offset != null)) advisories.push('Outboard pipe restraints come from the cantilever support table. Set guides at their bracket stations.');
  for(const [side,offset] of opts.outboardSupport ? [] : guides){
    if(offset==null)continue;
    const x=side==='left'?startMm+offset*MM_PER_FT:startMm+spanMm-offset*MM_PER_FT;
    if(!Number.isFinite(offset)||offset<=0||x<=startMm||x>=startMm+spanMm||(Math.abs(hMm)>=1&&(side==='left'?x>=x1:x<=x2))||guideStations.some(v=>Math.abs(v-x)<1e-6)){warnings.push('Support station guide '+side+' outside straight tangent or duplicate; not applied.');continue;}
    const at=rawPts.findIndex(q=>Math.abs(q[0]-x)<1e-6&&Math.abs(q[1]-baseX)<1e-6);
    if(at>=0){
      const old=rawPts[at],preset=line.supportPreset??g.supportPreset??'VERTICAL';
      if(old[2]!=='SUPPORT'||!['VERTICAL','GUIDE_X'].includes(preset)){warnings.push('Support station guide '+side+' conflicts with existing restraint; not applied.');continue;}
      rawPts[at]=[x,baseX,'GUIDE_X',old[3],side];
    }else{
      const i=rawPts.findIndex((q,i)=>i>0&&Math.abs(q[1]-baseX)<1e-6&&Math.abs(rawPts[i-1][1]-baseX)<1e-6&&x>rawPts[i-1][0]&&x<q[0]);
      if(i<0){warnings.push('Support station guide '+side+' misses the straight pipe; not applied.');continue;}
      rawPts.splice(i,0,[x,baseX,'GUIDE_X','S-'+Number(x.toFixed(6)),side]);
    }
    guideStations.push(x);
  }
  if (opts.outboardSupport) {
    rawPts = rawPts.map(([x, y, , , , z]) => [x, y, 'FREE', null, null, z]);
    for (const x of opts.cantileverStationsMm ?? []) {
      if (rawPts.some(p => Math.abs(p[0] - x) < 1e-6 && p[1] === baseX)) continue;
      const i = rawPts.findIndex((p, index) => index > 0 && p[1] === baseX && rawPts[index - 1][1] === baseX
        && x > rawPts[index - 1][0] && x < p[0]);
      if (i >= 0) rawPts.splice(i, 0, [x, baseX, 'FREE', null]);
    }
  }
  const pts = rawPts.filter((p, i) => i === 0 || Math.hypot(p[0] - rawPts[i - 1][0], p[1] - rawPts[i - 1][1], (p[5]??elevZ)-(rawPts[i-1][5]??elevZ)) >= 1e-3);

  const props = {
    ...(line.useCatalogPipeWeight??g.useCatalogPipeWeight?{catalogRowId:pipe.sourceId??'PIPE|UNAVAILABLE',catalogWeightKey:'weightKgPerM'}:{}),
    pipeSectionSource:pipe.sourceId,pipeSectionBasis:pipe.sectionBasis,
    od_mm: pipe.odMm,
    wall_mm: pipe.wallMm,
    corrosionMm: line.corrosionMm ?? 0,
    millTolerance: line.millTolerance ?? 0,
    thermalStrain: mat.thermalStrain,thermalDerived:true,materialOptions,tOperate:declaredOperate??70,tInstall:declaredInstall??70,sourceInputBasis,
    materialBasis: mat.basis,
    materialWarnings: mat.warnings,
    modulusMPa: mat.E_MPa,
    fluidDensityKgM3: line.fluidDensityKgM3 ?? g.fluidDensityKgM3,
    densityKgM3: line.densityKgM3 ?? g.densityKgM3,
    insulationMm: line.insulationThk,
    insulationDensityKgM3: line.insulationDensityKgM3 ?? g.insulationDensityKgM3,
  };

  const prefix = `${line.id}-${bay.id || 'B1'}`;
  let nodes = pts.map(([x, y, restraint, tag, guideSide, z], i) => ({
    id: `${prefix}-N${i}`,
    x,
    y,
    z: z ?? elevZ,
    restraint,
    meta: {
        ...(tag ? { sketcherSupport: { restraint: supportPreset(restraint==='ANCHOR'?'ANCHOR':restraint==='GUIDE_X'?'GUIDE_X':SUPPORT_PRESETS.includes(line.supportPreset??g.supportPreset)?(line.supportPreset??g.supportPreset):'VERTICAL'), supportTag: tag }, rackGroup: `${tag}-T${tier}`, ...(Number.isFinite(opts.beamTopMm) ? { rackBeamTopMm: opts.beamTopMm } : {}) } : {}),
      sketcherType: restraint.toLowerCase(),
      ...(guideSide?{designGuideSide:guideSide,designGuideBay:bay.id??'B1'}:{}),
    },
  }));

  const ends=opts.outboardSupport?[]:['start','end'];for(const [i,end] of ends.entries()){const spec=rackEndPreset(line,bay,g,end);if(spec.invalid)warnings.push('Unrecognized '+end+' support preset; legacy anchor retained.');if(!spec.explicit)advisories.push('Unspecified or invalid '+end+' support preset: legacy anchor is a screening assumption, not a confirmed physical restraint. Set the rack end restraint explicitly.');const n=i===0?0:nodes.length-1;nodes[n]=applyRackEnd(nodes[n],spec,tier);}
  const contact=line.supportContact??g.supportContact;
  if(contact?.enabled===true)for(const n of nodes)if(n.restraint==='SUPPORT'){
    n.meta.sketcherSupport.restraint={};
    n.meta.contacts=[{axis:'z',sign:1,gapMm:contact.gapMm??0,frictionCoefficient:contact.frictionCoefficient??0}];
  }
  const segments = [];
  for (let i = 1; i < nodes.length; i += 1) {
    const rackLoopLeg = [nodes[i - 1], nodes[i]].some(n => n.y !== baseX || n.z !== elevZ);
    segments.push({
      id: `${prefix}-S${i}`,
      startNodeId: nodes[i - 1].id,
      endNodeId: nodes[i].id,
      type: 'PIPE',
      material: declaredMaterial ?? mat.materialKey,
      diameter: pipe.odMm,
      thickness: pipe.wallMm,
      meta: { ...props, ...(rackLoopLeg ? { rackLoopLeg: true } : {}) },
    });
  }

  return { unit: 'mm', nodes, segments, baySpanMm: spanMm, startMm, endMm: startMm + spanMm,warnings,advisories };
}
