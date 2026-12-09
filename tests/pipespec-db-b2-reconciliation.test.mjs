import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcileBwReferences,referencePaths} from '../src/db/bwReferenceReconciliation.js';
import {buildNamedForgedPack} from '../src/db/sourceExpansionNamedForged.js';
import {buildBallPack,legacyBallSource} from '../src/db/sourceExpansionBallValve.js';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {tablePropertyFact} from '../pipetools/js/pipespecTableView.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const forged=json('data/normalized/fittings-forged-named-expanded.json'),ball=json('data/normalized/valves-ball-expanded.json'),ledger=json('data/audit/legacy-ball-identity-reconciliation.json');
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json'),index=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
function checkFacts(rows){
 let numeric=0,missing=0;
 for(const r of rows){const lines=read(r.source).replace(/^\uFEFF/,'').split(/\r?\n/),h=splitCsvLine(lines[1]).map(s=>s.trim()),c=splitCsvLine(lines[r.sourceRowNumber-1]).map(s=>s.trim());
  assert.equal(r.nps,c[0]);assert.equal(r.dn,Number(c[1]));
  for(const f of [...Object.values(r.dimensions),...Object.values(r.weights)]){const i=f.sourceColumnNumber-1;assert.equal(f.sourceColumn,h[i]);assert.equal(f.sourceCell,c[i]);if(f.value==null){assert.ok(!/^\d+(?:\.\d+)?$/.test(c[i])||Number(c[i])<=0);missing++;}else {assert.equal(f.value,Number(c[i]));numeric++;}}
 }
 return [numeric,missing];
}
test('CF01 reference reconciliation reproduces ten tables without overwriting runtime values',()=>{
 const result=reconcileBwReferences(read);assert.deepEqual(result,json('data/audit/pipespec-bw-reference-reconciliation.json'));assert.equal(referencePaths().length,10);
 assert.equal(result.entries.reduce((n,e)=>n+e.summary.comparisons,0),17279);
 assert.equal(result.entries.reduce((n,e)=>n+e.summary.different,0),10050);
});
test('CF02 named forged extraction keeps raw ordinals, unavailable cells and no inferred pair',()=>{
 assert.deepEqual(buildNamedForgedPack(read),forged);assert.equal(forged.rows.length,120);assert.deepEqual(checkFacts(forged.rows),[477,3]);
 for(const r of forged.rows){assert.equal(selectDxfSymbol(manifest,r)?.sourceCode,({SQUARE_HEAD_PLUG:'Ftsc9',HEX_HEAD_PLUG:'Ftsc10',ROUND_HEAD_PLUG:'Ftsc11',HEX_HEAD_BUSHING:'Ftsc12',FLUSH_BUSHING:'Ftsc13'})[r.subtype]);assert.equal(r.smallNps,undefined);assert.equal(r.standard,undefined);}
 const s=forged.rows.find(r=>r.subtype==='SQUARE_HEAD_PLUG'&&r.nps==='0+1/8'&&r.schedule==='3000');assert.equal(s.weights.weightKg.value,null);assert.equal(s.weights.weightKg.sourceCell,'0');
 const b=forged.rows.find(r=>r.subtype==='FLUSH_BUSHING');assert.deepEqual(Object.values(b.dimensions).map(f=>f.sourceColumnNumber),[3,4,5]);
});
test('CF03 exact legacy BALL alias lineage and replacement dimensions',()=>{
 assert.deepEqual(buildBallPack(read),ball);assert.equal(ball.rows.length,302);assert.deepEqual(checkFacts(ball.rows),[3813,1019]);
 const legacy=json('data/normalized/valves-expanded.json').rows,globe=json('data/normalized/valves-globe-expanded.json').rows;
 assert.equal(legacy.filter(legacyBallSource).length,0);assert.equal(ledger.entries.length,89);
 for(const e of ledger.entries){assert.ok(legacyBallSource(e.legacy));const g=globe.find(r=>r.id===e.duplicateGlobeId);assert.equal(g.source,e.legacy.source);assert.equal(g.sourceRowNumber,e.legacy.sourceRowNumber);assert.equal(index.some(r=>r.id===e.legacy.id),!!e.replacementBallId);}
 assert.equal(ledger.replacementCount,70);
 const r=ball.rows.find(r=>r.nps==='2'&&r.classRating==='300'&&r.facing==='RF');assert.equal(r.source.endsWith('VLV3300.csv'),true);assert.equal(r.dimensions.faceToFaceRfMm.value,216);assert.equal(r.dimensions.faceToFaceRtjMm.value,232);
});
test('GF01 full and compact source identity query parity, no wrong construction drawing',()=>{
 const rows=[...forged.rows,...ball.rows].map(normalizePipeSpecRow);
 for(const [q,n] of [['SQUARE HEAD PLUG',24],['THREADED PLUG',72],['BUSHING',48],['BALL',302],['BALL 2" FL RF 300#',1],['BALL 2" BW 300#',1]]){
  const a=applySearchToRows(q,rows).rows,b=applySearchToRows(q,index).rows;assert.equal(a.length,n,q);assert.deepEqual(a.map(r=>r.id).sort(),b.map(r=>r.id).sort(),q);
 }
 for(const r of ball.rows){const s=selectDxfSymbol(manifest,r);assert.equal(s?.sourceCode??null,r.endType==='FLANGED'?'Vlfl3':'Vlbw3',r.id);}
});
test('GF02 active construction and short pattern dimensions remain separate',()=>{
 for(const r of ball.rows.map(normalizePipeSpecRow)){
  const [long,short]=r.endType==='BUTTWELD'?['buttWeldLengthMm','shortPatternBwMm']:r.facing==='RF'?['faceToFaceRfMm','shortPatternRfMm']:['faceToFaceRtjMm','shortPatternRtjMm'];
  assert.equal(tablePropertyFact(r,'f2f')?.rawValue??null,r.dimensions[long].value,r.id);
  assert.equal(tablePropertyFact(r,'shortF2f')?.rawValue??null,r.dimensions[short].value,r.id);
 }
});

