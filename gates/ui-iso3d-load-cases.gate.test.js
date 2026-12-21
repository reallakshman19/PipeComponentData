import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { isoRangeNodeResults, projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { resolveIsoSc } from '../src/iso3d/isoCaseAllowables.js';
import { editIsoCaseInputs } from '../src/iso3d/isoCaseInputs.js';
import { fromIsoUxmlXml, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { buildIsoExchange } from '../pipetools/js/iso3d/isoExchangeDownload.js';
import { buildIsoResultCsv } from '../pipetools/js/iso3d/isoResultReceipt.js';

// Synthetic source data verifies mapping and provenance. It contains no published stress values.
const registry={schema:'engineering-material-data/v1',revision:'test-1',
  sources:[{id:'T',title:'Fixture source',edition:'test',reference:'fixture',accessBasis:'USER_AUTHORIZED'}],
  materials:[{id:'FIXTURE-A',specification:'Fixture',specificationEdition:'test',grade:'A',productForm:'Pipe',
    condition:'Fixture exact condition',applicability:{memberTypes:['PIPE'],wallRangeMm:[7,9]},
    properties:{basicAllowable:{unit:'MPa',codeEdition:'test',sourceId:'T',locator:'fixture points',points:[[60,110],[80,90],[120,null]]}}}],
};
const profiles={
  registry,
  OPE2:{enabled:true,tOperate:180,internalMPa:1.1,fluidDensityKgM3:910,memberOverrides:{S1:{internalMPa:0,fluidDensityKgM3:700}}},
  HYD:{enabled:true,tOperate:70,internalMPa:2,fluidDensityKgM3:1000,allowableMPa:150,allowableSource:'Fixture test basis'},
  operatingRange:true,
};
function pipe(caseInputs=profiles) {
  const drawn=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:2000});
  const doc=applyNodeSupport(drawn,'N1',{preset:'ANCHOR'}).doc;
  doc.segments=doc.segments.map(seg=>({...seg,diameter:120,thickness:8,material:'Carbon Steel',meta:{
    tOperate:70,tInstall:70,internalMPa:0,axialBasis:'MEMBRANE_ONLY',densityKgM3:7850,fluidDensityKgM3:800,
    scMaterialId:'FIXTURE-A',scMaterialBasis:'Carbon Steel',hotAllowableMPa:80,caseAllowableSource:'Fixture hot basis',
  }}));
  return {...doc,caseInputs};
}
function near(got,want,tolerance=1e-7) {
  assert.ok(Math.abs(got-want)<=tolerance,`Expected ${got} within ${tolerance} of ${want}`);
}
const force = density=>{
  const metalArea=Math.PI*(120**2-104**2)/4, fluidArea=Math.PI*104**2/4;
  return (metalArea*7850+fluidArea*density)*2000e-9*9.80665;
};

test('isolated cases use separate loads, signed reactions and case allowables',()=>{
  const doc=pipe(),before=structuredClone(doc);
  const out=runIsoSolver(doc,'ISO_CASES'), views=projectIsoCaseResults(out);
  assert.equal(out.ok,true);
  assert.deepEqual(doc,before);
  assert.deepEqual(Object.keys(views),['SUS','OPE1','OPE2','SUS2','EXP','EXP2','EXP12','HYD']);
  for (const [id,density] of [['SUS',800],['OPE1',800],['OPE2',700],['SUS2',700],['HYD',1000]]) {
    assert.equal(views[id].ok,true,`${id} has a frame`);
    assert.ok(views[id].nodeDisplacements.N2[2]<0,`${id} free end sags`);
    near(views[id].nodeReactions.N1[2],force(density),1e-4);
  }
  const {cases}=out.raw.results;
  assert.equal(cases.OPE2.frame.results.elementResults.S1.pressure.internalMPa,0);
  assert.equal(cases.HYD.frame.results.elementResults.S1.pressure.internalMPa,cases.SUS.frame.results.elementResults.S1.pressure.internalMPa);
  assert.equal(views.EXP.from,'SUS');
  assert.equal(views.EXP2.from,'SUS2');
  near(views.EXP.maxDispMm,0);
  near(views.EXP.maxStressMPa,0);
  near(views.EXP.nodeReactions.N1[2],0);
  near(views.EXP2.nodeDisplacements.N2[0],views.OPE2.nodeDisplacements.N2[0]-views.SUS2.nodeDisplacements.N2[0]);
  near(views.EXP12.nodeReactions.N1[2],force(700)-force(800),1e-4);
  assert.equal(views.EXP.elementStresses.S1.caseStress.allowableMPa,225);
  assert.equal(views.EXP.elementStresses.S1.caseStress.basis.sc.source.locator,'fixture points');
  assert.equal(views.EXP2.elementStresses.S1.caseStress.allowableMPa,250);
  assert.ok(views.EXP2.warnings.some(w=>w.includes('Sh assumed equal to Sc')));
  assert.equal(views.HYD.elementStresses.S1.caseStress.allowableMPa,views.SUS.elementStresses.S1.caseStress.allowableMPa);
  assert.ok(!views.HYD.warnings.some(w=>w.includes('Sh assumed')));
  const csv=buildIsoResultCsv({cases:views,result:views.OPE1,status:'DONE',raw:out});
  for (const text of ['"225","100"','"1.25 × (Sc + Sh)"','"EXP2"','"HYD"']) assert.ok(csv.includes(text));
});

