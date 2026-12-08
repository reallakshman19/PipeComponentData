import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePipeSpan,calculatePipeSpanDetailRows,normalizePipeSpanInput} from '../pipetools/js/pipeSpan/calculate.js';
import {buildContinuousSpanModel,mapSectionLineToSpanPatch} from '../pipetools/js/pipeSpan/continuousModel.js';
import {solvePhysicalBeam} from '../src/engine/screening/physicalBeam.js';

const near=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,`${a} != ${b}`);
const custom={nps:8,schedule:'CUSTOM',odMm:200,thicknessMm:10,insulationMm:40};
const input={customRow:custom,service:'WATER',insulation:'INSULATED',steelDensityGcm3:7.85,waterDensityKgM3:1000,insulationDensityKgM3:150};
const A=Math.PI/4*(200**2-180**2),I=Math.PI/64*(200**4-180**4),Z=I/100;
const w=9.81*(A*.00785+Math.PI/4*180**2*.001+Math.PI/4*(280**2-200**2)*.00015);

test('exact schedule identity and invalid custom geometry never substitute a legacy row',()=>{
  const miss=calculatePipeSpan({nps:12,schedule:'Sch 40'});
  assert.equal(miss.status,'UNDEFINED');assert.equal(miss.input.schedule,'Sch 40');
  assert.equal(miss.governingSpanM,undefined);assert.equal(miss.row.odMm,null);
  const wrong=calculatePipeSpan({customRow:{...custom,thicknessMm:0}});
  assert.equal(wrong.status,'UNDEFINED');assert.equal(wrong.row.thicknessMm,0);
  assert.equal(calculatePipeSpanDetailRows({nps:12,schedule:'Sch 40'}).length,0);
  const std=calculatePipeSpan({nps:12,schedule:'STD'});
  assert.equal(std.status,'CALCULATED');near(std.row.thicknessMm,9.53);
});
test('exact annulus, insulation and contents load; positive physical constants; explicit base override',()=>{
  const r=calculatePipeSpan(input);
  assert.equal(r.status,'CALCULATED');near(r.engineering.totalWeightNPerM,w);near(r.engineering.momentOfInertiaMm4,I);near(r.engineering.sectionModulusMm3,Z);
  for(const [key,value] of [['youngsModulusNmm2',0],['steelDensityGcm3',-1],['allowableStressNmm2',''],['waterDensityKgM3',0]])assert.equal(calculatePipeSpan({...input,[key]:value}).status,'UNDEFINED');
  const changed=calculatePipeSpan({customRow:custom},{youngsModulusNmm2:123456});
  assert.equal(changed.constants.youngsModulusNmm2,123456);
  const gas=calculatePipeSpan({...input,service:'VAPOUR',vapourDensityKgM3:40});
  near(gas.engineering.totalWeightNPerM,w-9.81*Math.PI/4*180**2*.00096);
});
test('simply supported uniform load: analytical reactions, moment and displacement from unrounded section/load',()=>{
  const r=calculatePipeSpan(input);
  const m=buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0},r);
  const result=solvePhysicalBeam(m.solverInput),L=6000,q=w/1000,EI=210000*I;
  assert.equal(result.status,'CALCULATED');
  near(result.reactionsBySiteId['S1 (Anchor)'],q*L/2,1e-6);
  near(result.reactionsBySiteId.S2,q*L/2,1e-6);
  near(Math.abs(result.maxMoment.momentNmm),q*L**2/8,1e-4);
  near(result.maxDisplacement.displacementMm,-5*q*L**4/(384*EI),1e-8);
  near(result.forceResidualN,0,1e-6);near(result.unresolvedMomentNmm,0,1e-4);
});
test('two equal continuous spans: middle reaction and hogging moment use physical beam equilibrium',()=>{
  const r=calculatePipeSpan(input),L=4000,q=w/1000;
  const m=buildContinuousSpanModel({continuousSpansCsv:'4,4',overhangM:0},r);
  const b=solvePhysicalBeam(m.solverInput);assert.equal(b.status,'CALCULATED');
  near(b.reactionsBySiteId['S1 (Anchor)'],3*q*L/8,1e-6);
  near(b.reactionsBySiteId.S2,5*q*L/4,1e-6);
  near(b.reactionsBySiteId.S3,3*q*L/8,1e-6);
  near(Math.abs(b.maxMoment.momentNmm),q*L**2/8,1e-4);
});
test('falsifiers: no silent span removal, point load extension or blank stiffness substitution',()=>{
  const r=calculatePipeSpan(input);
  for(const settings of [{continuousSpansCsv:'6,-2,4'},{continuousSpansCsv:'6,abc,4'},{continuousSpansCsv:'6',overhangM:0,pointLoads:[{chainageM:6.1,forceN:100}]},{continuousSpansCsv:'6',overhangM:null},{continuousSpansCsv:'6',spanEIOverrides:{0:null}}]){
    const b=buildContinuousSpanModel(settings,r);assert.equal(b.solverInput,null);assert.ok(b.warnings.length);
  }
});
test('section transfer uses selected exact DB geometry, actual insulation, and never invents gravity bays',()=>{
  const line={id:'L1',sizeNps:12,schedule:'40',material:'Carbon Steel',service:'Process-Liquid',insulationThk:57};
  const patch=mapSectionLineToSpanPatch(line,{bays:[{spanFt:100}]},{pipeRows:[{id:'PIPE|12|40',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31}]});
  assert.equal(patch.customRow.thicknessMm,10.31);assert.equal(patch.insulationThicknessMm,57);
  assert.equal(Object.hasOwn(patch,'continuousSpansCsv'),false);
  assert.equal(patch.service,'CUSTOM');assert.equal(patch.fluidName,'Process-Liquid');assert.equal(patch.customFluidDensityKgM3,null);assert.equal(calculatePipeSpan(patch).status,'UNDEFINED');
  const result=calculatePipeSpan({...patch,customFluidDensityKgM3:850});assert.equal(result.status,'CALCULATED');assert.equal(result.row.thicknessMm,10.31);
  const miss=mapSectionLineToSpanPatch(line,{}, {pipeRows:[]});assert.equal(calculatePipeSpan(miss).status,'UNDEFINED');
});

