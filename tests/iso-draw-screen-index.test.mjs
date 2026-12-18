import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {createDefaultCamera,createCameraBasis,fitCameraToPoints,projectIsoPoint,projectPointOntoSegment2d} from '../src/iso3d/isoCamera.js';
import {hitTestIsoCanvas} from '../pipetools/js/iso3d/isoDesktopActions.js';
function brute(proj,doc,x,y,touch){
 let hitSeg=null,best=touch?28:18;
 for(const s of proj.segProj){const r=projectPointOntoSegment2d(x,y,s.a,s.b);if(r.distPx<best){best=r.distPx;hitSeg={kind:'segment',seg:s.seg,t:r.t,distPx:r.distPx};}}
 let node=null,nd=touch?24:18;
 for(const n of doc.nodes){const p=proj.nodeProj.get(n.id),d=Math.hypot(x-p.x,y-p.y);if(d<nd){nd=d;node=n;}}
 if(hitSeg&&hitSeg.t>=.2&&hitSeg.t<=.8&&(!node||nd>12))return hitSeg;
 return node?{kind:'node',node}:hitSeg??{kind:'canvas'};
}
test('700 real WT01 projected picks, seven orientations, equal exact linear reference',()=>{
 const doc=fromIsoUxmlXml(fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8'));
 const view={width:390,height:844};
 const angles=[[45,35],[0,0],[90,0],[180,0],[-90,0],[45,89],[-135,-35]];
 for(const [yawDeg,pitchDeg] of angles){
  const cam=fitCameraToPoints(doc.nodes.map(n=>[n.x,n.y,n.z]),{...createDefaultCamera(),yawDeg,pitchDeg},view);
  const camera={...cam,basis:createCameraBasis(cam)},nodeProj=new Map(doc.nodes.map(n=>[n.id,projectIsoPoint([n.x,n.y,n.z],camera,view)]));
  const segProj=doc.segments.map(seg=>({seg,id:seg.id,a:nodeProj.get(seg.startNodeId),b:nodeProj.get(seg.endNodeId)}));
  const proj={nodeProj,segProj,view};
  for(let i=0;i<100;i++){
   const s=segProj[i%segProj.length],f=(i%9)/8,x=s.a.x+(s.b.x-s.a.x)*f+(i%7-3)*8,y=s.a.y+(s.b.y-s.a.y)*f+(i%5-2)*9;
   for(const touch of [false,true])assert.deepEqual(hitTestIsoCanvas(proj,doc,x,y,touch),brute(proj,doc,x,y,touch));
  }
 }
});
