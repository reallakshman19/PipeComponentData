import {solveSpanFrequency} from './spanFrequency.js';
// Separate discretization comparison from algebraic residual, retaining results.
export function analyzeModalConvergence(model,result,mesh,tolerancePct){
 const selected=solveSpanFrequency(model,result,mesh);
 if(selected.status!=='CALCULATED')return {...selected,convergence:{status:'UNAVAILABLE',comparisons:[]}};
 const comparisonMesh=mesh<80?Math.min(80,mesh*2):Math.max(2,Math.floor(mesh/2));
 const comparison=solveSpanFrequency(model,result,comparisonMesh);
 const comparisons=selected.modes.map(m=>{
   const other=comparison.modes.find(x=>x.mode===m.mode);
   return {mode:m.mode,selectedHz:m.frequencyHz,comparisonHz:other?.frequencyHz??null,
     changePct:other?100*Math.abs(m.frequencyHz-other.frequencyHz)/Math.max(m.frequencyHz,other.frequencyHz):null};
 });
 const valid=comparisons.every(c=>Number.isFinite(c.changePct));
 const maxChangePct=valid?Math.max(...comparisons.map(c=>c.changePct)):null;
 const tolerance=Number.isFinite(tolerancePct)&&tolerancePct>0?tolerancePct:null;
 const status=!valid?'UNAVAILABLE':tolerance===null?'COMPARED':maxChangePct<=tolerance?'WITHIN_TARGET':'REFINE_RECOMMENDED';
 const warnings=[...selected.warnings];
 if(!valid)warnings.push('Modal mesh comparison incomplete; selected-mesh results retained.');
 if(status==='REFINE_RECOMMENDED')warnings.push('Modal mesh comparison exceeds the selected advisory target; refine mesh and review mode shapes.');
 return {...selected,warnings,convergence:{status,selectedMesh:mesh,comparisonMesh,maxChangePct,tolerancePct:tolerance,comparisons}};
}
