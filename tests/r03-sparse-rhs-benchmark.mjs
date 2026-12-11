// R03 stage 29: actual production sparse factor on a guided axial pipe chain.
// Matrix scope only: all transverse/rotational DOFs physically restrained,
// anchors every 100 members. No full case objects, worker or rendering claimed.
import assert from 'node:assert/strict';
import {sparseMatrix,addSparse,sparseMultiply} from '../src/engine/frame/sparseLdl.js';
import {createReusableFrameSolver} from '../src/engine/frame/reusableFactor.js';
import {performance} from 'node:perf_hooks';
const E=200000,A=Math.PI*5*95,L=100,span=100,k=E*A/L;
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)),a+' != '+b);
const rows=[];
for(const members of [100,1000,10000])for(const rhsCount of [1,10,30])for(let repeat=0;repeat<5;repeat++){
 const setup=performance.now(),K=sparseMatrix(members+1),fixed=new Map(),spring=Array(members+1).fill(0);
 for(let i=0;i<members;i++){addSparse(K,i,i,k);addSparse(K,i+1,i+1,k);addSparse(K,i,i+1,-k);addSparse(K,i+1,i,-k);}
 for(let i=0;i<=members;i+=span)fixed.set(i,0);
 const assemblyMs=performance.now()-setup;
 const outputs=[];
 // Alternate strategy order to reduce order bias. Both solve the same K/RHS.
 for(const strategy of repeat%2?['reuse','cold']:['cold','reuse']){
  const before=process.memoryUsage(),solver=createReusableFrameSolver(K,{sparse:true,cacheSize:strategy==='reuse'?1:0});
  let factorSolveMs=0,recoveryMs=0,maxResidualN=0,last,checksum=0,peakRssBytes=before.rss;
  for(let r=0;r<rhsCount;r++){
   const f=(r%2?-1:1)*1000*(1+r/10),rhs=Array(members+1).fill(0);for(let i=span/2;i<members;i+=span)rhs[i]=f;
   let t=performance.now();const solved=solver.solve(rhs,fixed,spring);factorSolveMs+=performance.now()-t;last=solved.statistics;
   t=performance.now();const u=solved.u,ku=sparseMultiply(K,u);
   for(let i=0;i<members;i++){const force=k*(u[i+1]-u[i]);near(force,(i%span<span/2?1:-1)*f/2);checksum+=Math.abs(force);if(!fixed.has(i))maxResidualN=Math.max(maxResidualN,Math.abs(ku[i]-rhs[i]));}
   for(let i=span/2;i<members;i+=span)near(u[i],f*span*L/(4*E*A));
   near(ku[0],-f/2);near(ku[members],-f/2);recoveryMs+=performance.now()-t;peakRssBytes=Math.max(peakRssBytes,process.memoryUsage().rss);
  }
  assert.equal(solver.metrics.factorizations,strategy==='reuse'?1:rhsCount);assert.equal(solver.metrics.reusedFactorizations,strategy==='reuse'?rhsCount-1:0);near(maxResidualN,0);
  const after=process.memoryUsage();outputs.push({strategy,checksum});
  rows.push({members,rhsCount,repeat,strategy,assemblyMs,factorSolveMs,recoveryMs,maxResidualN,peakRssBytes,heapDeltaBytes:after.heapUsed-before.heapUsed,factorizations:solver.metrics.factorizations,reuses:solver.metrics.reusedFactorizations,factorNonzeros:last.factorNonzeros});
 }
 near(outputs[0].checksum,outputs[1].checksum);
}
assert.equal(rows.length,90);console.log('R03_SPARSE_RHS PASS '+JSON.stringify(rows));
