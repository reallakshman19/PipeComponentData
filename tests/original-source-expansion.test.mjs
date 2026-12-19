import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {convertFittingSource,sourceCircles} from '../pipetools/symbols/dxf/fitting-source-converter.mjs';
import {convertSourceDrawing} from '../pipetools/symbols/dxf/source-line-converter.mjs';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
import {validateSvgSlotBinding} from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import {buildDimensionCalloutDiagnosticModel} from '../pipetools/js/svg/dimensionCalloutDiagnostics.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {projectReducerMatrixRow} from '../src/db/reducerMatrixDimensions.js';
import {renderSectionDrawing} from '../pipetools/js/svg/sectionDrawing.js';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const json=p=>JSON.parse(read(p));
const base='pipetools/symbols/dxf/';
const catalog=json('pipetools/data/db-index.json');
const expectedCatalogRows=catalog.families.reduce((n,f)=>n+f.rowCount,0);
const manifest=json(base+'dxf-symbol-manifest.json');
const expansion=json(base+'source-expansion-index.json');
function rows(family){
 const map=new Map();for(const path of family.repositoryPaths)for(const row of json(path).rows)map.set(row.id,projectReducerMatrixRow(row));return [...map.values()];
}
// Independent source entity scanner: count original color 4/7 LINE records, not the converter's reported counts.
function sourceBody(text){
 const pairs=text.replace(/\r/g,'').split('\n');const records=[];
 let inEntities=false,entity=null;
 for(let i=0;i+1<pairs.length;i+=2){
  const key=pairs[i].trim(),value=pairs[i+1].trim();
  if(key==='0'){
   if(entity&&inEntities&&entity.type==='LINE'&&['4','7'].includes(entity.fields.get('62'))&&entity.fields.get('67')!=='1')records.push([10,20,11,21].map(k=>Number(entity.fields.get(String(k)))));
   if(value==='ENDSEC')inEntities=false;
   if(value==='SECTION')inEntities=pairs[i+3]?.trim()==='ENTITIES';
   entity={type:value,fields:new Map()};
  }else entity?.fields.set(key,value);
 }
 return records;
}
test('15 actual DXFs reproduce exact committed linework and bindings',()=>{
 assert.equal(expansion.length,15);
 let lines=0,slots=0;
 for(const spec of expansion){
  const raw=read(spec.source),actual=read(base+'symbols/'+spec.code+'.svg');
  const converted=convertSourceDrawing(raw,spec);
  assert.equal(actual,converted.svg,spec.code+' reproducible asset');
  const src=sourceBody(raw),body=actual.match(/<g data-source-body="true">([\s\S]*?)<\/g>/)[1];
  const emitted=[...body.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)].map(m=>m.slice(1).map(Number));
  assert.equal(emitted.length,src.length,spec.code+' original body member count');
  for(let i=0;i<src.length;i++)for(let k=0;k<4;k++)assert.ok(Math.abs(emitted[i][k]-src[i][k]*(k%2?-1:1))<=.000006,spec.code+' body line '+i);
  if(spec.dimensions.length){
   const binding=json(base+'slots/'+spec.code+'.json');
   assert.deepEqual(binding,converted.binding);
   assert.ok(validateSvgSlotBinding(binding).ok);
   slots+=spec.dimensions.length;
  }
  lines+=src.length;
 }
 assert.equal(lines,2827);assert.equal(slots,25);console.log('ORIGINAL_DXF',lines,'BOUND_SLOTS',slots);
});
test('every real forged fitting and lug valve maps to its own source family; unknown reducers remain explicit',()=>{
 let expanded=0,unknown=0,total=0;const counts={},unmapped={};
 for(const family of catalog.families)for(const row of rows(family)){
  total++;const symbol=selectDxfSymbol(manifest,row);
  if(!symbol){
   assert.ok(family.family==='SUPPORT'||family.family==='VALVE'&&row.valveType==='PRESSURE_SAFETY'&&(row.datasetVersion==='pipedata-db/2026.12.db-b2b-psv')||family.family==='VALVE'&&['ESDV','XCV','BUTTERFLY_TRIPLE_OFFSET'].includes(row.valveType),row.id);
   unmapped[family.family]=(unmapped[family.family]||0)+1;continue;
  }
  if(family.family==='REDUCER'&&row.reducerType==='UNKNOWN'){assert.equal(symbol.sourceCode,'FtbwReducerReference');assert.equal(symbol.referenceOnly,true);unknown++;}
  const spec=expansion.find(e=>e.code===symbol.sourceCode);
  if(spec){
   assert.equal(spec.endType,row.endType,row.id);
   if(family.family==='FITTING')assert.equal(spec.subtype,row.subtype,row.id);
   else assert.equal(row.valveType,'BUTTERFLY_LUG',row.id);
   assert.ok(row.source.toLowerCase().includes('/'+spec.source.split('/').at(-1).replace(/\.dxf$/i,'').toLowerCase())||spec.code==='Vlfl8',row.id);
   expanded++;
  }
  counts[symbol.sourceCode]=(counts[symbol.sourceCode]||0)+1;
 }
 assert.equal(total,expectedCatalogRows);assert.ok(total>=13022);assert.equal(expanded,485);assert.equal(unknown,6);assert.deepEqual(unmapped,{VALVE:332,SUPPORT:2});assert.deepEqual(Object.keys(counts).sort(),manifest.symbols.map(s=>s.sourceCode).sort());
 for(const [code,expected] of Object.entries({Ftbw3:345,Ftbw4:311,Ftbw5:311,Ftbw11:63,Ftbw11Long:63,FswaReference:508,Fswa3:60,Ftsc9:24,Ftsc10:24,Ftsc11:24,Ftsc12:24,Ftsc13:24,Blnu2Blank:110,Blnu2Spacer:110,Vlbw3:106,Wbol3:22,FtbwReducerReference:6}))assert.equal(counts[code],expected,code);
 for(const family of catalog.families)assert.equal(rows(family).filter(row=>selectDxfSymbol(manifest,row)).length,family.nativeDrawingRows,family.family+' generated native coverage');
 for(const family of catalog.families)assert.equal(rows(family).filter(row=>selectDxfSymbol(manifest,row)?.referenceOnly).length,family.referenceDrawingRows,family.family+' reference coverage');
 console.log('COVERAGE_REAL',JSON.stringify({total,expanded,unknown,counts}));
});
test('all source-backed native expectations and DB-only values retain original field identity across catalog',()=>{
 let checked=0,expected=0,dbOnly=0,missing=0,cleanupOnly=0,geometryInconsistent=0;
 const byCode={};
 const binds=new Map(manifest.symbols.filter(s=>!s.referenceOnly).map(s=>[s.sourceCode,json(base+'slots/'+s.sourceCode+'.json').slots]));
 for(const family of catalog.families)for(const row of rows(family)){
  const symbol=selectDxfSymbol(manifest,row);
  const slots=symbol?binds.get(symbol.sourceCode)||{}:{};
  const facts=factList(row),populated=[],failed=[];
  const code=symbol?.sourceCode||'UNMAPPED';
  const stats=byCode[code]??={rows:0,populated:0,missing:0,cleanupOnly:0,geometryInconsistent:0,dbOnly:0};stats.rows++;
  if(['Pipe1','Gflt1'].includes(code)){
   const section=renderSectionDrawing(row,code).slotPopulation;
   for(const slot of section.slots){
    if(slot.status==='populated'){populated.push(slot);expected++;stats.populated++;}
    else {failed.push(slot);if(slot.reasonCode==='GEOMETRY_INCONSISTENT'){geometryInconsistent++;stats.geometryInconsistent++;}else{missing++;stats.missing++;}}
   }
   // Legacy outside-radius placeholder is not part of the source-proportional renderer.
   if(code==='Pipe1'){cleanupOnly++;stats.cleanupOnly++;}
  }else for(const [label,slot] of Object.entries(slots)){
   const found=factForSlot(facts,label,slot,row);
   if(!found){if(slot.purpose==='cleanup-unbacked-native-dimension'){cleanupOnly++;stats.cleanupOnly++;}else{missing++;stats.missing++;failed.push({slot:label,status:'not-populated',reasonCode:'SOURCE_UNAVAILABLE',sourceFactAvailable:false});}continue;}
   let raw=found.path.split('.').reduce((o,k)=>o?.[k],row);
   if(raw&&typeof raw==='object')raw=raw.value;
   assert.notEqual(raw,null,row.id+' '+label);assert.notEqual(raw,undefined,row.id+' '+label);
   if(slot.strictValueKeys)assert.ok(slot.preferredValueKeys.some(k=>k===found.path||k===found.label),row.id+' '+label);
   populated.push({slot:label,status:'populated',factPath:found.path,factLabel:found.label,displayValue:String(found.value)});
   expected++;stats.populated++;
  }
  const model=buildDimensionCalloutDiagnosticModel(row,symbol||{},[],{slotPopulation:{slots:[...populated,...failed]}});
  const properties=componentPropertyFacts(row).filter(f=>f.value!=null);
  for(const fact of properties){
   const shown=model.shown.find(f=>f.path===fact.path);
   assert.ok(shown,row.id+' missing '+fact.path);
   assert.equal(shown.tag==='SVG',populated.some(p=>p.factPath===fact.path),row.id+' wrong tag '+fact.path);
  }
  dbOnly+=model.dbOnlyCount;stats.dbOnly+=model.dbOnlyCount;checked++;
 }
 console.log('ALL_CATALOG_EXPECTATIONS',JSON.stringify({checked,expected,missing,dbOnly,cleanupOnly,geometryInconsistent,sectionRendererAware:true}));
 console.log('CATALOG_SLOT_BREAKDOWN',JSON.stringify(byCode));
 assert.equal(checked,expectedCatalogRows);assert.ok(checked>=13022);
});

