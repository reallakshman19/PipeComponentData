// Actual shared production solver job in a native Node worker, production
// record and serialization code, real disk writes. Not a Chromium heap claim.
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdtemp,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {getHeapStatistics} from 'node:v8';
import {curvedBranchedModel} from './emp-curved-model.mjs';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {engineeringOutput} from '../pipetools/js/network3d/engineeringOutput.js';
import {calculationRecord} from '../src/engine/frame/calculationRecord.js';
import {compactCalculationChunks,readCompactCalculation} from '../pipetools/js/network3d/compactCalculation.js';
import {createInterface} from 'node:readline';
import {jsonChunks,csvChunks} from '../pipetools/js/network3d/resultSerialization.js';
import {massScheduleCsvRows} from '../src/engine/frame/appliedMassProperties.js';
import {signedReactionCsvRows} from '../src/engine/frame/staticResults.js';
import {supportExtremaCsvRows} from '../src/engine/frame/supportExtrema.js';
const peak=()=>process.resourceUsage().maxRSS*1024;
function request(rhs){
 const {geometry,tips}=curvedBranchedModel(10000),cases=Array.from({length:rhs},(_,i)=>({id:'C'+i,settings:{nodeOverrides:{[tips[i%tips.length]]:{loads:{z:(i%2?-1:1)*(i+1)*100}}}}}));
 return {geometry,cases,baseSettings:{staticAnalysisMethod:'piping-load-cases',linearSolver:'sparse',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',factorCacheSize:1}};
}
if(!isMainThread){
 try{const start=performance.now(),result=runNetworkSolverJob({method:'piping-load-cases',payload:workerData});
 const calcMs=performance.now()-start;parentPort.postMessage({result,calcMs,heapLimitBytes:getHeapStatistics().heap_size_limit,rssBeforeTransfer:process.memoryUsage().rss});}
 catch(e){parentPort.postMessage({error:e.message});}
}else{
 const rhs=Number(process.argv.find(s=>s.startsWith('--rhs='))?.slice(6));assert.ok([10,30].includes(rhs));const input=request(rhs),dir=await mkdtemp(join(tmpdir(),'emp-export-')),report={rhs,members:10000,status:'FAILED',heapLimitBytes:getHeapStatistics().heap_size_limit,files:[]};
 async function checkpoint(){report.peakProcessRssBytes=peak();await writeFile('emp-export-scale.json',JSON.stringify(report,null,2));console.log('EMP_EXPORT_CHECKPOINT '+JSON.stringify(report));}
 async function file(name,chunks,keep=false){
  const path=join(dir,name),hash=createHash('sha256'),start=performance.now();let bytes=0;
  const meter=new Transform({transform(chunk,_,cb){bytes+=chunk.length;hash.update(chunk);cb(null,chunk);}});
  await pipeline(Readable.from(chunks),meter,createWriteStream(path));
  const digest=hash.digest('hex'),back=createHash('sha256');for await(const chunk of createReadStream(path))back.update(chunk);
  assert.equal(back.digest('hex'),digest);assert.equal((await stat(path)).size,bytes);
  const writeAndReadbackMs=performance.now()-start;report.files.push({name,bytes,sha256:digest,writeAndReadbackMs,phasePeakRssBytes:peak()});if(!keep)await rm(path);await checkpoint();return path;
 }
 let worker;
 try{
  await checkpoint();const start=performance.now();worker=new Worker(new URL(import.meta.url),{workerData:input});
  let received=await new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject);worker.once('exit',code=>{if(code!==0)reject(Error('Worker exited '+code));});});
  assert.ok(!received.error,received.error);assert.ok(received.result?.results?.cases);report.calcMs=received.calcMs;report.workerWallMs=performance.now()-start;report.workerHeapLimitBytes=received.heapLimitBytes;report.rssBeforeTransfer=received.rssBeforeTransfer;
  await worker.terminate();worker=null;globalThis.gc?.();
  let result=received.result,frames=Object.fromEntries(Object.entries(result.results.cases).map(([id,c])=>[id,c.frame]));
  const digest=createHash('sha256');let sourceRows=0;
  for(const [i,c] of Object.values(result.results.cases).entries()){
   assert.ok(c.frame?.results?.nodeResults);assert.equal(Object.keys(c.stateScreens.rows).length,10000);assert.ok(Object.values(c.stateScreens.rows).every(x=>x.recoveryCoverage.complete));sourceRows+=10000;
   const f=(i%2?-1:1)*(i+1)*100,r=c.frame.results,root=input.geometry.nodes.filter(n=>n.restraint==='ANCHOR').reduce((sum,n)=>sum+r.nodeResults[n.id].reaction[2],0);assert.ok(Math.abs(root+f)<1e-5*Math.max(1,Math.abs(f)));
   for(const [id,n] of Object.entries(r.nodeResults))digest.update(JSON.stringify([id,n.displacement,n.reaction]));for(const [id,e] of Object.entries(r.elementResults))digest.update(JSON.stringify([id,e.localEndForces,e.nominalMaxEquivalentStressMPa,e.intensifiedMaxEquivalentStressMPa]));
  }
  report.sourceRows=sourceRows;report.resultDigest=digest.digest('hex');assert.equal(sourceRows,10000*rhs);await checkpoint();
  let output=engineeringOutput(input.geometry,frames,[],result),record=calculationRecord({workspace:'NETWORK_3D',geometry:input.geometry,inputs:input,result,outputs:output});
  report.snapshotAliasPreserved=record.result.results.cases===record.outputs.cases;assert.ok(report.snapshotAliasPreserved);await checkpoint();
  await file('calculation.json',jsonChunks(record));const compactPath=await file('calculation.pcalc',compactCalculationChunks(record),true);
  await file('mass.csv',csvChunks(massScheduleCsvRows(output.massCases)));await file('reactions.csv',csvChunks(signedReactionCsvRows(output.reactions)));await file('extrema.csv',csvChunks(supportExtremaCsvRows(output.supportExtrema)));
  assert.equal(Object.values(output.massCases).reduce((n,x)=>n+x.rows.length,0),sourceRows);report.originalGraphRssBytes=process.memoryUsage().rss;
  // Release original graph before reading another graph.
  received=null;result=null;frames=null;output=null;record=null;globalThis.gc?.();report.beforeReopenRssBytes=process.memoryUsage().rss;await checkpoint();
  const reopenStart=performance.now(),opened=await readCompactCalculation(createInterface({input:createReadStream(compactPath),crlfDelay:Infinity}));report.compactReopenMs=performance.now()-reopenStart;report.reopenedGraphRssBytes=process.memoryUsage().rss;
  assert.equal(opened.schema,'piping-calculation-record/v1');assert.equal(opened.result.results.cases,opened.outputs.cases);assert.equal(Object.values(opened.result.results.cases).reduce((n,c)=>n+Object.keys(c.stateScreens.rows).length,0),sourceRows);
  const reopenedHash=createHash('sha256');for(const c of Object.values(opened.result.results.cases)){for(const [id,n] of Object.entries(c.frame.results.nodeResults))reopenedHash.update(JSON.stringify([id,n.displacement,n.reaction]));for(const [id,e] of Object.entries(c.frame.results.elementResults))reopenedHash.update(JSON.stringify([id,e.localEndForces,e.nominalMaxEquivalentStressMPa,e.intensifiedMaxEquivalentStressMPa]));}assert.equal(reopenedHash.digest('hex'),report.resultDigest);
  // Verify every field against original v1 file without allocating a giant string.
  const v1=report.files.find(f=>f.name==='calculation.json'),expandedHash=createHash('sha256');let expandedBytes=0;const expandedStart=performance.now();for(const chunk of jsonChunks(opened)){expandedHash.update(chunk);expandedBytes+=Buffer.byteLength(chunk);}
  report.expandedV1={bytes:expandedBytes,sha256:expandedHash.digest('hex'),ms:performance.now()-expandedStart};assert.equal(report.expandedV1.sha256,v1.sha256);assert.equal(expandedBytes,v1.bytes);
  report.byteReduction=1-report.files.find(f=>f.name==='calculation.pcalc').bytes/v1.bytes;report.status='PASS';await checkpoint();
 }catch(e){report.error=e.stack;await checkpoint();process.exitCode=1;}finally{if(worker)await worker.terminate();await rm(dir,{recursive:true,force:true});}
}
