import test from 'node:test';
import assert from 'node:assert/strict';
import {handSamples,handSolution,expectedChecks} from './pipe-span-hand-fixtures.mjs';
import {analyzeSpan,inspectSpanStation} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {buildPhysicalPlot,renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
const close=(actual,expected,unit)=>{const tol=unit==='N mm'?1e-3:unit==='N'?1e-6:unit==='mm'?1e-7:1e-6;assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol+Math.abs(expected)*1e-9,`${actual} != ${expected} ${unit}`);};
for(const s of handSamples)test(s.id+' '+s.name,()=>{
  const h=handSolution(s),p=parseSpanProject(JSON.stringify(createSpanProject(s.input,s.assets,{name:s.id}))),a=analyzeSpan(p.input,p.assets);
  assert.equal(a.result.status,'CALCULATED',a.warnings.join('; '));
  if(s.id==='HC01'){assert.equal(s.assets.pipeRows.length,1);assert.equal(a.basis.row.thicknessMm,10.31);assert.equal(a.basis.row.odMm,323.8);}
  const plot=buildPhysicalPlot(a.model,a.result),actual=[a.result.totalForceN,...a.supports.map(x=>x.reactionN)];
  for(const k of ['shearN','momentNmm','displacementMm','stressMPa'])for(const side of ['min','max'])actual.push(plot.extremes[k][side][k]);
  const checks=expectedChecks(s).map((c,i)=>({...c,actual:actual[i],error:actual[i]-c.expected}));
  for(const c of checks)close(c.actual,c.expected,c.unit);
  for(const z of a.model.sections){const hand=s.parts.find(x=>(z.startMm+z.endMm)/2>=x.start&&(z.startMm+z.endMm)/2<x.end).s;
    close(z.weightNPerM,hand.w,'N');close(z.effectiveWallMm,hand.te,'mm');close(z.sectionModulusMm3,hand.Z,'mm3');close(z.EI_Nmm2,hand.EI,'N mm');}
  const mid=inspectSpanStation(a,h.mid.x)[0];close(mid.displacementMm,h.mid.d,'mm');close(mid.momentNmm,h.mid.M,'N mm');
  close(a.result.forceResidualN,0,'N');close(a.result.unresolvedMomentNmm,0,'N mm');
  const svg=renderPhysicalBeamSvg(a.model,a.result);
  assert.doesNotMatch(svg,/NaN|Infinity/);
  for(const k of ['shearN','momentNmm','displacementMm','stressMPa'])assert.match(svg,new RegExp('data-series="'+k+'"'));
  console.log('HAND_PROOF '+JSON.stringify({id:s.id,checks,mid:{chainageMm:h.mid.x,expected:h.mid.d,actual:mid.displacementMm},residuals:[a.result.forceResidualN,a.result.unresolvedMomentNmm]}));
});
test('hand proof critical falsifiers: conflicting source, lost effective wall and missing mass are not silently calculated',()=>{
  const s=handSamples[0],row=s.assets.pipeRows[0];
  assert.equal(analyzeSpan(s.input,{pipeRows:[row,{...row,wallMm:9.53}]}).result.status,'UNDEFINED');
  assert.equal(analyzeSpan({...s.input,corrosionMm:10},s.assets).result.status,'UNDEFINED');
  const v=handSamples[2];assert.equal(analyzeSpan({...v.input,componentLoads:[{...v.input.componentLoads[0],massKg:null}]}).result.status,'UNDEFINED');
});
test('hand proof general falsifiers: missing valve weight and wrong diameter cannot match independent reference',()=>{
  const s=handSamples[2],a=analyzeSpan({...s.input,componentLoads:[]}),h=handSolution(s);
  assert.ok(Math.abs(a.result.totalForceN-h.total)>1900);
  const v=handSamples[4],b=analyzeSpan({...v.input,sectionOverrides:[]}),r=handSolution(v);
  assert.ok(Math.abs(b.result.totalForceN-r.total)>1000);
  assert.ok(Math.abs(buildPhysicalPlot(b.model,b.result).extremes.stressMPa.max.stressMPa-r.extrema.stress.max)>1);
});