test('independent original BW geometry scanner verifies all new converted body coordinates',()=>{
 for(const spec of json(base+'bw-source-drawing-specs.json')){
  const raw=read('docs/Pipedata/Database/Ftbw/'+spec.source+'.dxf'),actual=read(base+'symbols/'+spec.code+'.svg');
  const src=sourceBody(raw),body=actual.match(/<g data-source-body="true">([\s\S]*?)<\/g>/)[1];
  const emitted=[...body.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)].map(m=>m.slice(1).map(Number));
  assert.equal(emitted.length,src.length,spec.code);
  for(let i=0;i<src.length;i++)for(let k=0;k<4;k++)assert.ok(Math.abs(emitted[i][k]-src[i][k]*(k%2?-1:1))<=.000006,spec.code+' line '+i);
 }
});

test('remaining fittings CF01: all 688 exact source routes and incompatible connection rejection',()=>{
 const codes={SWAGE_NIPPLE:'FswaReference',NIPPLE:'Fswa3',SQUARE_HEAD_PLUG:'Ftsc9',HEX_HEAD_PLUG:'Ftsc10',ROUND_HEAD_PLUG:'Ftsc11',HEX_HEAD_BUSHING:'Ftsc12',FLUSH_BUSHING:'Ftsc13'};
 const fitting=rows(catalog.families.find(f=>f.family==='FITTING')).filter(r=>Object.hasOwn(codes,r.subtype));
 assert.equal(fitting.length,688);
 for(const row of fitting){
  const symbol=selectDxfSymbol(manifest,row);assert.equal(symbol?.sourceCode,codes[row.subtype],row.id);
  assert.equal(selectDxfSymbol(manifest,{...row,endType:'SOCKET_WELD'}),null,row.id);
  assert.equal(symbol.referenceOnly,['NIPPLE','SWAGE_NIPPLE','FLUSH_BUSHING'].includes(row.subtype));
  if(symbol.referenceOnly)continue;
  for(const [label,slot] of Object.entries(json(base+'slots/'+symbol.sourceCode+'.json').slots)){
   const key=slot.preferredValueKeys[0], raw=key.split('.').reduce((v,k)=>v?.[k],row)?.value;
   const actual=factForSlot(factList(row),label,slot,row);
   assert.equal(actual?.value??null,raw==null?null:Math.round(raw*1000)/1000,row.id+' '+key);
   if(actual)assert.equal(actual.path,key);
  }
 }
});
test('remaining fittings CF02: reference drawings never select a construction or bind invented lengths',()=>{
 const fitting=rows(catalog.families.find(f=>f.family==='FITTING'));
 for(const row of fitting.filter(r=>['NIPPLE','SWAGE_NIPPLE','FLUSH_BUSHING'].includes(r.subtype))){
  const symbol=selectDxfSymbol(manifest,row);assert.equal(symbol.referenceOnly,true);
  const model=buildDimensionCalloutDiagnosticModel(row,symbol,[],{slotPopulation:{slots:[]}});
  assert.equal(model.mappedFactCount,0);assert.ok(model.warnings.includes(symbol.referenceReason));
  assert.equal(row.dimensions.smallEndOdMm?.basis==='INFERRED',false);
  if(row.subtype==='NIPPLE')assert.equal(row.weights.weightKg,undefined);
 }
});
test('original reference and fitting CF03 and GF02: regenerate original sheets and verify independent source line coordinates',()=>{
 for(const spec of json(base+'fitting-source-specs.json')){
  const raw=spec.sources.map(p=>read('docs/Pipedata/Database/'+p+'.dxf'));
  const actual=read(base+'symbols/'+spec.code+'.svg'), regenerated=convertFittingSource(spec,raw);
  assert.equal(actual,regenerated.svg);
  if(!spec.referenceOnly)assert.deepEqual(json(base+'slots/'+spec.code+'.json'),regenerated.binding);
  const expected=raw.flatMap(sourceBody);
  const body=actual.slice(actual.indexOf('<g data-source-body="true">'),actual.indexOf('</svg>')).split('<g data-native-scaffold=')[0];
  const emitted=[...body.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)].map(m=>m.slice(1).map(Number));
  assert.equal(emitted.length,expected.length,spec.code);
  for(let i=0;i<expected.length;i++)for(let k=0;k<4;k++)assert.ok(Math.abs(emitted[i][k]-expected[i][k]*(k%2?-1:1))<=.000006,spec.code+' line '+i);
  const circles=[...body.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)].map(m=>m.slice(1).map(Number));
  const source=raw.flatMap(sourceCircles);
  assert.equal(circles.length,source.length,spec.code+' circle count');
  for(let i=0;i<source.length;i++)for(const [a,b] of [[circles[i][0],source[i].cx],[circles[i][1],-source[i].cy],[circles[i][2],source[i].r]])assert.ok(Math.abs(a-b)<=.000006);
 }
});

