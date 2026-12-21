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
 const grades='data/normalized/pipes-stainless.json';
 const old=index.families.flatMap(f=>f.repositoryPaths.filter(p=>!p.includes('flanges-specialty-source-expanded')&&!p.includes('valves-loadcalc-expanded')&&p!==grades).flatMap(p=>json(p).rows));
 const ids=new Set(old.map(r=>r.id));
 assert.equal(ids.size,13022);
 assert.ok(rows.every(r=>!ids.has(r.id)));
 const gradeIds=new Set(json(grades).rows.map(r=>r.id));
 assert.equal(gradeIds.size,640);
 assert.ok([...gradeIds].every(id=>!ids.has(id)));
 assert.equal(index.families.reduce((n,f)=>n+f.rowCount,0),14327 + 640);
});
test('G02 old reference symbols and unresolved PSV/support rows remain distinct',()=>{
 assert.equal(manifest.symbols.filter(s=>s.referenceOnly&&!s.sourceAlternatives).length,8);assert.equal(json('data/normalized/valves-psv-expanded.json').rows.length,38);assert.equal(json('data/normalized/supports.json').rows.length,2);
});

import {geometryWitnesses,flangePlanSources} from '../src/db/flangePlanWitnesses.js';
import {flangePlanModel,renderFlangePlan} from '../pipetools/js/svg/flangePlanView.js';
import {lineInsideRect} from '../pipetools/js/svg/dimensionLineClearance.js';
const witnesses=json('pipetools/data/flange-plan-witnesses.json');
const first=Object.values(witnesses.entries)[0];
const example=json('data/normalized/flanges.json').rows.find(r=>r.source===first.source&&r.sourceRow===first.sourceRow&&r.subtype==='BLIND');
test('G-plan source witness generation exact',()=>{assert.deepEqual(witnesses,geometryWitnesses(flangePlanSources,read));assert.equal(Object.keys(witnesses.entries).length,252);});
test('G-plan independently checked 5/8 inch bolt HOLE not bolt size',()=>{assert.equal(first.holeCell,'0+5/8');assert.equal(first.holeDiaMm,15.875);assert.equal(first.holeColumn,25);});
test('G-plan exact row identity and radial geometry',()=>{const m=flangePlanModel(example,first);assert.ok(m);assert.equal(m.centers.length,4);for(const c of m.centers)assert.ok(Math.abs(Math.hypot(c.x,c.y)-30.15)<1e-9);assert.equal(m.thickness,9.6);assert.equal(flangePlanModel({...example,pcdMm:61},first),null);});
test('G-plan refuses intersecting holes or insufficient ligament',()=>{assert.equal(flangePlanModel(example,{...first,holeDiaMm:35}),null);assert.equal(flangePlanModel({...example,sourceRow:999},first),null);});
test('G-plan physical hole count, blind envelope and no invented bore',()=>{const {markup}=renderFlangePlan(flangePlanModel(example,first));assert.equal((markup.match(/data-flange-hole=/g)||[]).length,4);assert.match(markup,/data-blind-envelope/);assert.doesNotMatch(markup,/data-flange-bore/);assert.match(markup,/illustrative/);});
test('G-plan stroke-aware clearance includes near misses',()=>{const b={left:0,top:0,right:10,bottom:10};assert.equal(lineInsideRect([-3,-1,12,-1],b),0);assert.ok(lineInsideRect([-3,-1,12,-1,2],b)>0);});
test('G-plan original assets remain accessible and mapped',()=>{assert.equal(manifest.symbols.length,63);assert.equal(json('pipetools/symbols/dxf/symbol-audit.json').convertedBatch.totalSvgFiles,68);assert.equal(index.families.reduce((n,f)=>n+f.rowCount,0),14327 + 640);});