import {buildPsvPack,PSV_SOURCE} from '../src/db/sourceExpansionPsv.js';
import {auditDbB2Source} from '../src/db/dbB2CandidateAudit.js';
test('CF04 PSV retains inlet and outlet identity, ratings and all 190 source facts',()=>{
 const pack=json('data/normalized/valves-psv-expanded.json');assert.deepEqual(buildPsvPack(read(PSV_SOURCE)),pack);
 assert.equal(pack.rows.length,38);
 const lines=read(PSV_SOURCE).replace(/^\uFEFF/,'').split(/\r?\n/),h=splitCsvLine(lines[1]).map(s=>s.trim());let n=0;
 for(const r of pack.rows){const c=splitCsvLine(lines[r.sourceRowNumber-1]).map(s=>s.trim());
  assert.equal(r.inletNps,c[0]);assert.equal(r.outletNps,c[2]);assert.equal(r.inletClassRating,c[1].replace('#',''));assert.equal(r.outletClassRating,c[3].replace('#',''));
  assert.equal(r.classRating,r.inletClassRating);assert.equal(r.nps,r.inletNps+'x'+r.outletNps);
  assert.equal(r.largeNps,undefined);assert.equal(r.smallNps,undefined);assert.equal(r.endType,undefined);assert.equal(r.facing,undefined);assert.equal(selectDxfSymbol(manifest,r),null);
  for(const f of [...Object.values(r.dimensions),...Object.values(r.weights)]){const i=f.sourceColumnNumber-1;assert.equal(f.sourceColumn,h[i]);assert.equal(f.sourceCell,c[i]);assert.equal(f.value,Number(c[i]));n++;}
 }
 assert.equal(n,190);
 const full=pack.rows.map(normalizePipeSpecRow);
 for(const [q,count] of [['PSV',38],['PSV 1x2 150#',1],['PSV 2x1 150#',0]]){
  const a=applySearchToRows(q,full).rows,b=applySearchToRows(q,index).rows;
  assert.equal(a.length,count,q);assert.deepEqual(a.map(r=>r.id).sort(),b.map(r=>r.id).sort(),q);
 }
});
test('GF03 all 75 DB-B2B candidates have reproducible source audit dispositions',()=>{
 const cfg=json('data/audit/db-b2-candidate-paths.json');
 assert.equal(cfg.paths.length,75);assert.equal(new Set(cfg.paths).size,75);
 const entries=Array.from({length:5},(_,i)=>json('data/audit/db-b2-layout-'+(i+1)+'.json')).flatMap(x=>x.entries??x.rows??x);
 assert.deepEqual(entries.map(e=>e.path),cfg.paths);
 assert.deepEqual(entries,cfg.paths.map(p=>auditDbB2Source(p,read(p))));
 const counts={};for(const e of entries)counts[e.status]=(counts[e.status]??0)+1;
 assert.deepEqual(counts,{AUXILIARY_SIZE_REFERENCE:1,CODED_FORGED_GEOMETRY_REVIEW:28,THREAD_DIMENSION_REFERENCE:2,PROMOTED_RUNTIME:17,SOCKET_DIMENSION_REFERENCE:4,REDUCING_COUPLING_MATRIX_REVIEW:3,EXPLICIT_VARIANT_UNIT_ROLE_REVIEW:1,NO_NUMERIC_COMPONENT_DATA:6,REFERENCE_CLASS_UNSPECIFIED:1,SMALL_BORE_VALVE_IDENTITY_REVIEW:12});
});
