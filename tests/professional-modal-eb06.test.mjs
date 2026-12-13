import test from 'node:test';
import assert from 'node:assert/strict';
import {modalCases,modalPairs,modalHand,handShape,makeModalCase} from '../src/validation/professionalModalReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {calculationTraceTables} from '../pipetools/js/network3d/calculationTraceView.js';
import {modalPlotData,modalPlotSvg} from '../pipetools/js/network3d/modalPlotView.js';
import {editRoute,routeIssues} from '../pipetools/js/network3d/geometryEditor.js';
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

test('Modal plot projects actual endpoint vectors, never substitutes missing geometry',()=>{const b=modalCases[0],r=solveSpatialFrameKernel(b.geometry,b.settings),m=r.results.modal.modes[0],p=modalPlotData(b.geometry,m,'XZ',200);assert.equal(p.records.length,b.n);assert.equal(p.missing.length,0);assert.equal(p.records[0].ends[0].shifted[0],0);const broken={...m,shape:{...m.shape,N1:null}};assert.equal(modalPlotData(b.geometry,broken,'XZ',200).missing.length,2);assert.equal(modalPlotData(b.geometry,m,'XZ',-1),null);assert.match(modalPlotSvg(p),/data-modal-member="P0"/);assert.equal(modalPlotData(b.geometry,m,'XY',0).records.every(r=>r.ends.every(n=>n.base.join()===n.shifted.join())),true);assert.equal(modalPlotData(b.geometry,m,'XZ',200).records.at(-1).ends.at(-1).shifted[1],-200*m.shape.N4[2]);});

test('Nodal mass route edits preserve point mass ownership and actual modal response',()=>{
 const b=modalCases[0],before=structuredClone(b.geometry);const tip='N'+b.n;
 const g=editRoute(b.geometry,{kind:'node',id:tip,key:'massKg',value:40}),r=solveSpatialFrameKernel(g,b.settings);
 assert.equal(g.nodes.find(n=>n.id===tip).meta.massKg,40);assert.deepEqual(b.geometry,before);
 assert.ok(near(r.results.totalMassKg,b.hand.mass+40));
 const changed=modalHand({...b.input,tipKg:40});assert.ok(modalPairs({...b,geometry:g,hand:changed},r).every(x=>x.passed));
 const cleared=editRoute(g,{kind:'node',id:tip,key:'massKg',value:null});assert.equal(cleared.nodes.find(n=>n.id===tip).meta.massKg,undefined);
 assert.ok(near(solveSpatialFrameKernel(cleared,b.settings).results.totalMassKg,b.hand.mass));
 assert.ok(routeIssues(editRoute(g,{kind:'node',id:tip,key:'massKg',value:-1})).some(x=>x.includes('nonnegative')));
});
test('Dense and sparse actual solver parity across five modal models',()=>{
 const evidence=[];
 for(const [n,tip] of [[4,0],[8,0],[16,0],[8,20],[16,40]]){
  const b=makeModalCase('PARITY',n,tip),run=algorithm=>solveSpatialFrameKernel(b.geometry,{...b.settings,modalAnalysis:{...b.settings.modalAnalysis,algorithm,maxDof:180}});
  const s=run('sparse'),d=run('dense'),a=modalPairs(b,s),c=modalPairs(b,d),diff=a.flatMap((row,i)=>row.actualHz.slice().sort((x,y)=>x-y).map((v,j)=>Math.abs(v-c[i].actualHz.slice().sort((x,y)=>x-y)[j])/v));
  evidence.push({n,tip,sparse:s.results?.modal?.status,dense:d.results?.modal?.status,relativeDifferences:diff,passed:a.every(x=>x.passed)&&c.every(x=>x.passed)&&diff.length===6&&diff.every(v=>v<=1e-6)});
 }
 console.log('EB06_PARITY '+JSON.stringify(evidence));assert.ok(evidence.every(x=>x.passed));
});
