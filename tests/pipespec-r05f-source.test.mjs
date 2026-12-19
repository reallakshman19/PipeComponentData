import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {reviewEngineeringData} from '../pipetools/js/db/engineeringDataReview.js';
import {activeFaceToFaceFact} from '../pipetools/js/dimensionDisplay.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const index=json('pipetools/data/db-index.json');
const rows=family=>canonicalCatalogRows(index.families.find(f=>f.family===family).repositoryPaths.flatMap(p=>json(p).rows));
const csv=p=>read(p).trim().split(/\r?\n/).map(l=>splitCsvLine(l).map(x=>x.trim()));
test('CF1: all 302 real ball valves preserve separate long/short alternatives; eight short-only BW rows no longer misclassified',()=>{
 const ball=rows('VALVE').filter(r=>r.valveType==='BALL');assert.equal(ball.length,302);
 let bwShortOnly=0,pattern=0,missing=0;
 for(const raw of ball){
  const r=normalizePipeSpecRow(raw),review=reviewEngineeringData(r),d=r.dimensions;
  const key=r.endType==='BUTTWELD'?'shortPatternBwMm':r.facing==='RTJ'?'shortPatternRtjMm':'shortPatternRfMm';
  const long=activeFaceToFaceFact(r),hasShort=d[key]?.value>0;
  if(r.endType==='BUTTWELD'&&!long&&hasShort){bwShortOnly++;assert.ok(!review.findings.some(f=>f.code==='ACTIVE_LENGTH_UNAVAILABLE'));assert.ok(review.findings.some(f=>f.code==='PATTERN_UNSELECTED'));}
  if(long?.rawValue>0||hasShort){pattern++;assert.ok(review.findings.some(f=>f.code==='PATTERN_UNSELECTED'));}
  else{missing++;assert.ok(review.findings.some(f=>f.code==='ACTIVE_LENGTH_UNAVAILABLE'));}
 }
 assert.equal(bwShortOnly,8);
 console.log('R05F_PATTERNS',JSON.stringify({rows:ball.length,bwShortOnly,pattern,missing}));
});
test('CF2: source issue markers and original zero-mass alternatives remain traceable, no invented recovery',()=>{
 const issueCounts={};
 for(const family of index.families)for(const r of rows(family.family).filter(r=>!r.sourceSeries))for(const f of Object.values({...r.dimensions,...r.weights,...r.dimensionValues,...r.bolting}))if(f?.sourceIssue)issueCounts[f.sourceIssue]=(issueCounts[f.sourceIssue]??0)+1;
 assert.equal(Object.values(issueCounts).reduce((a,b)=>a+b,0),1311);assert.equal(issueCounts.LIGHTER_THAN_BUTT_WELD,2);
 const M=csv('docs/Pipedata/Database/Fswa/Fswa1_Metric.csv'),A=csv('docs/Pipedata/Database/Fswa/Fswa1_USCust.csv'),map=new Map(A.slice(2).map(r=>[r.slice(0,4).join('|'),r]));
 const swage=rows('FITTING').filter(r=>r.subtype==='SWAGE_NIPPLE');let missing=0,candidates=0,paired=0,unmatched=0;
 for(const r of swage){
  const m=M[r.sourceRowNumber-1],a=map.get(m.slice(0,4).join('|'));
  if(!a){assert.deepEqual(m.slice(0,4),['6','150','5','125']);const conflict=A.find(x=>x[0]===m[0]&&x[2]===m[2]);assert.deepEqual(conflict.slice(0,4),['6','200','5','125']);assert.ok(r.weights.weightKg.value>0);unmatched++;continue;}
  const k={40:15,80:16,160:17,XXS:18}[r.schedule];assert.ok(k);
  if(r.weights.weightKg.value==null){missing++;if(Number(a[k])>0)candidates++;}
  else if(Number(m[k])>0&&Number(a[k])>0)paired++;
 }
 assert.equal(missing,290);assert.equal(candidates,0);assert.equal(paired,214);assert.equal(unmatched,4);
 for(const cl of ['3000','6000']){
  const path='docs/Pipedata/Database/Ftsc/Ftsc9_Threaded_Square_Head_Plug_'+cl;
  const m=csv(path+'_Millimetres.csv'),a=csv(path+'_Inches.csv');
  assert.deepEqual(m[2].slice(0,2),a[2].slice(0,2));assert.equal(m[2][5],'0');assert.equal(a[2][5],'0');
 }
 console.log('R05F_ISSUES',JSON.stringify({issueCounts,swageMissing:missing,alternateRecovery:candidates,paired,unmatched}));
});
test('CF3: 26 formerly READY reducer records with projected source issues now disclose PARTIAL without rewriting source facts',()=>{
 let changed=0;
 for(const r of rows('REDUCER')){
  const before=JSON.stringify(r),n=normalizePipeSpecRow(r);
  if(r.dataStatus==='READY'&&n.dimensions?.smallEndOdMm?.sourceIssue&&r.reducerType!=='UNKNOWN'){
   changed++;assert.equal(n.dataStatus,'PARTIAL');assert.equal(n.sourceDataStatus,'READY');
  }
  assert.equal(JSON.stringify(r),before);assert.equal(n.id,r.id);
 }
 assert.equal(changed,26);console.log('R05F_REDUCER_READINESS',JSON.stringify({changed}));
});
test('GF1: review all real valves using the runtime applicability logic, no alternate promotion',()=>{
 const valves=rows('VALVE');assert.equal(valves.length,1789);const counts={};
 for(const r of valves){const before=JSON.stringify(r),review=reviewEngineeringData(normalizePipeSpecRow(r));for(const f of review.findings)counts[f.code]=(counts[f.code]??0)+1;assert.equal(JSON.stringify(r),before);}
 console.log('R05F_VALVE_REVIEW',JSON.stringify(counts));
});
