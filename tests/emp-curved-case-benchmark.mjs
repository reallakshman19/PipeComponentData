// Real source geometry and named case recovery, not a reduced synthetic matrix.
// --full runs original 90 samples per method pair; default bounded diagnostic.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
export function curvedBranchedModel(n){
 if(!Number.isInteger(n)||n%10)throw Error('Member count must be a multiple of ten');
 const nodes=[],segments=[],tips=[],add=(id,x,y,restraint='FREE')=>{nodes.push({id,x,y,z:0,restraint});return id;},seg=(a,b,arc)=>segments.push({id:'M'+segments.length,type:arc?'ELBOW':'PIPE',startNodeId:a,endNodeId:b,diameter:100,thickness:5,material:'Explicit',meta:arc?{arc,arcMaxAngleDeg:15}:{}});
 let last=add('N0',0,0,'ANCHOR');
 for(let k=0;k<n/10;k++){
  for(let j=1;j<=7;j++){const x=(k*7+j)*1000,id=add('N'+(k*7+j),x,0,j===7?'ANCHOR':'FREE');seg(last,id);last=id;if(j===3){
   const a=add('A'+k,x,1000),b=add('B'+k,x+200,1200),t=add('T'+k,x+1000,1200);
   seg(id,a);seg(a,b,{centerMm:[x+200,1000,0],normal:[0,0,1],sweepRad:-Math.PI/2});seg(b,t);tips.push(t);
  }}
 }
 return {geometry:{unit:'mm',nodes,segments},tips};
}
const full=process.argv.includes('--full'),repeats=full?5:1,rows=[];
for(const members of [100,1000,10000])for(const rhs of (full||members<10000?[1,10,30]:[1]))for(let repeat=0;repeat<repeats;repeat++){
 const {geometry,tips}=curvedBranchedModel(members),cases=Array.from({length:rhs},(_,i)=>({id:'C'+i,settings:{nodeOverrides:{[tips[0]]:{loads:{z:(i%2?-1:1)*(i+1)*100}}}}}));
 const base={staticAnalysisMethod:'piping-load-cases',linearSolver:'sparse',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
 let reference;
 for(const cache of repeat%2?[1,0]:[0,1]){
  globalThis.gc?.();const start=performance.now(),before=process.memoryUsage().rss,out=solveCommonCases({geometry,baseSettings:{...base,factorCacheSize:cache},cases}),elapsedMs=performance.now()-start;
  let reused=0,residual=0;const values=[];
  for(let i=0;i<rhs;i++){
   const frame=out.results.cases['C'+i]?.frame,r=frame?.results;assert.ok(r?.nodeResults,JSON.stringify(out.results.cases['C'+i]?.warnings));const f=(i%2?-1:1)*(i+1)*100,rootForce=geometry.nodes.filter(n=>n.restraint==='ANCHOR').reduce((v,n)=>v+r.nodeResults[n.id].reaction[2],0);
   assert.ok(Math.abs(rootForce+f)<1e-5*Math.max(1,Math.abs(f)));reused+=r.solverStatistics.caseFactorReuse?.factorReuses??0;residual=Math.max(residual,r.freeResidualMax);values.push([rootForce,r.nodeResults[tips[0]].displacement[2]]);
  }
  assert.equal(reused,cache?rhs-1:0);
  if(reference)for(let i=0;i<rhs;i++)for(let j=0;j<2;j++)assert.ok(Math.abs(values[i][j]-reference[i][j])<1e-8*Math.max(1,Math.abs(reference[i][j])));else reference=values;
  const row={members,rhs,repeat,cache,elapsedMs,reused,maxResidual:residual,rssBefore:before,rssAfter:process.memoryUsage().rss,sourceRows:geometry.segments.length,arcCount:members/10};rows.push(row);console.log('EMP_CURVED_CASE_SAMPLE '+JSON.stringify(row));
 }
}
console.log('EMP_CURVED_CASE_COMPLETE '+JSON.stringify({full,records:rows.length,rows}));
