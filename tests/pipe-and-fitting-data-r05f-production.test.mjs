import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSpecialtyFlanges} from '../src/db/sourceExpansionSpecialtyFlanges.js';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {convertSpecialtyProfile} from '../pipetools/symbols/dxf/specialty-profile-converter.mjs';
import {rowMatchesFilters} from '../pipetools/js/pipespecFilters.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {primaryWeightFact} from '../pipetools/js/dimensionDisplay.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const pack=json('data/normalized/flanges-specialty-source-expanded.json'),rows=pack.rows,index=json('pipetools/data/db-index.json'),manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
test('F01 490 distinct normalized source identities reproduce all exact source cells',()=>{
 assert.deepEqual(pack,buildSpecialtyFlanges(read));assert.equal(rows.length,490);assert.equal(new Set(rows.map(r=>r.id)).size,490);
 for(const r of rows){const cells=splitCsvLine(read(r.source).replace(/^\uFEFF/,'').split(/\r?\n/)[r.sourceRowNumber-1]);for(const f of Object.values({...r.dimensions,...r.weights})){assert.equal(f.sourceCell,cells[f.sourceColumnNumber-1]);if(typeof f.value==='number')assert.equal(f.value,Number(f.sourceCell));}}
});
test('F02 API pressure is not ASME class; BS10 table is not a material selection',()=>{
 const api=rows.filter(r=>r.sourceSeries==='API6B');assert.equal(api.length,78);assert.ok(api.every(r=>r.classRating==null&&/psi$/.test(r.pressureRating)));
 const d=rows.filter(r=>r.sourceDesignation==='BS 10 Table D').find(r=>r.sourceRowNumber===3);
 assert.equal(d.weights.sourceWeightColumn12Kg.value,.7);assert.equal(d.weights.sourceWeightColumn20Kg.value,.51600378);assert.equal(primaryWeightFact(d),null);
});
test('F03 both compact index and real catalogue obey exact psi filtering',()=>{
 const q='API 6B 2000 psi',raw=applySearchToRows(q,rows).rows;
 const entries=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
 const indexed=applySearchToRows(q,entries).rows;
 assert.ok(raw.length>0);assert.deepEqual(raw.map(r=>r.id).sort(),indexed.map(r=>r.id).sort());assert.ok(raw.every(r=>rowMatchesFilters(r,{pressureRating:'2000 psi'})&&!rowMatchesFilters(r,{classRating:'2000'})));
});
test('F04 all eight original CAD profile conversions reproduce source geometry',()=>{
 const ledger=json('pipetools/symbols/dxf/specialty-profile-sources.json');assert.equal(ledger.length,8);
 for(const p of ledger){const converted=convertSpecialtyProfile(read(p.source),p.source);assert.deepEqual(converted.count,p.entities);assert.equal(converted.svg,read('pipetools/symbols/dxf/'+p.svg));}
});
test('F05 every new record routes to the correct original family, never a fabricated physical drawing',()=>{
 for(const r of rows){const s=selectDxfSymbol(manifest,r);assert.ok(s?.referenceOnly,r.id);assert.equal(s.dbLookup.sourceSeries,r.sourceSeries);assert.ok(s.sourceAlternatives.length>=2);}
});
test('G01 original 13022 runtime identities remain, no new ID collision',()=>{
 const old=index.families.flatMap(f=>f.repositoryPaths.filter(p=>!p.includes('flanges-specialty-source-expanded')).flatMap(p=>json(p).rows));
 const ids=new Set(old.map(r=>r.id));assert.equal(ids.size,13022);assert.ok(rows.every(r=>!ids.has(r.id)));assert.equal(index.families.reduce((n,f)=>n+f.rowCount,0),13512);
});
test('G02 old reference symbols and unresolved PSV/support rows remain distinct',()=>{
 assert.equal(manifest.symbols.filter(s=>s.referenceOnly&&!s.sourceAlternatives).length,8);assert.equal(json('data/normalized/valves-psv-expanded.json').rows.length,38);assert.equal(json('data/normalized/supports.json').rows.length,2);
});
