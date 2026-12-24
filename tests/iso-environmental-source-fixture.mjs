import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { editIsoCaseInputs } from '../src/iso3d/isoCaseInputs.js';
import { toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { buildIsoResultJson } from '../pipetools/js/iso3d/isoResultReceipt.js';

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

import {ISO_ENVIRONMENTAL_SCHEMA} from '../src/iso3d/isoEnvironmentalCases.js';
const profile=(hazard,direction,physical_input,id)=>({id,hazard,base_case:'OPE1',load_level:'CHARACTERISTIC',source_ref:'Synthetic approved physical input',operating_state_ref:'Synthetic OPE1 unchanged',direction,review_note:'Synthetic test only; not design',confirmed:true,physical_input});
const env={schema:ISO_ENVIRONMENTAL_SCHEMA,cases:[
 profile('WIND','+Y',{pressure:1.25,unit:'kPa',drag_coefficient:1.2},'ENV_W_PY'),
 profile('WIND','-Y',{pressure:1250,unit:'Pa',drag_coefficient:1.2},'ENV_W_NY'),
 profile('SEISMIC','+Y',{acceleration:2,unit:'m/s²'},'ENV_Q_PY'),
 profile('SEISMIC','-Y',{acceleration:2,unit:'m/s²'},'ENV_Q_NY'),
 profile('SEISMIC','+Z',{acceleration:.2,unit:'g'},'ENV_Q_PZ')]};

import { createHash } from 'node:crypto';
import { mkdirSync,writeFileSync } from 'node:fs';
import path from 'node:path';
export function writeIsoEnvironmentalFixture(out){
 mkdirSync(out,{recursive:true});
 const doc=pipe();
 const baseline=toIsoUxmlXml(doc);writeFileSync(path.join(out,'synthetic-ope1-input.uxml'),baseline);
 const model=editIsoCaseInputs(doc,'environmental',env).doc,outcome=runIsoSolver(model,'ISO_CASES'),cases=projectIsoCaseResults(outcome);
 if(!env.cases.every(c=>cases[c.id]?.environmentalTransfer?.status==='CALCULATED'))throw Error('Actual native synthetic environmental source case did not qualify.');
 const receipt=buildIsoResultJson({status:'DONE',identity:{kind:'solve',mode:'ISO_CASES',profileVersion:'iso-existing-solver/v1',inputFingerprint:createHash('sha256').update(JSON.stringify(model)).digest('hex').slice(0,8)},raw:outcome,result:cases.OPE1,cases});
 writeFileSync(path.join(out,'synthetic-native-environmental-source.json'),receipt);
 writeFileSync(path.join(out,'synthetic-env-profiles.json'),JSON.stringify(env,null,2));
 return {source_sha256:createHash('sha256').update(receipt).digest('hex'),synthetic_fixture:true,source_cases:Object.fromEntries(env.cases.map(c=>[c.id,cases[c.id].environmentalTransfer.status]))};
}
if(process.argv[1]?.endsWith('iso-environmental-source-fixture.mjs'))console.log(JSON.stringify(writeIsoEnvironmentalFixture(process.argv[2]??'evidence/iso-environmental-fixtures'),null,2));