test('legacy HYD inputs, provisional project screening Sc and unmatched range DOFs',()=>{
  const doc=pipe({...profiles,registry:null,HYD:{...profiles.HYD,fluidDensityKgM3:null}});
  const out=projectIsoCaseResults(runIsoSolver(doc,'ISO_CASES'));
  assert.equal(out.HYD.ok,true);
  near(out.HYD.nodeReactions.N1[2],force(1000),1e-4);
  assert.equal(out.EXP.elementStresses.S1.caseStress.allowableMPa,1.25*(137+80));
  assert.equal(out.EXP.allowables.S1.sc.basis,'PROJECT_DEFAULT');
  assert.equal(out.EXP.allowables.S1.provisional,true);
  assert.equal(out.EXP2.allowables.S1.sh.value,137);
  const seg=pipe().segments[0];
  assert.equal(resolveIsoSc({...seg,type:'VALVE'},registry).value,null);
  assert.equal(resolveIsoSc({...seg,thickness:11},registry).value,null);
  assert.equal(resolveIsoSc({...seg,meta:{...seg.meta,tInstall:90}},registry).value,null);
  assert.equal(resolveIsoSc({...seg,material:'Stainless'},registry).value,null);
  assert.equal(isoRangeNodeResults({nodeResults:{N1:{}}},{nodeResults:{N2:{}}}),null);

});

test('case edits validate IDs and Undo, and ISO project UXML round-trips authored inputs',()=>{
  const doc=pipe(),res=editIsoCaseInputs(doc,'OPE2',{enabled:true,tOperate:200,fluidDensityKgM3:0});
  assert.equal(res.ok,true);
  assert.equal(res.doc.caseInputs.OPE2.fluidDensityKgM3,0);
  assert.deepEqual(undoIsoDoc(res.doc).caseInputs,doc.caseInputs);
  assert.equal(editIsoCaseInputs(doc,'OPE2',{memberOverrides:{MISSING:{tOperate:100}}}).ok,false);
  assert.equal(editIsoCaseInputs(doc,'HYD',{nodeOverrides:{N2:{springs:{z:-2}}}}).ok,false);
  const reopened=fromIsoUxmlXml(toIsoUxmlXml(doc));
  assert.deepEqual(reopened.caseInputs,doc.caseInputs);
  assert.deepEqual(reopened.segments[0].meta,doc.segments[0].meta);
  assert.match(buildIsoExchange(doc).warning,/ISO project UXML/);
});

test('changing OPE2 and a legacy test restraint leaves base cases isolated, and reversing endpoints reverses signed DOFs',()=>{
  const original=projectIsoCaseResults(runIsoSolver(pipe(),'ISO_CASES'));
  const altered=projectIsoCaseResults(runIsoSolver(pipe({...profiles,
    OPE2:{...profiles.OPE2,tOperate:250},HYD:{...profiles.HYD,nodeOverrides:{N2:{restraint:{z:true}}}},
  }),'ISO_CASES'));
  for (const id of ['SUS','OPE1','HYD']) {
    assert.deepEqual(altered[id].nodeDisplacements,original[id].nodeDisplacements);
    assert.deepEqual(altered[id].nodeReactions,original[id].nodeReactions);
    assert.deepEqual(altered[id].elementStresses,original[id].elementStresses);
  }
  assert.notDeepEqual(altered.OPE2.nodeDisplacements,original.OPE2.nodeDisplacements);
  const a={nodeResults:{N1:{displacement:[0,1,0,0,0,0],reaction:[1,0,0,0,0,0]}}};
  const b={nodeResults:{N1:{displacement:[0,3,0,0,0,0],reaction:[4,0,0,0,0,0]}}};
  assert.equal(isoRangeNodeResults(a,b).N1.displacement[1],2);
  assert.equal(isoRangeNodeResults(b,a).N1.displacement[1],-2);
  assert.equal(isoRangeNodeResults(b,a).N1.reaction[0],-3);
});

test('HYD is available with no profile and equals a separate SUS solve with water-filled pipe',()=>{
  const source=pipe(undefined);
  delete source.caseInputs;
  const water={...source,segments:source.segments.map(seg=>({...seg,meta:{...seg.meta,fluidDensityKgM3:1000}}))};
  const result=projectIsoCaseResults(runIsoSolver(source,'ISO_CASES'));
  const comparison=projectIsoCaseResults(runIsoSolver(water,'ISO_CASES'));
  assert.equal(result.HYD.ok,true);
  assert.equal(result.HYD.category,'SUSTAINED');
  assert.deepEqual(result.HYD.nodeReactions,comparison.SUS.nodeReactions);
  assert.deepEqual(result.HYD.nodeDisplacements,comparison.SUS.nodeDisplacements);
  assert.deepEqual(result.HYD.elementStresses,comparison.SUS.elementStresses);
  assert.notDeepEqual(result.HYD.nodeReactions,result.SUS.nodeReactions);
});
