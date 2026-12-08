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
test('critical falsifier: proof icon links durable current archive with immutable original artifact, not an expiring run URL',()=>{
  const h=renderSpanWorkbench({spanInput:{gravityCase:'OPERATING'}});
  assert.match(h,/id="span-validation-download" href="\.\/data\/validation\/pipe-span-fit-proof\.zip" download=/);
  assert.doesNotMatch(h,/actions\/runs/);
  const fit=JSON.parse(readFileSync('pipetools/data/validation/pipe-span-fit-proof.json','utf8')),bytes=readFileSync('pipetools/data/validation/pipe-span-fit-proof.zip');
  assert.equal(fit.testedCommit,'a13548e829a8a34fa8142bf4f68bd90c80eee831');assert.equal(fit.nativeTests,213);assert.equal(fit.representativeBenchmarks,15);assert.equal(fit.gravityComparisons,56);assert.equal(fit.members,72);assert.equal(bytes.length,fit.archiveBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),'7d49ee67fc631b877931807da85bd82c48897984a8dd7be0ccdd17d05739fd40');assert.equal(fit.archiveSha256,'7d49ee67fc631b877931807da85bd82c48897984a8dd7be0ccdd17d05739fd40');
  const zip=readFileSync('pipetools/data/validation/pipe-span-proof.zip');assert.equal(fit.legacyArchiveSha256,createHash('sha256').update(zip).digest('hex'));
  assert.equal(createHash('sha256').update(zip).digest('hex'),'ce862d03fbf2a47dccf03f1e3d61c214784c31f74c282db6004f80d563d8efb3');
  const meta=JSON.parse(readFileSync('pipetools/data/validation/pipe-span-proof.json','utf8'));
  assert.equal(meta.samples,5);assert.equal(meta.numericChecks,56);assert.equal(meta.testedCommit,'1b9d57736e4d6b84a80a0859ba1b87d51117fefc');
});
test('general falsifier: all four diagram groups preserve signed exact series and full extent',()=>{
  for(const s of handSamples){const a=run(s),svg=renderPhysicalBeamSvg(a.model,a.result);assert.match(svg,/data-full-height="790"/);
  for(const k of ['shearN','momentNmm','displacementMm','stressMPa']){assert.match(svg,new RegExp('data-diagram-panel="'+k+'"'));assert.match(svg,new RegExp('data-extreme="max" data-series="'+k+'"'));}}
});
test('general falsifier: archived validation is not treated as current project certification',()=>{
  const h=renderSpanWorkbench({spanProjectMetadata:{name:'<img src=x>'},spanInput:{gravityCase:'EMPTY'}});
  assert.doesNotMatch(h,/<img src=x>/);assert.match(h,/tested revision a13548e8/);assert.match(h,/EMPTY<\/option>/);
});