import {spreadCandidates} from '../pipetools/js/svg/nativeLabelSpread.js';
test('H optional presentation positions stay within viewport',()=>{const a=spreadCandidates({x:30,y:30},{width:20,height:10},{left:0,top:0,right:60,bottom:60});assert.ok(a.length);assert.ok(a.every(v=>v.box.left>=0&&v.box.right<=60&&v.box.top>=0&&v.box.bottom<=60));});
test('H RF face boundary only with selected facing and clear ligament',()=>{const m=flangePlanModel(example,first);assert.equal(m.raisedFace,34.9);assert.match(renderFlangePlan(m).markup,/data-flange-rf/);assert.equal(flangePlanModel({...example,facing:'RTJ'},first).raisedFace,null);});

// Independent raw-cell and fixed NTS drawing-scale comparison, not a witness-generator round-trip.
test('R67 all flange witnesses independently match raw cells and rendered bolt geometry',()=>{
 const catalog=index.families.find(f=>f.family==='FLANGE').repositoryPaths.flatMap(p=>json(p).rows),csv=new Map();let compared=0,unmapped=0,blind=0,so=0;
 const close=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
 function circles(markup,key){return [...markup.matchAll(/<circle\b[^>]*>/g)].filter(m=>m[0].includes(key+'=')).map(m=>['cx','cy','r'].map(k=>Number(new RegExp('\\b'+k+'="([^"]+)"').exec(m[0])[1])));}
 for(const w of Object.values(witnesses.entries)){
  if(!csv.has(w.source))csv.set(w.source,read(w.source).replace(/^\uFEFF/,'').split(/\r?\n/).map(splitCsvLine));
  const records=csv.get(w.source),header=records[1],cells=records[w.sourceRow-1];
  const col=names=>header.findIndex(v=>names.includes(v.trim().toLowerCase()));
  assert.equal(cells[0].trim(),w.nps);assert.equal(Number(cells[col(['od'])]),w.odMm);
  assert.equal(Number(cells[col(['pcd'])]),w.pcdMm);assert.equal(Number(cells[col(['no of bolts','no bolts'])]),w.boltCount);
  const hi=col(['hole size','bolt hole dia']);assert.equal(hi+1,w.holeColumn);assert.equal(cells[hi],w.holeCell);
  const parts=cells[hi].trim().split(/[+/]/).map(Number);assert.equal(parts.length,3);assert.ok(close(25.4*(parts[0]+parts[1]/parts[2]),w.holeDiaMm));
  const eligible=catalog.filter(r=>r.source===w.source&&r.sourceRow===w.sourceRow&&!r.sourceSeries&&r.nps===w.nps&&r.flangeOdMm===w.odMm&&r.pcdMm===w.pcdMm&&r.boltCount===w.boltCount);
  if(!eligible.length)unmapped++;
  for(const row of eligible){
   const model=flangePlanModel(row,w);assert.ok(model,row.id);
   const markup=renderFlangePlan(model).markup,s=208/w.odMm,od=circles(markup,'data-flange-od')[0],pcd=circles(markup,'data-flange-pcd')[0],holes=circles(markup,'data-flange-hole');
   assert.ok(close(od[2],104));assert.ok(close(pcd[2],w.pcdMm*s/2));assert.equal(holes.length,w.boltCount);
   for(let i=0;i<holes.length;i++){const [x,y,r]=holes[i],angle=2*Math.PI*i/w.boltCount;assert.ok(close(r,w.holeDiaMm*s/2));assert.ok(close(x,od[0]+pcd[2]*Math.cos(angle)));assert.ok(close(y,od[1]+pcd[2]*Math.sin(angle)));}
   const bores=circles(markup,'data-flange-bore'),expected=row.subtype==='SO'&&Number.isFinite(row.soBoreMm)&&row.soBoreMm>0&&row.soBoreMm<w.pcdMm-w.holeDiaMm?row.soBoreMm:null;
   assert.equal(bores.length,expected?1:0);if(expected){assert.ok(close(bores[0][2],expected*s/2));so++;}
   if(row.subtype==='BLIND'){assert.equal(bores.length,0);blind++;}compared++;
  }
 }
 assert.equal(Object.keys(witnesses.entries).length,252);assert.ok(compared>0&&blind>0&&so>0);
 console.log('R67 raw flange geometry',JSON.stringify({witnesses:252,compared,unmapped,blind,so}));
});
