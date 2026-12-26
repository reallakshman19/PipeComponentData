// Reproducible engineering review copies for the three audit fixtures only.
// Keep the source graph intact. Reject unexpected input revisions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {componentSuggestions,applyComponentSuggestions} from '../src/iso3d/isoComponentSuggestions.js';
export function reviewModel(input,i){
 const project=structuredClone(input.doc?input:{schema:'pipetools-iso3d-project/v1',doc:input,solverMode:'AUTO'});
 const d=project.doc;
 assert.equal(d.segments.length,[39,95,335][i]);
 const rows=JSON.parse(fs.readFileSync(new URL('../data/normalized/fittings.json',import.meta.url))).rows;
 const groups=Object.groupBy(d.segments.filter(s=>s.type==='TEE'),s=>s.meta.massOwnerId);
 for(const group of Object.values(groups)){
  assert.equal(group.length,3);
  const run=group.find(s=>s.meta.teeRole==='run'),branch=group.find(s=>s.meta.teeRole!=='run');
  const nps=od=>({323.8:12,273:10,168.3:6})[od];
  const a=nps(run.diameter),b=nps(branch.diameter);
  const key='FITTING|TEE_'+(a===b?'STRAIGHT':'REDUCING')+'|NPS'+(a===b?a:a+'x'+b)+'|SCH'+run.meta.schedule+'|METRIC';
  const matches=rows.filter(r=>r.id===key);
  assert.equal(matches.length,1,key);
  const row=matches[0],mass=row.weights.weightKg;
  assert.equal(mass.basis,'SOURCE_VALUE');
  for(const s of group){
   const dim=s===branch?row.dimensions.branchCenterToEndMm??row.dimensions.centerToEndMm:row.dimensions.centerToEndMm;
   assert.equal(s.meta.c2eMm,dim.value);
   assert.equal(s.meta.massKg,undefined);
   s.meta.massOwnerSpec={catalogRowId:key,massKg:mass.value,massBasis:'SOURCE_VALUE',
    massSource:row.source,massSourceRow:row.sourceRowNumber,massWeightKey:'weightKg'};
  }
 }
 for(const {meta:m} of d.segments){
  if(m.massKg==null&&m.massKgPerM==null&&m.weightKg>0&&!m.massOwnerId)
   Object.assign(m,{massKg:m.weightKg,massBasis:'IMPORTED_UNVERIFIED',massSource:'Imported weightKg'});
  if(m.catalogRowId&&m.massKg==null&&m.massKgPerM==null&&!m.massOwnerId){
   const row=rows.find(r=>r.id===m.catalogRowId);
   if(row?.weights?.weightKg?.basis==='SOURCE_VALUE'){
    Object.assign(m,{massKg:row.weights.weightKg.value,massBasis:'SOURCE_VALUE',massSource:row.source,
     massSourceRow:row.sourceRowNumber,massWeightKey:'weightKg'});
   }else if(m.catalogRowId.startsWith('PIPE|')){
    const rates=new Set(d.segments.filter(s=>s.meta.catalogRowId===m.catalogRowId&&s.meta.massKgPerM>0).map(s=>s.meta.massKgPerM));
    assert.equal(rates.size,1);
    m.massKgPerM=[...rates][0];m.massSource='Matching project pipe row '+m.catalogRowId;
   }
  }
 }
 project.solverConfig={...project.solverConfig,pressureAxialBasis:'CLOSED_END_EXTENSION',
  ...(i!==1?{taperPressureModel:'LOCAL_CYLINDER_SCREEN'}:{})};
 project.doc=applyComponentSuggestions(d,componentSuggestions(d,project.solverConfig));
 return project;
}