import {samplePhysicalBeam,buildPhysicalPlot,renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
test('engineering SVG recovers exact signed shear moment and displacement from the physical solver',()=>{
  const r=calculatePipeSpan(input),m=buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0},r),b=solvePhysicalBeam(m.solverInput);
  const plot=buildPhysicalPlot(m,b),q=w/1000,L=6000,EI=210000*I;
  assert.ok(plot);near(plot.extremes.shearN.max.shearN,q*L/2,1e-6);near(plot.extremes.shearN.min.shearN,-q*L/2,1e-6);
  near(plot.extremes.momentNmm.max.momentNmm,q*L**2/8,1e-4);
  near(plot.extremes.displacementMm.min.displacementMm,-5*q*L**4/(384*EI),1e-8);
  const svg=renderPhysicalBeamSvg(m,b);assert.match(svg,/ACTUAL BEAM RESPONSE/);assert.match(svg,/data-series="shearN"/);assert.match(svg,/data-series="momentNmm"/);assert.match(svg,/data-series="displacementMm"/);
  assert.doesNotMatch(svg,/NaN|Infinity/);
});
test('concentrated force creates correct signed shear discontinuity in plotted beam',()=>{
  const r=calculatePipeSpan(input),m=buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0,pointLoads:[{chainageM:2,forceN:1000}]},r),b=solvePhysicalBeam(m.solverInput);
  const plot=buildPhysicalPlot(m,b);
  near(plot.members[0].at(-1).shearN-plot.members[1][0].shearN,1000,1e-6);
  near(plot.members[0].at(-1).momentNmm,plot.members[1][0].momentNmm,1e-5);
  near(plot.members[0].at(-1).displacementMm,plot.members[1][0].displacementMm);
  assert.match(renderPhysicalBeamSvg(m,b),/data-force-n="1000"/);
});
test('physical diagram must not display stale or fabricated curves for undefined solve',()=>{
  const r=calculatePipeSpan(input),m=buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0},r),b=solvePhysicalBeam(m.solverInput);
  assert.equal(buildPhysicalPlot(m,{...b,status:'UNDEFINED'}),null);
  assert.doesNotMatch(renderPhysicalBeamSvg(m,{...b,status:'UNDEFINED'}),/data-series=/);
});

