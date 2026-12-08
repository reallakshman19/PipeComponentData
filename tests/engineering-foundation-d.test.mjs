import test from 'node:test';
import assert from 'node:assert/strict';
import {graphToCanonicalGeometry} from '../src/engine/adapters/graphToCanonical.js';
import {classifyGeometryApplicability} from '../src/validation/qualificationRouter.js';
import {fromCsv,resolveConnectivity} from '../src/index.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
test('AdapterGraph reciprocal port topology and interior support station survive projection',()=>{
 const g=resolveConnectivity(fromCsv('id,type,subtype,x1,y1,z1,x2,y2,z2,x,y,z\nP1,PIPE,,0,0,0,500,0,0,,,\nP2,PIPE,,500,0,0,1000,0,0,,,\nS1,SUPPORT,GUIDE,,,,,,,250,10,0\n'),{supportToleranceMm:20});
 g.supports[0].restraint={z:true};g.anchors.find(a=>a.id==='P1:EP1').restraint='ANCHOR';
 const c=graphToCanonicalGeometry(g,{odMm:100,wallMm:5,material:'Carbon Steel'});
 assert.equal(c.errors.length,0);assert.equal(c.segments.length,3);assert.equal(c.nodes.length,4);
 assert.equal(c.adapterMapping.anchorAliases['P1:EP2'],c.adapterMapping.anchorAliases['P2:EP1']);
 const s=c.nodes.find(n=>n.id===c.adapterMapping.supportNodes[g.supports[0].id]);near(s.x,250);assert.equal(s.meta.sketcherSupport.restraint.z,true);
 const r=solveSpatialFrameKernel(c,{accelerationMmS2:[0,0,0],thermalStrain:0,nodeOverrides:{'P2:EP2':{loads:{z:-1000}}}});
 near(r.results.globalEquilibrium[2],0,1e-5);assert.ok(r.results.nodeResults[s.id].reaction[2]>0);
});
test('unconnected coincident terminals remain distinct, missing section remains unavailable',()=>{
 const g=fromCsv('id,type,x1,y1,z1,x2,y2,z2\nP1,PIPE,0,0,0,500,0,0\nP2,PIPE,500,0,0,1000,0,0\n');
 const c=graphToCanonicalGeometry(g);assert.equal(c.nodes.length,4);assert.equal(c.segments[0].diameter,undefined);assert.ok(c.warnings.length);
});
test('planarity does not depend on global Cartesian orientation',()=>{
 const g={nodes:[{id:'A',x:0,y:0,z:0},{id:'B',x:1,y:1,z:0},{id:'C',x:1,y:2,z:1}],segments:[{startNodeId:'A',endNodeId:'B'},{startNodeId:'B',endNodeId:'C'}]};
 assert.equal(classifyGeometryApplicability(g).isPlanar,true);
 assert.equal(classifyGeometryApplicability({...g,nodes:[...g.nodes,{id:'D',x:1,y:2,z:3}]}).isPlanar,false);
});

import {closestSegments,displacedMemberPoint,rackEnvelopeWidth,clearanceModel,minimumClearance} from '../src/engine/rack/clearance.js';
test('true segment clearance rejects bounding-box false collision',()=>{
 const h=closestSegments([0,0,0],[100,100,0],[0,100,10],[40,60,10]);
 near(h.distanceMm,Math.sqrt(300));near(h.s,.5);near(h.t,1);
 const c=closestSegments([0,0,0],[100,0,0],[50,-50,20],[50,50,20]);near(c.distanceMm,20);near(c.s,.5);near(c.t,.5);
});
test('operating clearance includes beam deflection and flange width respects rack centre',()=>{
 const a={id:'A',x:0,y:0,z:0},b={id:'B',x:1000,y:0,z:0};
 const p=displacedMemberPoint(a,b,[0,0,0,0,0,0],[0,0,0,0,0,0],.5,{EI:1e10,distributedLoad:[0,0,-1]});
 near(Math.abs(p[2]),1000**4/(384*1e10));
 const w=rackEnvelopeWidth([{id:'P',tier:1,x_mm:502.35,odMm:406.4,insulationThk:0,flangeOdMmResolved:650}],{gussetGap_mm:0});
 near(w.requiredCenteredWidthMm,1654.7);
});