test('R04 CF01 exact non-fitting source routes; no alternate construction is selected',()=>{
 const catalogRows=catalog.families.flatMap(rows), expected={PADDLE_BLANK:'Blnu2Blank',PADDLE_SPACER:'Blnu2Spacer',LATROLET:'Wbol3'};
 let n=0;
 for(const row of catalogRows){
  const code=expected[row.subtype]??(row.valveType==='BALL'&&row.endType==='BUTTWELD'?'Vlbw3':row.reducerType==='UNKNOWN'?'FtbwReducerReference':null);
  if(!code)continue;n++;
  const symbol=selectDxfSymbol(manifest,row);assert.equal(symbol?.sourceCode,code,row.id);assert.equal(symbol.referenceOnly,true);
  const model=buildDimensionCalloutDiagnosticModel(row,symbol,[],{slotPopulation:{slots:[]}});
  assert.equal(model.mappedFactCount,0,row.id);assert.ok(model.warnings.includes(symbol.referenceReason));
  if(row.reducerType==='UNKNOWN')assert.ok(model.warnings.some(w=>w.includes('not specified')));
 }
 assert.equal(n,354);
});
test('R04 CF02 no missing PSV or support original drawing is replaced with an unrelated native symbol',()=>{
 const catalogRows=catalog.families.flatMap(rows);
 const absent=catalogRows.filter(r=>r.valveType==='PRESSURE_SAFETY'||r.componentFamily==='SUPPORT');
 assert.equal(absent.length,40);
 for(const r of absent)assert.equal(selectDxfSymbol(manifest,r),null,r.id);
 const ball=catalogRows.find(r=>r.valveType==='BALL'&&r.endType==='BUTTWELD');
 assert.equal(selectDxfSymbol(manifest,ball)?.sourceCode,'Vlbw3');
 assert.notEqual(selectDxfSymbol(manifest,{...ball,endType:'FLANGED'})?.sourceCode,'Vlbw3');
});
