import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spanSummary,spanViewState} from '../pipetools/js/pipeSpan/workstationLayout.js';
import {renderSpanWorkbench} from '../pipetools/js/pipeSpan/workbenchView.js';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const run=s=>analyzeSpan(s.input,s.assets);
test('workstation summary: benchmark stress, longest support bay and warning derived from actual solution',()=>{
  const a=run(handSamples[2]),b=spanSummary(a);
  assert.equal(b.longest,6);assert.ok(Math.abs(b.stress-22.7133837748054)<1e-8);assert.ok(Math.abs(b.deflection-3.66681753630855)<1e-8);assert.equal(b.exceed,false);
  const c=spanSummary(run(handSamples[4]));assert.ok(c.exceed);assert.ok(c.stress>40);assert.ok(c.deflection>10);assert.equal(c.alerts.some(x=>x.startsWith('Legacy span coefficients')),false);
});
test('critical falsifier: invalid actual beam cannot be shown as calculated or zero response',()=>{
  const s=handSamples[0],a=analyzeSpan({...s.input,continuousSpansCsv:'6,-2'},s.assets),p=spanSummary(a);
  assert.equal(p.calculated,false);assert.equal(p.stress,null);assert.equal(p.deflection,null);assert.ok(p.alerts.length);
  assert.doesNotMatch(renderPhysicalBeamSvg(a.model,a.result),/data-series=/);
});
test('critical falsifier: view state isolated from engineering/project state',()=>{
  const a={spanInput:{continuousSpansCsv:'6'}},b={spanInput:{continuousSpansCsv:'4'}};
  const v=spanViewState(a);v.editor='loads';v.diagram='stressMPa';assert.equal(spanViewState(a),v);assert.equal(spanViewState(b).editor,'pipe');assert.equal(Object.hasOwn(a.spanInput,'editor'),false);
});
const validationDir='pipetools/data/validation/';
const readRecord=()=>JSON.parse(readFileSync(validationDir+'pipe-span-proof.json','utf8'));
const readArchive=()=>readFileSync(validationDir+'pipe-span-proof.zip');
function readStoredEntries(zip){
 const entries=new Map();let p=0;
 while(p+30<=zip.length&&zip.readUInt32LE(p)===0x04034b50){
  assert.equal(zip.readUInt16LE(p+8),0);const n=zip.readUInt16LE(p+26),x=zip.readUInt16LE(p+28),size=zip.readUInt32LE(p+18),name=zip.subarray(p+30,p+30+n).toString('utf8'),start=p+30+n+x;
  assert.ok(start+size<=zip.length&&!entries.has(name));entries.set(name,zip.subarray(start,start+size));p=start+size;
 }
 assert.equal(zip.readUInt32LE(p),0x02014b50);return entries;
}
test('CF validation download is local, revision-bound and matches active manifest',()=>{
 const h=renderSpanWorkbench({spanInput:{gravityCase:'OPERATING'}});
 const archiveUrl=h.match(/id="span-validation-download" href="([^"]+)" download=/)?.[1];
 const recordUrl=h.match(/href="([^"]+)"[^>]*id="span-validation-view"/)?.[1];
 assert.equal(archiveUrl,new URL('../pipetools/data/validation/pipe-span-proof.zip',import.meta.url).href);
 assert.equal(recordUrl,new URL('../pipetools/data/validation/pipe-span-record.html',import.meta.url).href);
 assert.doesNotMatch(h,/actions\/runs/);assert.doesNotMatch(h,/1b9d5773/);
 const zip=readArchive(),meta=readRecord();assert.equal(createHash('sha256').update(zip).digest('hex'),meta.archiveSha256);assert.equal(zip.length,meta.archiveBytes);
 assert.match(meta.testedCommit,/^[a-f0-9]{40}$/);assert.match(meta.releasedCommit,/^[a-f0-9]{40}$/);assert.equal(meta.schema,'pipetools.pipe-span.validation/v2');
 const entries=readStoredEntries(zip),inside=JSON.parse(entries.get('validation-record.json'));const {archiveSha256,archiveBytes,archiveEntries,...expected}=meta;
 assert.deepEqual(inside,expected);assert.deepEqual([...entries.keys()],archiveEntries);
 // The immutable engineering archive retains its exact historical provenance.
 // The public record intentionally removes only the registered repository links.
 let expectedPublic=entries.get('validation-record.html').toString();
 for(const [label,url] of Object.entries(meta.sources)){
  const anchor='<a href="'+url+'">'+label+'</a>';
  assert.equal(expectedPublic.split(anchor).length,2,'Exactly one archived provenance anchor: '+label);
  expectedPublic=expectedPublic.replace(anchor,'<span>'+label+' (archived provenance)</span>');
 }
 // The public view adds navigation to the same immutable local ZIP and metadata.
 const header='<h1>Pipe Span · engineering validation record</h1>';
 const navigation='<p><a href="./pipe-span-proof.zip" download>Download original evidence ZIP</a> · <a href="./pipe-span-proof.json">View validation metadata</a></p>';
 assert.equal(expectedPublic.split(header).length,2,'One archived record heading');
 expectedPublic=expectedPublic.replace(header,header+navigation);
 const publicRecord=readFileSync(validationDir+'pipe-span-record.html','utf8');
 assert.equal(publicRecord,expectedPublic,'Public record differs only in registered provenance links');
 assert.doesNotMatch(publicRecord,/href=["']https?:\/\/github\.com\//i);
});
test('CF record contains actual numerical rows and native results, not unsupported counters',()=>{
 const meta=readRecord(),e=readStoredEntries(readArchive()),native=JSON.parse(e.get('native-proof.json')),browser=JSON.parse(e.get('browser-proof.json'));
 for(const [rows,n] of [[native.HAND_PROOF,meta.numericChecks],[browser.BROWSER_HAND_PROOF,meta.browserNumericChecks]]){
  assert.equal(rows.length,meta.samples);assert.equal(rows.reduce((a,b)=>a+b.checks.length,0),n);
  for(const s of rows)for(const c of s.checks){const tol=c.unit==='N mm'?1e-3:c.unit==='N'?1e-6:c.unit==='mm'?1e-7:1e-6;assert.ok(Number.isFinite(c.actual)&&Math.abs(c.actual-c.expected)<=tol+Math.abs(c.expected)*1e-9);assert.ok(Math.abs(c.error-(c.actual-c.expected))<=1e-12);}
 }
 const tests=e.get('native-test-results.txt').toString().trim().split('\n');assert.equal(tests.length,meta.nativeTests);assert.equal(tests.filter(x=>/^ok \d+ - /.test(x)).length,meta.nativePassed);
 assert.equal(e.get('hand-comparisons.csv').toString().trim().split(/\r?\n/).length,1+meta.numericChecks+meta.browserNumericChecks);
 assert.deepEqual(browser.STATION_OWNER_BROWSER_PROOF[0].widths,meta.viewports);
 assert.equal(browser.STUDY_WORKER_BROWSER_PROOF[0].proof.reduce((a,b)=>a+b.cases,0),meta.workerCaseEvaluations);
 assert.equal(meta.criticalFalsifiers+meta.generalFalsifiers,meta.falsifiers);
});
test('CF historical archive is immutable and is not the active record',()=>{
 const meta=readRecord(),old=readFileSync(validationDir+meta.historical.archive),prior=JSON.parse(readFileSync(validationDir+'pipe-span-proof-legacy-1b9d5773.json','utf8'));
 assert.equal(createHash('sha256').update(old).digest('hex'),meta.historical.sha256);assert.notEqual(meta.archiveSha256,meta.historical.sha256);assert.equal(prior.testedCommit,meta.historical.testedCommit);assert.equal(prior.nativeTests,meta.historical.nativeTests);
});
test('general falsifier: all four diagram groups preserve signed exact series and full extent',()=>{
  for(const s of handSamples){const a=run(s),svg=renderPhysicalBeamSvg(a.model,a.result);assert.match(svg,/data-full-height="790"/);
  for(const k of ['shearN','momentNmm','displacementMm','stressMPa']){assert.match(svg,new RegExp('data-diagram-panel="'+k+'"'));assert.match(svg,new RegExp('data-extreme="max" data-series="'+k+'"'));}}
});
test('general falsifier: archived validation is not treated as current project certification',()=>{
  const h=renderSpanWorkbench({spanProjectMetadata:{name:'<img src=x>'},spanInput:{gravityCase:'EMPTY'}});
  assert.doesNotMatch(h,/<img src=x>/);assert.match(h,/Original released-revision engineering evidence/);assert.match(h,/id="span-validation-download"/);assert.match(readRecord().scope,/not project certification/);assert.match(h,/EMPTY<\/option>/);
});