import {supportBearingStressMPa} from '../pipetools/js/pipeSpan/engineeringBasis.js';
test('native DB basis preserves NPS12 exact wall and unavailable schedules without legacy substitution',()=>{
  const assets={pipeRows:[{id:'12-40',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31},{id:'12-STD',nps:'12',schedule:'STD',odMm:323.8,wallMm:9.53}]};
  const a=calculatePipeSpan({nps:12,schedule:'40',geometrySource:'DB'},undefined,assets);
  assert.equal(a.status,'CALCULATED');near(a.row.thicknessMm,10.31);assert.equal(a.row.sourceId,'12-40');
  const b=calculatePipeSpan({nps:12,schedule:'STD',geometrySource:'DB'},undefined,assets);near(b.row.thicknessMm,9.53);
  assert.equal(calculatePipeSpan({nps:12,schedule:'80',geometrySource:'DB'},undefined,assets).status,'UNDEFINED');
  assert.equal(calculatePipeSpan({nps:12,schedule:'40',geometrySource:'DB'},undefined,{pipeRows:[...assets.pipeRows,{nps:'12',schedule:'40',odMm:323.8,wallMm:9.53}]}).status,'UNDEFINED');
});
test('structural allowance reduces EI/Z without changing nominal mass or bore',()=>{
  const r=calculatePipeSpan({...input,corrosionMm:1,millTolerancePct:12.5}),te=7.75,Ie=Math.PI/64*(200**4-(200-2*te)**4);
  assert.equal(r.status,'CALCULATED');near(r.engineering.effectiveWallMm,te);near(r.engineering.totalWeightNPerM,w);
  near(r.engineering.momentOfInertiaMm4,Ie);near(r.engineering.sectionModulusMm3,Ie/100);
  assert.equal(calculatePipeSpan({...input,corrosionMm:10}).status,'UNDEFINED');
});
test('operating, hydrotest, empty and additional distributed loads conserve load basis',()=>{
  const base=calculatePipeSpan({...input,service:'VAPOUR',vapourDensityKgM3:20});
  const empty=calculatePipeSpan({...input,gravityCase:'EMPTY'});
  const testCase=calculatePipeSpan({...input,gravityCase:'HYDROTEST',testFluidDensityKgM3:1000,additionalWeightNPerM:50});
  near(testCase.engineering.totalWeightNPerM,w+50);
  near(empty.engineering.totalWeightNPerM,w-9.81*Math.PI/4*180**2*.001);
  near(base.engineering.totalWeightNPerM-empty.engineering.totalWeightNPerM,9.81*Math.PI/4*180**2*.00002);
});
test('explicit temperature modulus basis uses repository interpolation and refuses extrapolation',()=>{
  const r=calculatePipeSpan({...input,material:'CS',modulusBasis:'MATERIAL_TABLE',temperatureC:(250-32)/1.8});
  assert.equal(r.status,'CALCULATED');near(r.engineering.E,28.55e6*.006894757293168,0.1);
  assert.equal(calculatePipeSpan({...input,modulusBasis:'MATERIAL_TABLE',temperatureC:1000}).status,'UNDEFINED');
});
test('actual bearing estimate uses signed support compression, not average span reaction',()=>{
  const r=calculatePipeSpan({...input,corrosionMm:1}),R=5000,te=9,b=16.5*200/1067;
  near(supportBearingStressMPa(R,r.row,r),.644*R*Math.sqrt(100*te)/((100+b)*te**2));
  assert.equal(supportBearingStressMPa(-R,r.row,r),0);
  assert.equal(supportBearingStressMPa(undefined,r.row,r),null);
});

test('overhang reactions and signed hogging diagram satisfy independent global statics',()=>{
  const r=calculatePipeSpan(input),m=buildContinuousSpanModel({continuousSpansCsv:'4',overhangM:2},r),b=solvePhysicalBeam(m.solverInput),q=w/1000;
  assert.equal(b.status,'CALCULATED');near(b.reactionsBySiteId['S1 (Anchor)'],1500*q,1e-6);near(b.reactionsBySiteId.S2,4500*q,1e-6);
  const p=buildPhysicalPlot(m,b);near(p.extremes.momentNmm.min.momentNmm,-q*2000**2/2,1e-4);near(p.extremes.momentNmm.max.momentNmm,q*1500**2/2,1e-4);
  near(b.forceResidualN,0,1e-6);near(b.unresolvedMomentNmm,0,1e-4);
});
test('released intermediate bearing has zero reaction and no fabricated support force in SVG',()=>{
  const r=calculatePipeSpan(input),m=buildContinuousSpanModel({continuousSpansCsv:'4,4',overhangM:0,supportOverrides:{S2:{gapMm:100}}},r),b=solvePhysicalBeam(m.solverInput);
  assert.equal(b.status,'CALCULATED');assert.ok(b.releasedSiteIds.includes('S2'));near(b.reactionsBySiteId.S2,0);
  const drawing=renderPhysicalBeamSvg(m,b);assert.match(drawing,/data-support-id="S2" data-reaction-n="0" data-released="true"/);
});
test('DB detailed comparison uses exact DB geometry and actual insulation override',()=>{
  const assets={pipeRows:[{id:'a',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31},{id:'b',nps:'8',schedule:'40',odMm:219.1,wallMm:8.18}]};
  const rows=calculatePipeSpanDetailRows({nps:12,schedule:'40',geometrySource:'DB',insulationThicknessMm:55,insulation:'INSULATED'},assets);
  assert.equal(rows.length,2);near(rows.find(r=>r.pipeSize===12).thicknessMm,10.31);near(rows.find(r=>r.pipeSize===12).insulationMm,55);
});
