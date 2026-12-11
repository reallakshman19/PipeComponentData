// Full source geometry and named case result recovery. Each sample runs in
// its own process. No reduction or omission of result rows to fit memory.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
import {getHeapStatistics} from 'node:v8';
import {solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
import {curvedBranchedModel} from './emp-curved-model.mjs';
const args=process.argv.slice(2),arg=(name)=>args.find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const sizes=arg('--members')?[Number(arg('--members'))]:[100,1000,10000],counts=arg('--rhs')?[Number(arg('--rhs'))]:[1,10,30];
const method=arg('--method')??'piping-load-cases',physical=method==='physical-flexibility-cases';assert.ok(physical||method==='piping-load-cases');
const sharing=arg('--sharing')!=='0',sharingComparison=args.includes('--sharing-comparison');
const full=args.includes('--full'),repeats=arg('--repeats')?Number(arg('--repeats')):full?5:1;
function sample(members,rhs,repeat,cache){
 const {geometry,tips}=curvedBranchedModel(members);
 const targets=Array.from({length:rhs},(_,i)=>tips[i%tips.length]);
 const loads=targets.map((_,i)=>(i%2?-1:1)*(i+1)*100);
 const cases=targets.map((id,i)=>({id:'C'+i,settings:{nodeOverrides:{[id]:{loads:{z:loads[i]}}}}}));
 const base={staticAnalysisMethod:method,linearSolver:'sparse',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',factorCacheSize:cache,caseResultSharing:sharing,profileExecution:true};
 globalThis.gc?.();const before=process.memoryUsage().rss,start=performance.now(),out=solveCommonCases({geometry,baseSettings:base,cases}),elapsedMs=performance.now()-start;
 let reused=0,residual=0,sourceRows=0,matrixHits=0,recoveryHits=0;const phases={},hash=createHash('sha256'),anchors=geometry.nodes.filter(n=>n.restraint==='ANCHOR');
 for(let i=0;i<rhs;i++){
  const c=out.results.cases['C'+i],r=c?.frame?.results;assert.ok(r?.nodeResults,JSON.stringify(c?.warnings));
  const root=anchors.reduce((v,n)=>v+r.nodeResults[n.id].reaction[2],0),displacement=r.nodeResults[targets[i]].displacement[2];
  assert.ok(Math.abs(root+loads[i])<1e-5*Math.max(1,Math.abs(loads[i])),'signed equilibrium');
  assert.ok(displacement*loads[i]>0,'nonzero signed work');
  assert.equal(Object.keys(c.stateScreens.rows).length,members,'source result coverage');sourceRows+=Object.keys(c.stateScreens.rows).length;
  assert.ok(Object.values(c.stateScreens.rows).every(x=>x.recoveryCoverage.complete),'physical child coverage');
  reused+=(physical?r.diagnostics?.caseFactorReuse:r.solverStatistics?.caseFactorReuse)?.factorReuses??0;residual=Math.max(residual,physical?r.diagnostics?.equilibriumResidualScaledN??0:r.freeResidualMax??0);
  for(const [k,v] of Object.entries(r.executionProfile??{})){if(k==='memberMatrixHits')matrixHits+=v;else if(k==='memberRecoveryHits')recoveryHits+=v;else phases[k]=(phases[k]??0)+v;}
  for(const id of Object.keys(r.nodeResults)){const n=r.nodeResults[id];hash.update(JSON.stringify([id,n.displacement,n.rotation??null,n.reaction]));}
  for(const [id,e] of Object.entries(physical?r.memberResults:r.elementResults))hash.update(JSON.stringify([id,physical?e.stations.map(s=>[s.stationMm,s.side,s.forceN,s.momentNmm]):e.localEndForces,e.nominalMaxEquivalentStressMPa,e.intensifiedMaxEquivalentStressMPa]));
 }
 assert.equal(reused,cache?rhs-1:0,'actual factors reused');
 return {status:'PASS',method,members,rhs,repeat,cache,sharing,elapsedMs,phaseMs:phases,reused,matrixHits,recoveryHits,heapLimitBytes:getHeapStatistics().heap_size_limit,maxResidual:residual,rssBefore:before,rssAfter:process.memoryUsage().rss,peakRssBytes:process.resourceUsage().maxRSS*1024,sourceRows,arcCount:members/10,resultDigest:hash.digest('hex')};
}
if(args.includes('--child')){
 const row=sample(Number(arg('--members')),Number(arg('--rhs')),Number(arg('--repeat')),Number(arg('--cache')));
 console.log('EMP_CURVED_CASE_SAMPLE '+JSON.stringify(row));
}else{
 const rows=[];
 for(const members of sizes)for(const rhs of (!full&&!arg('--rhs')&&members===10000?[1]:counts))for(let repeat=0;repeat<repeats;repeat++){
  let prior=null;
  for(const strategy of repeat%2?[1,0]:[0,1]){const cache=sharingComparison?1:strategy,share=sharingComparison?strategy:Number(sharing);
   const child=spawnSync(process.execPath,['--expose-gc',fileURLToPath(import.meta.url),'--child','--members='+members,'--rhs='+rhs,'--repeat='+repeat,'--cache='+cache,'--method='+method,'--sharing='+share],{encoding:'utf8',maxBuffer:4*1024*1024});
   const line=child.stdout?.split('\n').find(l=>l.startsWith('EMP_CURVED_CASE_SAMPLE '));let row=line?JSON.parse(line.slice('EMP_CURVED_CASE_SAMPLE '.length)):{status:'FAILED',method,members,rhs,repeat,cache,sharing:Boolean(share),exitCode:child.status,signal:child.signal,heapLimitBytes:getHeapStatistics().heap_size_limit,error:(child.stderr??child.error?.message??'missing sample').slice(0,1600)+'\n'+(child.stderr??'').slice(-1000)};
   if(row.status==='PASS'&&prior?.status==='PASS'&&row.resultDigest!==prior.resultDigest){row={...row,status:'FAILED',error:'Full signed node and mesh force/stress digest differs from paired calculation'};}
   rows.push(row);prior=row;console.log('EMP_CURVED_CASE_SAMPLE '+JSON.stringify(row));
   if(arg('--output'))writeFileSync(arg('--output'),JSON.stringify({full,method,records:rows.length,rows},null,2));
  }
 }
 console.log('EMP_CURVED_CASE_COMPLETE '+JSON.stringify({full,method,records:rows.length,passed:rows.filter(r=>r.status==='PASS').length,failed:rows.filter(r=>r.status!=='PASS').length}));
 if(rows.some(r=>r.status!=='PASS'))process.exitCode=1;
}
