import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fromIsoUxmlXml,toIsoUxmlXml,parseIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';
import {resizeIsoSegment} from '../src/iso3d/isoGeometryActions.js';
import {applySegmentProcessProperties} from '../src/iso3d/isoProcessAndSupportModel.js';
import {resolveSegmentOverlayInfo} from '../src/iso3d/isoOverlayModes.js';
import {buildIsoDocFromRackProject} from '../src/iso3d/isoRackImporter.js';
import {RACK_PRESETS} from '../pipetools/js/sectionDesigner/defaults.js';
import {isoArcPoint,isoArcScreenPolyline,isoArcDisplacedPoints} from '../src/iso3d/isoArcGeometry.js';
import {hitTestIsoCanvas} from '../pipetools/js/iso3d/isoDesktopActions.js';
import {buildSampleZLoopDoc} from '../pipetools/js/iso3d/state.js';
import {runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {projectIsoSolveResult} from '../src/iso3d/isoResultProjection.js';
import {describeIsoMemberInputs} from '../src/iso3d/isoInputBasis.js';
const wt=()=>fromIsoUxmlXml(fs.readFileSync('pipetools/data/samples/WT01_C2.uxml','utf8'));
const save=d=>toIsoUxmlXml(d,{format:'piping-adapter/v1'});
const xyz=n=>[n.x,n.y,n.z];
const near=(a,b,t=.002)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
const vec=(a,b)=>a.forEach((x,i)=>near(x,b[i]));
test('IR C2: 24 connected S1 resize variants both fixed ends, 48 external reopens, 4 true arcs and original 36 IDs',()=>{
 const d=wt(),g=d.sourceMap.graph;
 for(const fixedEnd of ['start','end'])for(const delta of [-200,-100,-50,-10,-1,-.1,.1,1,10,50,100,249.325]){
  const r=resizeIsoSegment(d,'S1',{lengthMm:750.8+delta,fixedEnd});assert.ok(r.ok,r.error);
  const moved=r.doc;const origS1=d.segments[0],fix=fixedEnd==='start'?origS1.startNodeId:origS1.endNodeId;
  vec(xyz(moved.nodes.find(n=>n.id===fix)),xyz(d.nodes.find(n=>n.id===fix)));
  for(const s of d.segments.filter(s=>s.meta.arc)){
   const m=moved.segments.find(x=>x.id===s.id),a=moved.nodes.find(n=>n.id===m.startNodeId),b=moved.nodes.find(n=>n.id===m.endNodeId);
   near(Math.hypot(...xyz(a).map((v,i)=>v-m.meta.arc.centerMm[i])),250);
   near(Math.hypot(...xyz(b).map((v,i)=>v-m.meta.arc.centerMm[i])),250);
   const shift=xyz(a).map((v,i)=>v-xyz(d.nodes.find(n=>n.id===s.startNodeId))[i]);
   vec(m.meta.arc.centerMm,s.meta.arc.centerMm.map((v,i)=>v+shift[i]));
  }
  let current=moved;
  for(let i=0;i<2;i++){
   const xml=save(current),out=parseIsoUxmlGraph(xml);
   assert.deepEqual(out.lossContract,[]);
   for(const key of ['components','anchors','ports','segments','supports'])assert.deepEqual(out[key].map(x=>x.id),g[key].map(x=>x.id),key);
   assert.deepEqual(out.ports,g.ports);
   near(out.segments[0].length,750.8+delta);
   current=fromIsoUxmlXml(xml);
   assert.equal(current.nodes.length,40);assert.equal(current.segments.length,39);
   for(const n of moved.nodes){const actual=current.nodes.find(v=>v.id===n.id);vec(xyz(actual),xyz(n));}
   for(const s of moved.segments.filter(s=>s.meta.arc)){const after=current.segments.find(x=>x.meta.sourceComponentId===s.meta.sourceComponentId);vec(after.meta.arc.centerMm,s.meta.arc.centerMm);}
   for(const sup of out.supports){const h=sup.hostCandidates[0],seg=out.segments.find(x=>x.id===h.segmentId),a=out.anchors.find(x=>x.id===seg.startAnchorId).point,b=out.anchors.find(x=>x.id===seg.endAnchorId).point,c=out.anchors.find(x=>x.id===sup.supportAnchorId).point;
    const v=xyz(b).map((x,j)=>x-xyz(a)[j]),L=Math.hypot(...v);vec(xyz(c),xyz(a).map((x,j)=>x+v[j]*h.stationMm/L));}
  }
 }
});
test('IR C2: real WT01 S1 1000.125 exact design anchors, fitting center, outlet host and supports',()=>{
 const d=wt(),r=resizeIsoSegment(d,'S1',{lengthMm:1000.125});assert.ok(r.ok);
 const g=parseIsoUxmlGraph(save(r.doc)),prior=d.sourceMap.graph;
 for(const a of prior.anchors){const z=g.anchors.find(x=>x.id===a.id),fixed=a.point.x===0&&a.point.y===0&&a.point.z===1000;vec(xyz(z.point),xyz(a.point).map((x,i)=>x+(i===0&&!fixed?249.325:0)));}
 const elbow=r.doc.segments.find(s=>s.id==='S36');vec(elbow.meta.arc.centerMm,[2999.325,0,1250]);
 const out=g.components.find(c=>c.type==='OLET'),base=prior.components.find(c=>c.type==='OLET');vec(xyz(out.derived.engineeringOutletHost.centerlinePointMm),xyz(base.derived.engineeringOutletHost.centerlinePointMm).map((x,i)=>x+(i===0?249.325:0)));
});
test('IR C3: clear actual WT01 pressure versus zero, retain source identities and unrelated raw values',()=>{
 for(const val of [null,0,2.125]){
  const d=wt(),p=applySegmentProcessProperties(d,'S1',{internalMPa:val},{cascade:false});assert.ok(p.ok,p.error);
  const out=parseIsoUxmlGraph(save(p.doc));assert.deepEqual(out.lossContract,[]);assert.deepEqual(out.components.slice(1),d.sourceMap.graph.components.slice(1));
  if(val===null)assert.ok(!Object.hasOwn(out.components[0].rawAttributes,'PRESSURE-1'));
  else near(out.components[0].rawAttributes['PRESSURE-1'],val*1000);
  assert.equal(fromIsoUxmlXml(save(p.doc)).segments[0].meta.internalMPa,val??undefined);
 }
});
test('IR C3: complete pressure math applies to straight pipe only; seven fitting types not assigned',()=>{
 const d=wt(),s=structuredClone(d.segments[0]);Object.assign(s.meta,{internalMPa:1.5,allowableMPa:120,qualityFactor:.85,weldStrengthFactor:.9,coefficientY:.4,corrosionMm:1.5,millTolerance:12.5,source:'Explicit controlled arithmetic example'});
 assert.equal(resolveSegmentOverlayInfo(s,d,null,'wall').readout,'8.18mm · 46%');
 const applied=applySegmentProcessProperties(d,'S1',{source:s.meta.source,internalMPa:1.5,allowableMPa:120,qualityFactor:.85,weldStrengthFactor:.9,coefficientY:.4,corrosionMm:1.5,millTolerance:12.5},{cascade:false});
 const reopened=fromIsoUxmlXml(save(applied.doc));
 assert.equal(reopened.segments[0].meta.source,s.meta.source);
 assert.equal(resolveSegmentOverlayInfo(reopened.segments[0],reopened,null,'wall').readout,'8.18mm · 46%');

 for(const type of ['ELBOW','VALVE','FLANGE','GASKET','TEE','OLET','REDUCER'])assert.equal(resolveSegmentOverlayInfo({...s,type},d,null,'wall').assigned,false,type);
});
const rows=(file,schedule)=>fs.readFileSync('docs/Pipedata/Database/Pipe/'+file,'utf8').split(/\r?\n/).slice(1).map((l,i)=>{const [n,_,od,wall]=l.split(',');return {id:file+':'+(i+2),nps:n,schedule,odMm:Number(od),wallMm:Number(wall)};}).filter(r=>r.odMm>0&&r.wallMm>0);
test('rack screening inputs carry exact, missing and preliminary sources after exchange',()=>{
 const lines=[{...RACK_PRESETS.bm03.lines.find(l=>l.id==='L6'),allowableStressPsi:null}];
 const project={...RACK_PRESETS.bm03,lines,globalSettings:{...RACK_PRESETS.bm03.globalSettings,allowableStressPsi:null}};
 const known=buildIsoDocFromRackProject(project,'L6',{pipeRows:rows('PIPE80.csv','80')});
 assert.deepEqual(describeIsoMemberInputs(known.segments[0])[1],{label:'Wall',value:10.97,unit:'mm',source:'Exact PipeSpec row'});
 const absent=buildIsoDocFromRackProject(project,'L6',{pipeRows:rows('PIPE40.csv','40')});
 assert.equal(describeIsoMemberInputs(absent.segments[0])[1].source,'Missing');
 const preliminary=buildIsoDocFromRackProject(project,'L6',{pipeRows:[]});
 for(const doc of [known,absent,preliminary]){
  const opened=fromIsoUxmlXml(save(doc)), segment=opened.segments[0];
  assert.deepEqual(describeIsoMemberInputs(segment).at(-1),{label:'Allowable stress',value:137.9,unit:'MPa',source:'Preliminary assumption'});
 }
});
test('IR C3: actual BM03 exact schedules, missing Sch80 cannot assume Sch40, warning and missing wall on reopen',()=>{
 const pipeRows=[...rows('PIPE40.csv','40'),...rows('PIPE80.csv','80'),...rows('pipestd.csv','STD')],full=buildIsoDocFromRackProject(RACK_PRESETS.bm03,'__ALL__',{pipeRows});
 const line=full.segments.find(s=>s.meta.sourceRackLineId==='L6');assert.equal(line.meta.schedule,'80');near(line.thickness,10.97);
 const missing=buildIsoDocFromRackProject(RACK_PRESETS.bm03,'L6',{pipeRows:pipeRows.filter(r=>r.schedule!=='80')});
 assert.equal(missing.segments[0].meta.schedule,'80');assert.equal(missing.segments[0].thickness,null);assert.ok(missing.importWarnings.some(s=>s.includes('wall unknown')));
 const verify=(doc,wall)=>{
  assert.equal(doc.segments.length,11); assert.equal(doc.segments.filter(s=>s.type==='ELBOW').length,4);
  for(const s of doc.segments){
   assert.equal(s.thickness,wall); assert.equal(s.meta.schedule,'80');
   if(s.type==='ELBOW')assert.equal(s.meta.catalogRowId??null,wall===null?null:'PIPE80.csv:16');
   if(wall===null){assert.equal(s.meta.sectionUnavailable,true);assert.equal(resolveSegmentOverlayInfo(s,doc,null,'wall').assigned,false);}
  }
 };
 verify(missing,null); let current=missing;
 for(let i=0;i<2;i++){
  const xml=save(current); const graph=parseIsoUxmlGraph(xml);
  for(const c of graph.components.filter(c=>c.type==='ELBOW')){
   assert.equal(c.rawAttributes['WALL-SPEC-UNAVAILABLE'],true);
   assert.equal(c.derived?.dimensions?.wallMm,undefined);
  }
  current=fromIsoUxmlXml(xml); verify(current,null);
  assert.equal(current.nodes.length,missing.nodes.length);
  const origArcs=missing.segments.filter(s=>s.type==='ELBOW'), actualArcs=current.segments.filter(s=>s.type==='ELBOW');
  for(const a of origArcs){
   const c=actualArcs.find(s=>Math.hypot(...s.meta.arc.centerMm.map((v,j)=>v-a.meta.arc.centerMm[j]))<.002);
   assert.ok(c,'arc center');near(c.meta.bendRadiusMm,a.meta.bendRadiusMm);near(c.meta.arc.sweepRad,a.meta.arc.sweepRad);
  }
 }
 let known=buildIsoDocFromRackProject(RACK_PRESETS.bm03,'L6',{pipeRows});verify(known,10.97);
 for(let i=0;i<2;i++){known=fromIsoUxmlXml(save(known));verify(known,10.97);}
});
test('IR C5: true WT01 arc halfway is 73.223 mm from chord and picked on visual polyline',()=>{
 const d=wt(),s=d.segments.find(s=>s.id==='S36'),a=d.nodes.find(n=>n.id===s.startNodeId),b=d.nodes.find(n=>n.id===s.endNodeId);
 const mid=isoArcPoint(s,a,.5),chord=xyz(a).map((x,i)=>(x+xyz(b)[i])/2);vec(mid,[2926.776695,0,1073.223305]);near(Math.hypot(...mid.map((x,i)=>x-chord[i])),73.223305);
 const project=p=>({x:p[0],y:p[2]});const line=isoArcScreenPolyline(s,a,project,16);
 const hit=hitTestIsoCanvas({nodeProj:new Map(),segProj:[{seg:s,a:line[0],b:line.at(-1),line}]},{nodes:[]},mid[0],mid[2]);assert.equal(hit.seg.id,s.id);
 assert.equal(hitTestIsoCanvas({nodeProj:new Map(),segProj:[{seg:s,a:line[0],b:line.at(-1),line}]},{nodes:[]},chord[0],chord[2]).kind,'canvas');
 vec(isoArcDisplacedPoints(s,a,{},0)[8],mid);
});
test('IR G1: actual solver arc stations, exact displaced points and zero phase geometry',()=>{
 const {doc}=buildSampleZLoopDoc(),r=projectIsoSolveResult(runIsoSolver(doc,'spatial-frame-3d',{allowableMPa:137.9}));assert.ok(r.ok);
 for(const s of doc.segments.filter(s=>s.meta.arc)){
  const a=doc.nodes.find(n=>n.id===s.startNodeId),stations=r.arcStations[s.id],points=isoArcDisplacedPoints(s,a,r,10);
  assert.ok(stations.length>2);assert.equal(points.length,stations.length);
  stations.forEach((p,i)=>vec(points[i],isoArcPoint(s,a,p.t).map((x,j)=>x+10*r.nodeDisplacements[p.nodeId][j])));
  near(stations.at(-1).t,1);
 }
});
