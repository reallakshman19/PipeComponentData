import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {REDUCER_MATRIX_OD,REDUCER_MATRIX_RIGHT_OD} from '../src/db/reducerMatrixOd.generated.js';
import {projectReducerMatrixRow,resolveReducerOd} from '../src/db/reducerMatrixDimensions.js';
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
 const c=lines[i].split(',').map(v=>v.trim()),header=lines[1].split(',').map(v=>v.trim());
 const col=header.findIndex((v,k)=>k>2&&v==='od'&&header[k-2]==='Size'&&header[k-1]==='nb');
 return {row:i+1,raw:c[2],rightRaw:c[col],leftDn:c[1],rightNps:c[col-2],rightDn:c[col-1]};
}
function num(raw){const v=Number(raw);return raw&&Number.isFinite(v)&&v>0?v:null;}
function sourceExpected(source,nps){
 const s=rawAt(source,nps);
 if(!s)return {value:null,sourceRow:null,raw:null,half:'left'};
 if(num(s.raw)!=null)return {value:num(s.raw),sourceRow:s.row,raw:s.raw,half:'left'};
 if(num(s.rightRaw)!=null&&s.rightNps===nps&&s.leftDn&&s.leftDn===s.rightDn)
  return {value:num(s.rightRaw),sourceRow:s.row,raw:s.rightRaw,half:'right'};
 return {value:null,sourceRow:s.row,raw:s.raw,half:'left'};
}
function expected(row){const l=rawAt(row.source,row.largeNps);assert.equal(l?.row,row.sourceRowNumber,row.id);return sourceExpected(row.source,row.smallNps);}
test('all 17 committed source matrices reproduce compact table; raw CSV cells and row numbers agree',()=>{
 assert.equal(sources.size,17);let cells=0;
 for(const [path,table] of Object.entries(REDUCER_MATRIX_OD)){
  for(const [nps,[line,raw,value]] of Object.entries(table)){
   const actual=rawAt(path,nps);assert.equal(line,actual.row);assert.equal(raw,actual.raw);assert.equal(value,num(raw));cells++;
  }
 }
 assert.equal(cells,445);
 let recovered=0,conflicts=0;
 for(const [source,table] of Object.entries(REDUCER_MATRIX_RIGHT_OD))for(const [nps,t] of Object.entries(table)){
  const s=rawAt(source,nps);assert.equal(num(s.raw),null);assert.deepEqual(t,[s.row,s.rightRaw,num(s.rightRaw),s.leftDn,s.rightNps,s.rightDn]);
  if(t[2]!=null){if(t[4]===nps&&t[3]===t[5])recovered++;else conflicts++;}
 }
 assert.equal(recovered,44);assert.equal(conflicts,4);
 execFileSync(process.execPath,[fileURLToPath(new URL('../pipetools/data/sync-reducer-matrix-od.mjs',import.meta.url))],{cwd:new URL('../',import.meta.url),encoding:'utf8'});
});
test('every stored reducer record obtains only the same-source small OD, with existing engineering data unchanged',()=>{
 assert.equal(rows.length,4163);assert.equal(unique.length,3208);
 let available=0,missing=0;
 for(const row of rows){
  const actual=projectReducerMatrixRow(row),x=expected(row),fact=actual.dimensions.smallEndOdMm;
  assert.equal(fact.value,x.value,row.id);assert.equal(fact.sourceRowNumber,x.sourceRow);assert.equal(fact.sourceCell,x.raw);
  assert.equal(fact.basis,x.value==null?'UNAVAILABLE':'SOURCE_VALUE');
  assert.match(fact.sourceColumn,new RegExp(x.half+'-half'));
  const {smallEndOdMm,...dims}=actual.dimensions;
  const large=sourceExpected(row.source,row.largeNps);
  if(row.dimensions.largeEndOdMm?.value==null&&large.half==='right'){
   assert.equal(dims.largeEndOdMm.value,large.value);assert.equal(dims.largeEndOdMm.sourceCell,large.raw);
   assert.equal(dims.largeEndOdMm.sourceRowNumber,large.sourceRow);assert.match(dims.largeEndOdMm.sourceColumn,/right-half/);
   dims.largeEndOdMm=row.dimensions.largeEndOdMm;
  }
  assert.deepEqual({...actual,dimensions:dims},row);
  if(x.value==null)missing++;else available++;
 }
 const uniqueAvailable=unique.filter(r=>projectReducerMatrixRow(r).dimensions.smallEndOdMm.value!=null).length;
 assert.equal(uniqueAvailable,3168);
 let smallRecovered=0,largeRecovered=0,typedAvailable=0,typedMissing=0,conflictingSmall=0;
 for(const r of unique){
  const result=projectReducerMatrixRow(r),small=result.dimensions.smallEndOdMm,large=result.dimensions.largeEndOdMm;
  const sourceSmall=rawAt(r.source,r.smallNps),sourceLarge=rawAt(r.source,r.largeNps);
  if(num(sourceSmall?.raw)==null&&small.value!=null){
   assert.equal(sourceSmall.rightNps,r.smallNps);assert.equal(sourceSmall.leftDn,sourceSmall.rightDn);
   assert.equal(small.value,num(sourceSmall.rightRaw));assert.match(small.sourceColumn,/right-half/);smallRecovered++;
  }
  if(r.dimensions.largeEndOdMm?.value==null&&large?.value!=null){
   assert.equal(sourceLarge.rightNps,r.largeNps);assert.equal(sourceLarge.leftDn,sourceLarge.rightDn);
   assert.equal(large.value,num(sourceLarge.rightRaw));assert.match(large.sourceColumn,/right-half/);largeRecovered++;
  }
  if(r.reducerType!=='UNKNOWN'){if(small.value==null)typedMissing++;else typedAvailable++;}
  if(sourceSmall&&num(sourceSmall.raw)==null&&num(sourceSmall.rightRaw)!=null&&sourceSmall.leftDn!==sourceSmall.rightDn){
   assert.equal(small.value,null);assert.equal(small.sourceIssue,'SOURCE_OD_IDENTITY_CONFLICT');
   assert.equal(small.alternateSourceCell,sourceSmall.rightRaw);conflictingSmall++;
  }
  assert.equal(result.id,r.id);assert.deepEqual(result.weights,r.weights);
  assert.deepEqual(result.dimensions.overallLengthMm,r.dimensions.overallLengthMm);
 }
 assert.equal(smallRecovered,384);assert.equal(largeRecovered,304);
 assert.equal(typedAvailable,3162);assert.equal(typedMissing,40);assert.equal(conflictingSmall,32);
 console.log('REDUCER_SOURCE_RECOVERY',JSON.stringify({stored:rows.length,unique:unique.length,available,missing,uniqueAvailable,uniqueMissing:unique.length-uniqueAvailable,smallRecovered,largeRecovered,typedAvailable,typedMissing,conflictingSmall}));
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
 const recovered=rows.find(r=>r.source.endsWith('Reducers100.csv')&&r.smallNps===known.smallNps);
 const missing=rows.find(r=>r.source.endsWith('Reducers100.csv')&&r.smallNps==='0+3/8');
 assert.ok(known&&missing&&recovered);
 assert.equal(projectReducerMatrixRow(recovered).dimensions.smallEndOdMm.value,21);
 assert.match(projectReducerMatrixRow(recovered).dimensions.smallEndOdMm.sourceColumn,/right-half/);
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

test('right-half fallback rejects mismatched size, DN, row and absent cells without cross-source borrowing',()=>{
 const left=[15,'N/A',null];
 for(const right of [[15,'141',141,'125','5','130'],[15,'141',141,'125','6','125'],[16,'141',141,'125','5','125']]){
  const f=resolveReducerOd('5',left,right);assert.equal(f.value,null);assert.equal(f.issue,'SOURCE_OD_IDENTITY_CONFLICT');assert.equal(f.alternateSourceCell,'141');
 }
 assert.equal(resolveReducerOd('5',left,[15,'N/A',null,'5','5','5']).value,null);
 assert.equal(resolveReducerOd('5',[15,'140',140],[15,'141',141,'125','5','125']).value,140);
});
