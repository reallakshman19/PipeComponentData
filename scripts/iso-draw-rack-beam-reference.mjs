/** Fixed–fixed rack span under dry self-weight, with independent beam equations. */
import { buildIsoDocFromRackProject } from '../src/iso3d/isoRackImporter.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';

const reference = 'https://webstructural.com/beam-deflection-formulas.html';
const span = 6000, elevation = 4600, od = 114.3, wall = 6.02;
const density = 7850, gravity = 9.80665;
const modulus = 29.5e6 * 0.006894757293168361;
const area = Math.PI * (od ** 2 - (od - 2 * wall) ** 2) / 4;
const inertia = Math.PI * (od ** 4 - (od - 2 * wall) ** 4) / 64;
const q = area * density * gravity / 1e9;
const expected = {
  midspanDzMm: -q * span ** 4 / (384 * modulus * inertia),
  leftFzN: q * span / 2,
  rightFzN: q * span / 2,
};
// Allow 0.5% displacement for the Euler–Bernoulli idealization and 0.1% for load balance.
const tolerances = {midspanDzMm:0.005,leftFzN:0.001,rightFzN:0.001};
const line = {
  id:'Reference span', sizeNps:4, schedule:'40', material:'A106-B', tOperate:70, tInstall:70,
  densityKgM3:density, fluidDensityKgM3:0,
  physicalRoute:{
    lengthUnit:'mm',
    nodes:[
      {id:'left',pos:[0,0,elevation],restraint:'ANCHOR'},
      {id:'mid',pos:[span/2,0,elevation]},
      {id:'right',pos:[span,0,elevation],restraint:'ANCHOR'},
    ],
    segments:[{startNodeId:'left',endNodeId:'mid'},{startNodeId:'mid',endNodeId:'right'}],
  },
};
const doc = buildIsoDocFromRackProject({lines:[line]},line.id,{
  pipeRows:[{id:'Reference annulus',nps:'4',schedule:'40',odMm:od,wallMm:wall}],
});
const out = runIsoSolver(doc,'spatial-frame-3d',{accelerationMmS2:[0,0,-gravity*1000]});
const result = projectIsoSolveResult(out);
const actual = {
  midspanDzMm:result.nodeDisplacements?.N2?.[2],
  leftFzN:result.nodeReactions?.N1?.[2],
  rightFzN:result.nodeReactions?.N3?.[2],
};
const comparisons = Object.entries(expected).map(([key,value])=>{
  const error=Math.abs(actual[key]-value)/Math.abs(value);
  return {quantity:key,expected:value,actual:actual[key],relativeError:error,tolerance:tolerances[key],pass:error<=tolerances[key]};
});
console.log(JSON.stringify({reference,case:'Dry self-weight, global -Z, support reaction on pipe',span,od,wall,density,gravity,modulus,q,solverStatus:out.status,comparisons,warnings:out.warnings},null,2));
if(!out.ok||comparisons.some(x=>!x.pass)) process.exitCode=1;