test('critical: sizing keeps only its reference sketch and analysis owns actual drawing',async()=>{
  const {renderSpanLayout}=await import('../pipetools/js/pipeSpan/workstationLayout.js');
  const a=run(handSamples[0]);
  const h=renderSpanLayout({state:{},input:a.basis.input,result:a.basis,analysis:a,regions:{drawing:'<svg data-physical></svg>',notes:'',sections:'',supportsEditor:'',loads:'',stiffness:'',reactions:'',sectionResults:'',componentResults:'',stressResults:'',bearing:''},toolbar:'',pipe:'',advanced:'',sizingCards:'',sizingResults:'',sketch:'<svg data-reference></svg>',detail:'',trace:'',handoff:''});
  const sizing=h.split('id="span-mode-sizing"')[1].split('id="span-mode-analysis"')[0];
  assert.match(sizing,/data-reference/);assert.doesNotMatch(sizing,/data-physical|data-span-live-drawing/);
  assert.match(h.split('id="span-mode-analysis"')[1],/data-physical/);
  assert.equal((h.match(/data-physical/g)??[]).length,1);
});
test('critical: custom operating service stays custom in reference drawing',async()=>{
  const {extractSpanDrawingModel}=await import('../pipetools/js/svg/pipeSpanDraftingSpecs.js');
  const result={input:{service:'CUSTOM',gravityCase:'OPERATING'},row:{odMm:200,thicknessMm:10}};
  assert.equal(extractSpanDrawingModel(result).service,'CUSTOM');
  assert.equal(extractSpanDrawingModel({...result,input:{...result.input,gravityCase:'HYDROTEST'}}).service,'HYDROTEST');
  assert.equal(extractSpanDrawingModel({...result,input:{...result.input,gravityCase:'EMPTY'}}).service,'EMPTY');
});
test('critical: reaction focus resolves the matching reaction cell, not local bearing',async()=>{
  const {resolveDrawingFocus}=await import('../pipetools/js/pipeSpan/drawingSelection.js');
  const model=run(handSamples[0]).model;
  const id=model.supports[1].siteId;
  assert.deepEqual(resolveDrawingFocus({spanTarget:'reaction',siteId:id},model),{result:'reactions',support:id,selector:'[data-span-reaction-index="1"]'});
  assert.equal(resolveDrawingFocus({spanTarget:'support',siteId:id},model).editor,'supports');
});
