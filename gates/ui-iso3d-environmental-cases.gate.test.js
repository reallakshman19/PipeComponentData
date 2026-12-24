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
import { buildIsoResultJson, buildIsoResultCsv } from '../pipetools/js/iso3d/isoResultReceipt.js';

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
    tOperate:70,tInstall:70,internalMPa:0,axialBasis:'MEMBRANE_ONLY',densityKgM3:7850,fluidDensityKgM3:800,insulationMm:0,insulationDensityKgM3:0,
    scMaterialId:'FIXTURE-A',scMaterialBasis:'Carbon Steel',hotAllowableMPa:80,caseAllowableSource:'Fixture hot basis',
  }}));
  return {...doc,caseInputs};
}

import {ISO_ENVIRONMENTAL_SCHEMA,readIsoEnvironmentalProfiles} from '../src/iso3d/isoEnvironmentalCases.js';
const profile=(hazard,direction,physical_input,id)=>({id,hazard,base_case:'OPE1',load_level:'CHARACTERISTIC',source_ref:'Synthetic approved physical input',operating_state_ref:'Synthetic OPE1 unchanged',direction,review_note:'Synthetic test only; not design',confirmed:true,physical_input});
const env={schema:ISO_ENVIRONMENTAL_SCHEMA,cases:[
 profile('WIND','+Y',{pressure:1.25,unit:'kPa',drag_coefficient:1.2},'ENV_W_PY'),
 profile('WIND','-Y',{pressure:1250,unit:'Pa',drag_coefficient:1.2},'ENV_W_NY'),
 profile('SEISMIC','+Y',{acceleration:2,unit:'m/s²'},'ENV_Q_PY'),
 profile('SEISMIC','-Y',{acceleration:2,unit:'m/s²'},'ENV_Q_NY'),
 profile('SEISMIC','+Z',{acceleration:.2,unit:'g'},'ENV_Q_PZ')]};
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol, a+' != '+b);
test('actual named concurrent wind and static inertia, exact signed support reactions',()=>{
 const original=pipe(),old=projectIsoCaseResults(runIsoSolver(original,'ISO_CASES'));
 const edit=editIsoCaseInputs(original,'environmental',env);assert.equal(edit.ok,true);
 const raw=runIsoSolver(edit.doc,'ISO_CASES'),cases=projectIsoCaseResults(raw);
 for(const id of Object.keys(old))assert.deepEqual(cases[id],old[id]);
 const L=2000,od=120,p=1250,cd=1.2,F=p*1e-6*cd*od*L, mass=(Math.PI*(120**2-104**2)/4*7850+Math.PI*104**2/4*800)*L*1e-9;
 const q=mass*2,base=cases.OPE1.nodeReactions.N1;
 for(const [id,force] of [['ENV_W_PY',F],['ENV_W_NY',-F],['ENV_Q_PY',q],['ENV_Q_NY',-q]]){
  const c=cases[id],r=c.nodeReactions.N1;near(r[1]-base[1],-force);near(r[5]-base[5],-force*L/2);near(r[2],base[2]);near(r[4],base[4]);
  assert.equal(c.environmentalTransfer.status,'CALCULATED',JSON.stringify(c.environmentalTransfer));
  assert.equal(c.environmentalTransfer.semantics,'ABSOLUTE_CONCURRENT_OPE1_PLUS_ENVIRONMENTAL');
  assert.equal(c.environmentalTransfer.qualification,'PROJECT_INPUT_STATIC_ACTION_ONLY_NOT_CODE_QUALIFIED');
  assert.equal(c.maxRatio,null);assert.equal(c.environmentalStressAssessment,'NOT_EVALUATED');
  assert.deepEqual(c.environmentalTransfer.support_nodes,['N1']);
 }
 const vert=cases.ENV_Q_PZ;near(vert.nodeReactions.N1[2]-base[2],-mass*.2*9.80665);near(vert.nodeReactions.N1[4]-base[4],mass*.2*9.80665*L/2);
 assert.equal(vert.environmentalTransfer.status,'CALCULATED',JSON.stringify(vert.environmentalTransfer));
 near(vert.environmentalTransfer.mass_properties.knownMassKg,mass);
 const receipt=JSON.parse(buildIsoResultJson({status:'DONE',identity:{kind:'solve',mode:'ISO_CASES',profileVersion:'iso-existing-solver/v1',inputFingerprint:'12345678'},raw,result:cases.OPE1,cases}));
 assert.equal(receipt.cases.ENV_W_PY.environmentalTransfer.case_id,'ENV_W_PY');
 assert.deepEqual(receipt.cases.ENV_W_PY.nodeReactions.N1,cases.ENV_W_PY.nodeReactions.N1);
 assert.ok(buildIsoResultCsv({cases,result:cases.OPE1,status:'DONE',raw}).includes('ENV_W_PY'));
});
test('environmental input strict refusal and unchanged baseline, incomplete mass or existing wind held',()=>{
 for(const mutate of [m=>m.cases[0].id='OPE1',m=>m.cases[0].confirmed=false,m=>m.cases[0].physical_input.pressure='1.25',m=>m.cases[0].direction='+Z',m=>m.cases[2].source_ref='',m=>m.cases.push(structuredClone(m.cases[0]))]){
  const m=structuredClone(env);mutate(m);assert.throws(()=>readIsoEnvironmentalProfiles(m));
 }
 const doc=editIsoCaseInputs(pipe(),'environmental',env).doc;
 const bad=structuredClone(doc);delete bad.segments[0].meta.insulationMm;
 const b=projectIsoCaseResults(runIsoSolver(bad,'ISO_CASES'));
 assert.equal(b.ENV_Q_PY.environmentalTransfer.status,'HOLD');assert.equal(b.ENV_W_PY.environmentalTransfer.status,'HOLD');
 const pre=structuredClone(doc);pre.segments[0].meta.wind={enabled:true,pressurePa:100,dragCoefficient:1,direction:[0,1,0],source:'Existing wind'};const p=projectIsoCaseResults(runIsoSolver(pre,'ISO_CASES'));assert.equal(p.ENV_W_PY.environmentalTransfer.status,'HOLD');
 const strength=structuredClone(doc);strength.caseInputs.environmental.cases[0].load_level='STRENGTH';const sr=projectIsoCaseResults(runIsoSolver(strength,'ISO_CASES'));assert.equal(sr.ENV_W_PY.environmentalTransfer.status,'HOLD');assert.ok(sr.ENV_W_PY.environmentalTransfer.reasons.some(s=>s.includes('unfactored OPE1')));
 const invalid=structuredClone(doc);invalid.caseInputs.environmental.cases[0].confirmed=false;const iv=projectIsoCaseResults(runIsoSolver(invalid,'ISO_CASES'));assert.equal(iv.ENV_INPUT_HOLD.status,'UNAVAILABLE');assert.ok(iv.OPE1.ok);
});
test('environmental profiles round-trip UXML and undo without affecting legacy inputs',()=>{
 const doc=pipe(),r=editIsoCaseInputs(doc,'environmental',env);assert.ok(r.ok);
 const round=fromIsoUxmlXml(toIsoUxmlXml(r.doc));assert.deepEqual(round.caseInputs.environmental,env);
 assert.deepEqual(undoIsoDoc(r.doc).caseInputs,doc.caseInputs);
});
