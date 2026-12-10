import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {auditAlternateValveTables} from '../src/db/valveAlternateUnitAudit.js';
import {bwBallLengthFacts,BW_BALL_ENDS} from '../pipetools/js/svg/bwBallLengthDimensions.js';
import {psvSheetFacts,renderPsvSourceSheet,renderSupportSourceSheet} from '../pipetools/js/svg/psvSourceSheet.js';
import {buildPsvPack,PSV_SOURCE} from '../src/db/sourceExpansionPsv.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const ball=json('data/normalized/valves-ball-expanded.json').rows.filter(r=>r.endType==='BUTTWELD');
const psv=json('data/normalized/valves-psv-expanded.json');
const supports=json('data/normalized/supports.json').rows;
const csvCache=new Map();
function cells(row){
 if(!csvCache.has(row.source))csvCache.set(row.source,read(row.source).replace(/^\uFEFF/,'').split(/\r?\n/));
 return splitCsvLine(csvCache.get(row.source)[row.sourceRowNumber-1]).map(s=>s.trim());
}
test('CF1: all 106 real BW rows select only exact pattern-specific CSV lengths and source end planes',()=>{
 assert.equal(ball.length,106);
 const svg=read('pipetools/symbols/dxf/symbols/Vlbw3.svg');
 const left=BW_BALL_ENDS.left,right=BW_BALL_ENDS.right;
 assert.ok(svg.includes(`x1="${left.x}" y1="-602.18141" x2="${left.x}" y2="${left.y}"`));
 assert.ok(svg.includes(`x1="${right.x}" y1="${right.y}" x2="${right.x}" y2="-544.89375"`));
 let long=0,short=0,both=0,neither=0;
 for(const r of ball){
  const c=cells(r),facts=bwBallLengthFacts(r,'Vlbw3');
  const expected=[['buttWeldLengthMm',c[4]],['shortPatternBwMm',c[15]]].filter(([,v])=>/^\d+(?:\.\d+)?$/.test(v??'')&&Number(v)>0);
  assert.deepEqual(facts.map(f=>[f.path,f.fact.rawValue]),expected.map(([k,v])=>['dimensions.'+k,Number(v)]),r.id);
  assert.deepEqual(bwBallLengthFacts(r,'Vlfl3'),[]);
  const hasLong=expected.some(([k])=>k==='buttWeldLengthMm'),hasShort=expected.some(([k])=>k==='shortPatternBwMm');
  long+=Number(hasLong);short+=Number(hasShort);both+=Number(hasLong&&hasShort);neither+=Number(!hasLong&&!hasShort);
 }
 assert.ok(long>0&&short>0&&long!==106);
 console.log('BW_SOURCE_RECONCILIATION',JSON.stringify({rows:ball.length,long,short,both,neither}));
});
test('CF2: all 38 PSV rows retain 190 exact facts and separate port identities without inferred geometry',()=>{
 assert.deepEqual(buildPsvPack(read(PSV_SOURCE)),psv);
 assert.equal(psv.rows.length,38);let n=0;
 for(const r of psv.rows){
  const c=cells(r);assert.equal(r.inletNps,c[0]);assert.equal(r.outletNps,c[2]);
  assert.equal(r.inletClassRating,c[1].replace('#',''));assert.equal(r.outletClassRating,c[3].replace('#',''));
  const f=psvSheetFacts(r),markup=renderPsvSourceSheet(r);assert.equal(f.length,5);
  assert.ok(markup.includes('geometry unavailable')&&!markup.includes('data-source-body'));
  for(const [i,x] of f.entries()){
   assert.equal(x.fact.rawValue,Number(c[[4,5,6,8,7][i]]),r.id+' '+x.path);
   assert.ok(markup.includes('data-source-sheet-fact="'+x.path+'"'));n++;
  }
 }
 assert.equal(n,190);
});
test('CF3: support project records retain provenance, not manufacturer or inferred geometry',()=>{
 assert.equal(supports.length,2);
 for(const row of supports){
  const markup=renderSupportSourceSheet(row);
  assert.ok(markup.includes('no source drawing')&&markup.includes('Not manufacturer')&&!markup.includes('data-source-body'));
  for(const [k,f] of Object.entries(row.dimensionValues)){
   assert.equal(markup.includes('data-source-sheet-fact="dimensionValues.'+k+'"'),f.value!=null);
   if(f.value!=null)assert.equal(f.basis,'PROJECT_DEFAULT');
  }
 }
});
test('GF1: all 46 original alternate-unit valve files compared with exact cell lineage, no source mutations',()=>{
 const result=auditAlternateValveTables(json('data/audit/pipespec-source-path-inventory.json'),read);
 assert.equal(result.summary.files,46);
 assert.equal(new Set(result.entries.map(e=>e.path)).size,46);
 assert.equal(result.summary.promoted,0);
 for(const e of result.entries){
  assert.ok(e.alternateRows>0,e.path);
  for(const c of e.candidates){
   const actual=splitCsvLine(read(e.path).replace(/^\uFEFF/,'').split(/\r?\n/)[c.alternateLine-1]);
   assert.equal(actual[c.alternateColumn-1].trim(),c.alternateCell);
  }
 }
 console.log('VALVE_ALT_AUDIT',JSON.stringify(result.summary));
 console.log('VALVE_ALT_FILES',JSON.stringify(result.entries.map(e=>({path:e.path,status:e.status,alternateRows:e.alternateRows,matchedRows:e.matchedRows??0,candidates:e.candidates.length}))));
 if(process.env.PIPESPEC_TEST_DIR){mkdirSync(process.env.PIPESPEC_TEST_DIR,{recursive:true});writeFileSync(process.env.PIPESPEC_TEST_DIR+'/valve-alternate-unit-audit.json',JSON.stringify(result,null,2));}
});

import {reconcileSwingCheckMass,SWING_MASS_METRIC,SWING_MASS_ALTERNATE,SWING_MASS_ROW} from '../src/db/swingCheckAlternateMass.js';
import {makePropertyFact} from '../pipetools/js/engineeringProperty.js';
test('Recovered exact kg pair agrees with all corroborating source cells and both runtime packs',()=>{
 const receipt=reconcileSwingCheckMass(read(SWING_MASS_METRIC),read(SWING_MASS_ALTERNATE));
 assert.equal(receipt.pairedKgCells,36);
 assert.equal(receipt.weights.rfRtjKg.value,320);
 assert.equal(receipt.weights.buttWeldKg.value,300);
 for(const pack of ['valves-swingcheck-expanded.json','valves.json']){
  const row=json('data/normalized/'+pack).rows.find(r=>r.id===SWING_MASS_ROW);
  assert.deepEqual(row.weights,receipt.weights);
  const f=makePropertyFact(row,'weights.rfRtjKg');
  assert.equal(f.source,SWING_MASS_ALTERNATE);assert.equal(f.sourceRowNumber,12);assert.equal(f.rawValue,320);
  assert.equal(makePropertyFact(row,'weights.buttWeldKg').applicability,'ALTERNATIVE');
 }
 console.log('SWING_MASS_RECOVERY',JSON.stringify({pairedKgCells:receipt.pairedKgCells,weights:receipt.weights}));
});
