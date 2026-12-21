import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildBranchSourceReference} from '../src/db/branchSourceReference.js';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {renderPsvSourceSheet,renderSupportSourceSheet} from '../pipetools/js/svg/psvSourceSheet.js';
import {sourceReferenceMarkup} from '../pipetools/js/sourceReferenceView.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const pack=json('pipetools/data/source-reference-branch.json'),inventory=json('data/audit/pipespec-source-path-inventory.json');
test('F01: all 56 actual branch source files regenerate exactly',()=>{assert.deepEqual(pack,buildBranchSourceReference(inventory,read));assert.equal(pack.tables.length,56);});
test('F02: 24 Wbol and 32 Wbpi retain all nonblank source rows and column text',()=>{
 assert.equal(pack.tables.filter(t=>t.source.includes('/Wbol/')).length,24);assert.equal(pack.tables.filter(t=>t.source.includes('/Wbpi/')).length,32);
 assert.equal(pack.tables.reduce((n,t)=>n+t.rows.length,0),804);
 for(const t of pack.tables){const lines=read(t.source).replace(/^\uFEFF/,'').split(/\r?\n/);assert.equal(t.rows.length,lines.filter(l=>l.trim()).length);for(const w of t.witnesses){const row=t.rows.find(r=>r.sourceRowNumber===w);assert.deepEqual(row.cells,splitCsvLine(lines[w-1]));}assert.equal(new Set(t.witnesses).size,3);}
});
test('F03: actual schedule and source availability distinctions survive',()=>{
 const w=pack.tables.find(t=>t.id==='Wbol/Elboflange150');assert.ok(w.rows.some(r=>r.cells.includes('Lth sch 160 - XXS')));assert.ok(w.rows.some(r=>r.cells.includes('N/A')));
 const p=pack.tables.find(t=>t.id==='Wbpi/Wbpi1_STD');assert.ok(p.rows.some(r=>r.cells.includes('9.2456')));assert.ok(p.rows.some(r=>r.cells.includes('std wtkg')));
});
test('F04: all 38 PSV and 2 support source sheets remain non-geometric',()=>{
 const ps=json('data/normalized/valves-psv-expanded.json').rows,ss=json('data/normalized/supports.json').rows;assert.equal(ps.length,38);assert.equal(ss.length,2);
 for(const r of ps){const svg=renderPsvSourceSheet(r);assert.match(svg,/geometry unavailable/);assert.ok(svg.includes('class '+r.inletClassRating));assert.ok(svg.includes('class '+r.outletClassRating));}
 for(const r of ss){const svg=renderSupportSourceSheet(r);assert.match(svg,/no source drawing/);assert.match(svg,/Unavailable/);}
});
test('F05: all eight reference symbols retain drawing ownership and reasons',()=>{
 const ledger=json('data/audit/pipe-and-fitting-r04-geometry-review.json'),manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
 const entries=manifest.symbols.filter(s=>s.referenceOnly&&!s.sourceAlternatives);assert.equal(entries.length,8);
 assert.deepEqual(ledger.referenceSymbols,entries.map(s=>({sourceCode:s.sourceCode,sourceDrawings:s.sourceDrawings,reason:s.referenceReason})));
 for(const s of entries)for(const d of s.sourceDrawings)assert.ok(read(d.path).length>0);
});
test('G01: branch references cannot override normalized identities',()=>{
 const index=json('pipetools/data/db-index.json');assert.equal(index.families.reduce((n,f)=>n+f.rowCount,0),14327 + 640);assert.ok(index.families.every(f=>f.repositoryPaths.every(p=>!p.includes('source-reference'))));
 assert.match(sourceReferenceMarkup('OLET'),/Branch fitting source references/);
});
test('G02: raw source exclusion and original FLOM access preserved',()=>{
 assert.ok(json('data/audit/pages-artifact-contract.json').forbiddenPublishedPaths.includes('docs/Pipedata/Database'));
 assert.match(sourceReferenceMarkup('FLANGE'),/Orifice-meter flange source references/);assert.equal(sourceReferenceMarkup('PIPE'),'');
});
