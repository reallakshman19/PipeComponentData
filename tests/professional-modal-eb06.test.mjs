import test from 'node:test';
import assert from 'node:assert/strict';
import {modalCases,modalPairs,modalHand,handShape} from '../src/validation/professionalModalReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {calculationTraceTables} from '../pipetools/js/network3d/calculationTraceView.js';
import {staticFrameMap} from '../pipetools/js/network3d/staticLoads.js';
const near=(a,b,rel=1e-6)=>Number.isFinite(a)&&Math.abs(a-b)<=rel*Math.max(1,Math.abs(b));
test('EB06 independent analytical roots and seven falsifiers',()=>{
 const input=modalCases[0].input,h=modalHand(input),m=p=>modalHand({...input,...p});
 assert.ok(near(m({E:400000}).frequencies[0]/h.frequencies[0],Math.SQRT2));
 assert.ok(near(m({L:4000}).frequencies[0]/h.frequencies[0],.25));
 assert.ok(m({tipKg:40}).frequencies.every((v,i)=>v<h.frequencies[i]));
 assert.ok(near(m({rho:15700}).frequencies[0]/h.frequencies[0],1/Math.SQRT2));
 const t=m({t:8});assert.ok(near(t.frequencies[0]/h.frequencies[0],Math.sqrt((t.I/t.A)/(h.I/h.A))));
 assert.ok(h.roots.every((v,i)=>near(v,[1.8751040687,4.694091133,7.854757438][i])));
 assert.ok(near(handShape(h.roots[0],0),0)&&near(m({tipKg:40}).totalMass-h.mass,40));
});
test('EB06 actual sparse frame: mass, section, bending pairs, trace and eigenpair energy',()=>{
 const evidence=[];
 for(const b of modalCases){
  const result=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.settings)),modal=result.results?.modal,rows=modalPairs(b,result);
  const member=result.results?.elementResults?.P0;
  const section=[['A',member?.areaMm2,b.hand.A],['I',member?.inertiaMm4,b.hand.I],['EI',member?.EIy,b.hand.EI],['mass',result.results?.totalMassKg,b.hand.totalMass]].map(([key,actual,expected])=>({key,actual,expected,passed:near(actual,expected)}));
  const energy=(modal?.modes??[]).map(m=>({mode:m.mode,lambda:m.eigenvalue,rayleigh:m.rayleighEigenvalue,passed:near(m.rayleighEigenvalue,m.eigenvalue,1e-6)&&m.quadratic?.mass>0}));
  const frames=staticFrameMap('modal-frame-3d',result),tables=calculationTraceTables(Object.fromEntries(Object.entries(frames).map(([id,frame])=>[id,{frame}]))),trace=['calc-section','calc-section-detail','calc-physical-mass','calc-modal-basis','calc-modal-eigen','frame-modal-shape'].map(id=>({id,count:tables.find(t=>t.id===id)?.rows.length??0}));
  evidence.push({id:b.id,status:modal?.status,rows,section,energy,trace});
 }
 console.log('EB06_MODAL '+JSON.stringify(evidence));
 assert.ok(evidence.every(e=>e.rows.length===3&&e.rows.every(r=>r.passed)&&e.section.every(r=>r.passed)&&e.energy.length>=6&&e.energy.every(r=>r.passed)&&e.trace.every(r=>r.count>0)));
});
