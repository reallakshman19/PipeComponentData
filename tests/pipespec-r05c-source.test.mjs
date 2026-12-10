import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {auditAlternateValveTables} from '../src/db/valveAlternateUnitAudit.js';
import {valveSourceReviewEntries,valveSourceReview} from '../pipetools/js/valveSourceReview.js';
import {paddleReferenceFacts} from '../pipetools/js/svg/paddleReferenceDimensions.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {buildDimensionCalloutDiagnosticModel} from '../pipetools/js/svg/dimensionCalloutDiagnostics.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const parse=p=>read(p).replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>splitCsvLine(l).map(x=>x.trim()));
const audit=auditAlternateValveTables(json('data/audit/pipespec-source-path-inventory.json'),read);
const valves=json('data/normalized/valves.json').rows;
const paddles=json('data/normalized/lineblanks-paddle-expanded.json').rows;
test('CF1 all 17 unresolved alternate values have exact source lineage and never change active specs',()=>{
 const candidates=audit.entries.flatMap(e=>e.candidates.map(c=>({...c,path:e.path}))).filter(c=>/VLV1_Imperial_/.test(c.path));
 assert.equal(candidates.length,17);
 let n=0;
 for(const e of valveSourceReviewEntries){
  const r=valves.find(x=>x.id===e.id);assert.ok(r,e.id);
  const row=normalizePipeSpecRow(r);assert.deepEqual(valveSourceReview(row),e);
  const m=parse(e.metricSource),a=parse(e.alternateSource);
  assert.deepEqual(m[e.metricRow-1].slice(0,2),[e.nps,e.dn]);
  assert.deepEqual(a[e.alternateRow-1].slice(0,2),[e.nps,e.dn]);
  const model=buildDimensionCalloutDiagnosticModel(row,{referenceOnly:true});
  assert.deepEqual(model.alternateSourceReview,e);assert.equal(valveSourceReview({...row,sourceRowNumber:999}),null);
  for(const f of e.fields){
   assert.equal(a[1][f.column-1],f.header);assert.equal(a[e.alternateRow-1][f.column-1],f.raw);
   assert.equal(m[e.metricRow-1][f.column-1],f.metricCell);
   assert.ok(candidates.some(c=>c.path===e.alternateSource&&c.alternateLine===e.alternateRow&&c.alternateColumn===f.column&&c.alternateCell===f.raw));
   assert.ok(!model.shown.some(x=>x.path.startsWith('alternateSourceReview')));
   n++;
  }
 }
 assert.equal(n,17);
});
test('CF2 all 52 alternate-only rows have no positive engineering payload; retain identity/header conflicts',()=>{
 const unmatched=audit.entries.flatMap(e=>e.alternateOnly.map(key=>({path:e.path,metricPath:e.metricPath,key})));
 assert.equal(unmatched.length,52);
 const evidence=unmatched.map(e=>{
  const rows=parse(e.path),r=rows.find(c=>c[0]+'|'+c[1]===e.key);
  assert.ok(r,e.key);assert.ok(r.slice(2).every(c=>!(/^\d+(?:\.\d+)?$/.test(c)&&Number(c)>0)),e.path+' '+e.key);
  return {...e,disposition:'NO_POSITIVE_ENGINEERING_DATA',metricHeader:parse(e.metricPath)[1].slice(0,2),alternateHeader:rows[1].slice(0,2)};
 });
 const search=read('docs/Pipedata/Database/Gensets/SearchFile.csv');
 assert.match(search,/Vlfl1,Flanged Gate Valve/);assert.match(search,/Vlfl2,Flanged Globe Valve/);
 assert.match(parse('docs/Pipedata/Database/Vlfl/VLV1400.csv')[1][0],/Globe/);
 assert.match(parse('docs/Pipedata/Database/Vlfl/VLV2400.csv')[1][0],/Gate/);
 console.log('R05C_ALTERNATE_DISPOSITIONS',JSON.stringify({referenceCells:17,sourceEmptyRows:evidence.length,paths:[...new Set(evidence.map(e=>e.path))]}));
 if(process.env.PIPESPEC_TEST_DIR){mkdirSync(process.env.PIPESPEC_TEST_DIR,{recursive:true});writeFileSync(process.env.PIPESPEC_TEST_DIR+'/r05c-alternate-dispositions.json',JSON.stringify({referenceCells:valveSourceReviewEntries,unmatched:evidence},null,2));}
});
test('CF3 all 220 paddle rows match original source facts; solid blank never receives opening reference',()=>{
 assert.equal(paddles.length,220);let width=0,thickness=0,opening=0;
 for(const r of paddles){
  const code=r.subtype==='PADDLE_BLANK'?'Blnu2Blank':'Blnu2Spacer',c=parse(r.source)[r.sourceRowNumber-1];
  const expected=[['dimensions.webWidthMm',c[5]],['dimensions.webThicknessMm',c[6]],...(code==='Blnu2Spacer'?[['dimensions.sourceOpeningReferenceMm',c[2]]]:[])].filter(([,v])=>/^\d+(?:\.\d+)?$/.test(v)&&+v>0);
  const facts=paddleReferenceFacts(r,code);
  assert.deepEqual(facts.map(f=>[f.path,f.fact.rawValue]),expected.map(([p,v])=>[p,+v]),r.id);
  assert.deepEqual(paddleReferenceFacts(r,code==='Blnu2Blank'?'Blnu2Spacer':'Blnu2Blank'),[]);
  width+=facts.filter(f=>f.slot==='Web width').length;thickness+=facts.filter(f=>f.slot==='Web thickness').length;opening+=facts.filter(f=>f.slot==='Opening reference').length;
 }
 console.log('R05C_PADDLE_FACTS',JSON.stringify({rows:220,width,thickness,opening,total:width+thickness+opening}));
});
test('GF1 actual CAD witnesses are exact original endpoints and distinct blank/spacer profiles',()=>{
 for(const r of [paddles.find(r=>r.subtype==='PADDLE_BLANK'),paddles.find(r=>r.subtype==='PADDLE_SPACER')]){
  const code=r.subtype==='PADDLE_BLANK'?'Blnu2Blank':'Blnu2Spacer',svg=read('pipetools/symbols/dxf/symbols/'+code+'.svg');
  const points=[...svg.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" stroke="#172535"/g)].flatMap(m=>[[+m[1],+m[2]],[+m[3],+m[4]]]);
  for(const f of paddleReferenceFacts(r,code))for(let i=0;i<2;i++)assert.ok(points.some(([x,y])=>Math.abs(x-f.x[i])<1e-5&&Math.abs(y-(f.ends?.[i]??-695.84142))<1e-5),f.slot+' '+code);
 }
});
