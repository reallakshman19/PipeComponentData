import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {Worker as NodeWorker} from 'node:worker_threads';
import {createInitialIso3dState} from '../pipetools/js/iso3d/state.js';
import {startIsoSolveJob,scheduleIsoLivePreview,invalidateIsoResults,cancelIsoSolveJob,disposeIso3dWorker} from '../pipetools/js/iso3d/isoSolveJob.js';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {applySegmentProcessProperties} from '../src/iso3d/isoProcessAndSupportModel.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
const xml=fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
// Native worker_threads transport, not a simulated solver or fabricated response.
class WorkerTransport {
 constructor(url){this.worker=new NodeWorker(new URL('./fixtures/iso-worker-thread-entry.mjs',import.meta.url),{workerData:url.href});}
 postMessage(x){this.worker.postMessage(x);}
 terminate(){void this.worker.terminate();}
 addEventListener(type,fn){this.worker.on(type,type==='message'?data=>fn({data}):fn);}
}
const prior=globalThis.Worker;
globalThis.Worker=WorkerTransport;
function readyFixture(){
 const doc=fromIsoUxmlXml(xml);
 const guide=doc.nodes.find(n=>n.meta?.isoSupport?.unconfirmedGaps?.some(g=>g.role==='guide'));
 const support=guide.meta.isoSupport;
 const clearance=applyNodeSupport(doc,guide.id,{...support,unconfirmedGaps:[],clearances:
  support.clearances.map(row=>row.role==='guide'?{...row,neg:3,pos:'free'}:row)});
 assert.equal(clearance.ok,true);
 const spring=doc.nodes.find(n=>n.meta?.unresolvedSourceSpring?.id==='S-06:SUPPORT');
 const loaded=applyNodeSupport(clearance.doc,spring.id,{preset:'SPRING',stiffnessNPerMm:2000});
 assert.equal(loaded.ok,true);
 return loaded.doc;
}
const make=()=>({iso3d:{...createInitialIso3dState(),doc:readyFixture(),solverMode:'spatial-frame-3d'}});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function complete(state){
 const deadline=Date.now()+10000;
 while(state.iso3d.job.status==='RUNNING'&&Date.now()<deadline)await wait(10);
 assert.notEqual(state.iso3d.job.status,'RUNNING','worker completion timed out');
 return state.iso3d.job;
}
test('real isolated worker: full result, reused IDs, changed inputs, cancelled and state-independent jobs',async()=>{
 const a=make(),b=make(),repaint=()=>{};
 try{
  const old=a.iso3d.doc;
  startIsoSolveJob(a,repaint);startIsoSolveJob(b,repaint);
  const oldJobId=a.iso3d.job.requestId;
  a.iso3d={...a.iso3d,doc:applySegmentProcessProperties(old,'S1',{tOperate:392},{cascade:false}).doc};
  // Do not explicitly cancel: worker response must independently reject stale input.
  const [sa,sb]=await Promise.all([complete(a),complete(b)]);
  assert.equal(sa.status,'STALE');assert.equal(sb.status,'DONE');assert.ok(sb.result?.ok);
  assert.notEqual(sb.result.maxDispMm,null);
  startIsoSolveJob(a,repaint);
  const fa=await complete(a);
  assert.equal(fa.status,'DONE');assert.ok(fa.requestId>oldJobId);
  assert.notEqual(fa.identity.inputFingerprint,sb.identity.inputFingerprint);
  const oldResult=fa.result;
  scheduleIsoLivePreview(a,a.iso3d.doc,repaint);
  await wait(400);
  assert.deepEqual(a.iso3d.job.result,oldResult);
  invalidateIsoResults(a);
  assert.equal(a.iso3d.job.status,'STALE');
  startIsoSolveJob(a,repaint);cancelIsoSolveJob(a);
  await wait(100);assert.equal(a.iso3d.job.status,'CANCELLED');
  assert.equal(b.iso3d.job.status,'DONE');
 }finally{disposeIso3dWorker(a);disposeIso3dWorker(b);}
});
test('10 repeated actual worker start/cancel and replacement requests do not accept obsolete output',async()=>{
 const a=make(),repaint=()=>{};
 try{
  for(let i=0;i<10;i++){
   startIsoSolveJob(a,repaint);const before=a.iso3d.job.requestId;
   cancelIsoSolveJob(a);
   assert.equal(a.iso3d.job.status,'CANCELLED');
   a.iso3d={...a.iso3d,doc:readyFixture()};
   startIsoSolveJob(a,repaint);assert.ok(a.iso3d.job.requestId>before);
   const out=await complete(a);assert.equal(out.status,'DONE');assert.ok(out.result?.ok);
  }
 }finally{disposeIso3dWorker(a);globalThis.Worker=prior;}
});

test('worker transport failure preserves edit and allows a fresh solve without writing shared workspace state',async()=>{
 const a=make();
 a.network3d={inputs:{length:20},solver:'main',result:{reaction:50}};
 a.sectionDesigner={selectedLineId:'L1',loopResults:{value:17}};
 const original=structuredClone({network3d:a.network3d,sectionDesigner:a.sectionDesigner});
 const onError=[];
 const callbacks=[];
 const transport = globalThis.Worker;
 globalThis.Worker=class {
  addEventListener(type,fn){if(type==='error')onError.push(fn);if(type==='message')callbacks.push(fn);}
  postMessage(payload){this.payload=payload;}
  terminate(){}
 };
 try{
  const repaint=()=>{};
  const doc=applySegmentProcessProperties(a.iso3d.doc,'S1',{tOperate:392},{cascade:false}).doc;
  startIsoSolveJob(a,repaint);
  a.iso3d={...a.iso3d,doc};
  startIsoSolveJob(a,repaint);
  const latest=a.iso3d.job.requestId;
  onError[0]({message:'obsolete worker'});
  callbacks[0]({data:{id:latest,kind:'solve',inputFingerprint:a.iso3d.job.identity.inputFingerprint,ok:true}});
  assert.equal(a.iso3d.job.status,'RUNNING');
  onError[1]({message:'worker failed'});
  assert.equal(a.iso3d.job.status,'ERROR');
  assert.equal(a.iso3d.doc,doc);
  globalThis.Worker=WorkerTransport;
  startIsoSolveJob(a,repaint);
  assert.equal((await complete(a)).status,'DONE');
  assert.deepEqual({network3d:a.network3d,sectionDesigner:a.sectionDesigner},original);
 }finally{disposeIso3dWorker(a);globalThis.Worker=transport;}
});
