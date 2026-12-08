import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {REDUCER_MATRIX_OD} from '../src/db/reducerMatrixOd.generated.js';
import {projectReducerMatrixRow} from '../src/db/reducerMatrixDimensions.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {dimensionFacts} from '../pipetools/js/dimensionDisplay.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {buildDimensionCalloutDiagnosticModel} from '../pipetools/js/svg/dimensionCalloutDiagnostics.js';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const packs=['reducers-expanded','reducers-sch80-wave1','reducers-sch80-wave2','reducers'].map(p=>JSON.parse(read('data/normalized/'+p+'.json')).rows);
const rows=packs.flat(),unique=[...new Map(rows.map(r=>[r.id,r])).values()];
const sources=new Map(Object.keys(REDUCER_MATRIX_OD).map(path=>[path,read(path).split(/\r?\n/)]));
function rawAt(source,nps){
 const lines=sources.get(source);
 const i=lines.findIndex((line,index)=>index>=2&&line.split(',')[0]===nps);
 if(i<0)return null;
 return {row:i+1,raw:lines[i].split(',')[2].trim()};
}
function num(raw){const v=Number(raw);return raw&&Number.isFinite(v)&&v>0?v:null;}
function expected(row){const s=rawAt(row.source,row.smallNps),l=rawAt(row.source,row.largeNps);assert.equal(l?.row,row.sourceRowNumber,row.id);const small=num(s?.raw),large=num(l?.raw);return {value:small,sourceRow:s?.row??null,raw:s?.raw??null};}
test('all 17 committed source matrices reproduce compact table; raw CSV cells and row numbers agree',()=>{
 assert.equal(sources.size,17);let cells=0;
 for(const [path,table] of Object.entries(REDUCER_MATRIX_OD)){
  for(const [nps,[line,raw,value]] of Object.entries(table)){
   const actual=rawAt(path,nps);assert.equal(line,actual.row);assert.equal(raw,actual.raw);assert.equal(value,num(raw));cells++;
  }
 }
 assert.equal(cells,445);
 execFileSync(process.execPath,[fileURLToPath(new URL('../pipetools/data/sync-reducer-matrix-od.mjs',import.meta.url))],{cwd:new URL('../',import.meta.url),encoding:'utf8'});
});
test('every stored reducer record obtains only the same-source small OD, with existing engineering data unchanged',()=>{
 assert.equal(rows.length,4163);assert.equal(unique.length,3208);
 let available=0,missing=0;
 for(const row of rows){
  const actual=projectReducerMatrixRow(row),x=expected(row),fact=actual.dimensions.smallEndOdMm;
  assert.equal(fact.value,x.value,row.id);assert.equal(fact.sourceRowNumber,x.sourceRow);assert.equal(fact.sourceCell,x.raw);
  assert.equal(fact.basis,x.value==null?'UNAVAILABLE':'SOURCE_VALUE');
  const {smallEndOdMm,...dims}=actual.dimensions;assert.deepEqual({...actual,dimensions:dims},row);
  if(x.value==null)missing++;else available++;
 }
 const uniqueAvailable=unique.filter(r=>projectReducerMatrixRow(r).dimensions.smallEndOdMm.value!=null).length;
 console.log('REDUCER_SOURCE_RECOVERY',JSON.stringify({stored:rows.length,unique:unique.length,available,missing,uniqueAvailable,uniqueMissing:unique.length-uniqueAvailable}));
});
test('six untyped Schedule 80 reducers retain original IDs, unknown geometry, lengths and weights',()=>{
 const unknown=unique.filter(r=>r.reducerType==='UNKNOWN');
 assert.equal(unknown.length,6);
 const expectedOD=[21,27,21,42,48,60];
 for(const [i,row] of unknown.entries()){
  const projected=projectReducerMatrixRow(row);
  assert.equal(projected.reducerType,'UNKNOWN');assert.equal(projected.id,row.id);
  assert.equal(projected.dimensions.smallEndOdMm.value,expectedOD[i]);
  assert.deepEqual(projected.weights,row.weights);
 }
});
test('same-source unavailable cell cannot borrow numeric OD from another schedule or NPS',()=>{
 const known=rows.find(r=>r.source.endsWith('Reducers80.csv')&&r.smallNps==='0+1/2');
 const missing=rows.find(r=>r.source.endsWith('Reducers100.csv')&&r.smallNps===known.smallNps);
 assert.ok(known&&missing);
 assert.equal(projectReducerMatrixRow(known).dimensions.smallEndOdMm.value,21);
 assert.equal(projectReducerMatrixRow(missing).dimensions.smallEndOdMm.value,null);
 const wrongRow={...known,sourceRowNumber:known.sourceRowNumber+1};
 assert.equal(projectReducerMatrixRow(wrongRow).dimensions.smallEndOdMm.value,null);
 const unrelated={...known,source:'unmapped.csv'};
 assert.equal(projectReducerMatrixRow(unrelated),unrelated);
});
test('live row normalizer and specification model expose small OD with distinct path and source location',()=>{
 const r=unique.find(r=>r.reducerType==='CONCENTRIC'&&r.largeNps==='6'&&r.smallNps==='4'&&r.largeSchedule==='40');
 assert.ok(r);
 const row=normalizePipeSpecRow(r),fact=componentPropertyFacts(row).find(f=>f.path==='dimensions.smallEndOdMm');
 assert.equal(fact.label,'Small OD');assert.equal(fact.value,114);assert.match(fact.sourceColumn,/row=4/);
 assert.equal(dimensionFacts(row).find(f=>f.label==='Large OD').value,168);
 const hud=buildDimensionCalloutDiagnosticModel(row,{family:'REDUCER',sourceCode:'Ftbw9'});
 const item=hud.shown.find(f=>f.path==='dimensions.smallEndOdMm');assert.equal(item.tag,'DB');assert.equal(item.value,'114 mm');assert.equal(item.sourceRowNumber,fact.sourceRowNumber);
});

test('two real equal-end STD source rows retain 965 mm raw value and explicit geometry warning',()=>{
 const equal=unique.filter(r=>r.largeNps==='38'&&r.smallNps==='38'&&r.largeSchedule==='STD');
 assert.equal(equal.length,2);
 for(const r of equal){
  const row=normalizePipeSpecRow(r),small=row.dimensions.smallEndOdMm;
  assert.equal(small.value,965);assert.equal(small.basis,'SOURCE_VALUE');
  assert.equal(small.sourceIssue,'NON_REDUCING_END_DIAMETERS');
  assert.equal(row.dimensions.largeEndOdMm.value,965);
  const hud=buildDimensionCalloutDiagnosticModel(row,{family:'REDUCER'});
  assert.ok(hud.warnings.some(w=>w.includes('965 mm is not less than large OD 965 mm')));
  assert.equal(hud.shown.find(f=>f.path==='dimensions.smallEndOdMm').value,'965 mm');
 }
 const unknown=normalizePipeSpecRow(unique.find(r=>r.reducerType==='UNKNOWN'));
 assert.ok(buildDimensionCalloutDiagnosticModel(unknown,{family:'REDUCER'}).warnings.some(w=>w.includes('geometry type is not specified')));
});
