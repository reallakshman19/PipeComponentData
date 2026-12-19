import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {reviewEngineeringData} from '../pipetools/js/db/engineeringDataReview.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';
import {summarizeDbIndex} from '../pipetools/js/db/dbCoverage.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const index=json('pipetools/data/db-index.json'),manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const families=index.families.map(f=>({family:f.family,rows:canonicalCatalogRows(f.repositoryPaths.flatMap(p=>json(p).rows)),expected:f.rowCount}));
const rows=families.flatMap(f=>f.rows),byId=new Map(rows.map(r=>[r.id,r]));
const expectedRows=index.families.reduce((n,f)=>n+f.rowCount,0);
const status=r=>r.dataStatus??r.status??r.provenance?.dataStatus??'UNSPECIFIED';
const rawFields=r=>Object.values({...r.dimensions,...r.weights,...r.dimensionValues,...r.bolting});
const count=(o,k)=>o[k]=(o[k]??0)+1;
test('CF1: audit every canonical catalog record; review never mutates imported values or identity',()=>{
 let reports=[];
 for(const f of families){
  assert.equal(f.rows.length,f.expected);
  const report={family:f.family,rows:f.rows.length,sourceStatuses:{},runtimeStatuses:{},storedUnavailable:0,rawSourceIssues:0,reviewGroups:{},findingCounts:{},readyWithFindings:0,details:[]};
  for(const r of f.rows){
   const before=JSON.stringify(r),normalized=normalizePipeSpecRow(r),review=reviewEngineeringData(normalized);
   assert.equal(JSON.stringify(r),before);assert.equal(normalized.id,r.id);
   count(report.sourceStatuses,status(r));count(report.runtimeStatuses,status(normalized));
   const leaves=rawFields(r);
   report.storedUnavailable+=leaves.filter(v=>v&&typeof v==='object'&&Object.hasOwn(v,'value')&&v.value==null).length;
   report.rawSourceIssues+=leaves.filter(v=>v?.sourceIssue).length;
   for(const [k,v] of Object.entries(review.groups))report.reviewGroups[k]=(report.reviewGroups[k]??0)+v;
   for(const finding of review.findings)count(report.findingCounts,finding.code);
   if(review.readyWithFindings)report.readyWithFindings++;
   if(review.findings.length||review.groups.unavailable)report.details.push({id:r.id,source:r.source??r.provenance?.source,sourceRow:r.sourceRowNumber??r.provenance?.sourceRowNumber,review});
  }
  reports.push(report);
 }
 assert.equal(rows.length,expectedRows);assert.equal(byId.size,expectedRows);assert.ok(expectedRows>=13022);
 const totals={rows:rows.length,storedUnavailable:reports.reduce((a,r)=>a+r.storedUnavailable,0),rawSourceIssues:reports.reduce((a,r)=>a+r.rawSourceIssues,0)};
 const raw=rows.flatMap(rawFields);
 assert.deepEqual(totals,{rows:expectedRows,storedUnavailable:raw.filter(v=>v&&typeof v==='object'&&Object.hasOwn(v,'value')&&v.value==null).length,rawSourceIssues:raw.filter(v=>v?.sourceIssue).length});
 console.log('R05E_CATALOG_AUDIT',JSON.stringify({totals,families:reports.map(({details,...r})=>r)}));
 if(process.env.PIPESPEC_TEST_DIR){mkdirSync(process.env.PIPESPEC_TEST_DIR,{recursive:true});writeFileSync(process.env.PIPESPEC_TEST_DIR+'/engineering-completeness-audit.json',JSON.stringify({totals,families:reports},null,2));}
});
test('CF2: actual missing BW length does not borrow RF length; recovered swing mass remains traceable',()=>{
 const r=byId.get('VALVE|BALL|BUTTWELD|NPS0+1/2|CL150|NA');
 const review=reviewEngineeringData(normalizePipeSpecRow(r));
 assert.ok(review.findings.some(f=>f.code==='PATTERN_UNSELECTED'&&f.detail.includes('long source value unavailable')));
 assert.ok(!review.findings.some(f=>f.code==='ACTIVE_LENGTH_UNAVAILABLE'));
 const recovered=byId.get('VALVE|SWING_CHECK|FLANGED|NPS5|CL1500|RF');
 assert.equal(recovered.weights.rfRtjKg.value,320);
 assert.ok(!reviewEngineeringData(normalizePipeSpecRow(recovered)).findings.some(f=>f.code==='ACTIVE_MASS_UNAVAILABLE'));
});
test('CF3: original geometry audit retains PSV/support omissions without unrelated drawing substitution',()=>{
 const sourceIndex=read('docs/Pipedata/Database/Gensets/SearchFile.csv');
 assert.ok(!sourceIndex.split(/\r?\n/).some(l=>/pressure safety|pressure relief|pipe support|shoe support|guide support/i.test(l)));
 const unmapped=rows.filter(r=>!selectDxfSymbol(manifest,r));
 assert.equal(unmapped.length,334);
 assert.equal(unmapped.filter(r=>['ESDV','XCV','BUTTERFLY_TRIPLE_OFFSET'].includes(r.valveType)).length,294);
 assert.equal(unmapped.filter(r=>r.valveType==='PRESSURE_SAFETY').length,38);
 assert.equal(unmapped.filter(r=>r.componentFamily==='SUPPORT').length,2);
 const walk=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(new URL(e.name+'/',dir)): [new URL(e.name,dir).pathname]);
 const paths=walk(new URL('../docs/Pipedata/Database/',import.meta.url)).filter(p=>/\.dxf$/i.test(p));
 const candidates=paths.filter(p=>/psv|relief|safety|support|shoe|guide/i.test(p));
 const auxiliary=paths.filter(p=>/\/(Span|Gpas)\//i.test(p));
 console.log('R05E_DRAWING_INVENTORY',JSON.stringify({dxfFiles:paths.length,candidates,auxiliary,unmapped:unmapped.length}));
 if(process.env.PIPESPEC_TEST_DIR)writeFileSync(process.env.PIPESPEC_TEST_DIR+'/remaining-drawing-inventory.json',JSON.stringify({paths,candidates,auxiliary,unmapped:unmapped.map(r=>r.id)},null,2));
});
test('GF1: selected real support and PSV inspectors disclose source limitations without modifying records',()=>{
 for(const r of rows.filter(r=>r.valveType==='PRESSURE_SAFETY'||r.componentFamily==='SUPPORT')){
  const normalized=normalizePipeSpecRow(r),review=reviewEngineeringData(normalized);
  assert.ok(review.findings.some(f=>['PROJECT_SUPPORT_DATA','UNRESOLVED_CONNECTION'].includes(f.code)));
  const hidden=renderPipeSpecInspector(normalized);assert.ok(!hidden.includes('Source and engineering status'));
  const html=renderPipeSpecInspector(normalized,{showSourceEngineeringStatus:true});
  assert.ok(html.includes('Engineering review (advisory)')&&html.includes('Source / runtime status'));
 }
 const s=summarizeDbIndex(index);assert.equal(s.indexedRows,expectedRows);assert.equal(s.nativeRows-s.referenceRows,rows.filter(r=>{const symbol=selectDxfSymbol(manifest,r);return symbol&&!symbol.referenceOnly;}).length);
});
