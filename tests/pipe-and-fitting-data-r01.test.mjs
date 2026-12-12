import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {tableFields,tablePropertyFact} from '../pipetools/js/pipespecTableView.js';
import {psvSheetFacts} from '../pipetools/js/svg/psvSourceSheet.js';
import {safeTypographyChange} from '../pipetools/js/svg/nativeDimensionLayout.js';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const pack=p=>json('data/normalized/'+p+'.json').rows;
const sets=[
 ['fittings-bw-elbow-sr-expanded','ELBOW_90_SR','Ftbw4',311],
 ['fittings-bw-return-lr-expanded','RETURN_180_LR','Ftbw3',345],
 ['fittings-bw-return-sr-expanded','RETURN_180_SR','Ftbw5',311],
 ['fittings-stub-end-expanded','STUB_END_SHORT','Ftbw11',63],
 ['fittings-stub-end-expanded','STUB_END_LONG','Ftbw11Long',63]
];
const samples=rows=>[rows[0],rows[Math.floor(rows.length/2)],rows.at(-1)];
test('F01: all 1093 actual BW records route to correct drawing',()=>{
 for(const [file,type,code,n] of sets){
  const rows=pack(file).filter(r=>r.subtype===type);assert.equal(rows.length,n);
  for(const row of rows)assert.equal(selectDxfSymbol(manifest,row)?.sourceCode,code,row.id);
 }
});
test('F02: three source records per repaired BW subtype retain original dimensions',()=>{
 for(const [file,type] of sets){
  const selected=samples(pack(file).filter(r=>r.subtype===type));
  assert.equal(new Set(selected.map(r=>r.id)).size,3);
  for(const row of selected){
   const cells=splitCsvLine(read(row.source).split(/\r?\n/)[row.sourceRowNumber-1]);
   for(const fact of Object.values(row.dimensions)){
    if(fact.sourceColumnNumber!=null)assert.equal(cells[fact.sourceColumnNumber-1].trim(),String(fact.sourceCell).trim(),row.id);
    if(fact.value!=null&&fact.sourceCell!=null)assert.equal(Number(fact.sourceCell),fact.value,row.id);
   }
  }
 }
});
test('F03: three reducer records retain ordered size pair and source length',()=>{
 const rows=pack('reducers').filter(r=>r.reducerType==='CONCENTRIC');
 for(const row of samples(rows)){
  const normalized=normalizePipeSpecRow(row);
  assert.equal(normalized.largeNps,row.largeNps);assert.equal(normalized.smallNps,row.smallNps);
  assert.equal(tablePropertyFact(normalized,'overallLength')?.rawValue??null,row.dimensions.overallLengthMm?.value??null);
 }
 assert.ok(tableFields({family:'REDUCER'},'CONCENTRIC').includes('smallOd'));
});
test('F04: PSV source dimensions remain explicitly non-geometric',()=>{
 const rows=pack('valves-psv-expanded');assert.equal(rows.length,38);
 for(const row of samples(rows)){
  assert.equal(selectDxfSymbol(manifest,row),null);
  const facts=psvSheetFacts(row);assert.equal(facts.length,5);
  assert.equal(facts[0].fact.rawValue,row.dimensions.outletDimensionAMm.value);
  assert.equal(tablePropertyFact(row,'outletDimensionA').rawValue,facts[0].fact.rawValue);
 }
});
test('F05: uniform typography permits safe shrink but rejects new overlap/clipping',()=>{
 const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
 const base=box(20,20,40,35),bounds=box(0,0,100,100),obstacle=box(45,20,65,35);
 assert.equal(safeTypographyChange(base,box(20,24,35,35),[obstacle],bounds),true);
 assert.equal(safeTypographyChange(base,box(20,20,50,35),[obstacle],bounds),false);
 assert.equal(safeTypographyChange(base,box(-2,20,35,35),[],bounds),false);
});
test('G01: six real forged elbows retain exact threaded/socket weld routing',()=>{
 const rows=pack('fittings-forged-expanded');
 for(const end of ['THREADED','SOCKET_WELD']){
  const group=rows.filter(r=>r.subtype==='ELBOW_90'&&r.endType===end);
  const selected=samples(group);assert.equal(new Set(selected.map(r=>r.id)).size,3);
  for(const row of selected)assert.equal(selectDxfSymbol(manifest,row)?.sourceCode,end==='THREADED'?'Ftsc1':'Ftsw1');
 }
});
test('G02: public tab label changes without altering persisted module key',()=>{
 const ui=read('pipetools/js/render.js'),data=read('pipetools/js/data.js'),mobile=read('pipetools/js/mobileViewBridge.js');
 assert.ok(ui.includes("name === 'PipeSpec DB' ? 'Pipe and Fitting data' : name"));
 assert.ok(data.includes("'PipeSpec DB', 'Pipe Span'"));
 assert.ok(mobile.includes("state?.activeModule === 'PipeSpec DB'"));
});
