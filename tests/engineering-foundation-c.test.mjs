import test from 'node:test';
import assert from 'node:assert/strict';
import { solveSpatialFrameKernel } from '../src/engine/frame/solveSpatialFrame.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const pipe={id:'S',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:219.1,thickness:8.18,material:'Carbon Steel'};
const geom={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:3000,y:0,z:0}],segments:[pipe]};
const settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0};
test('spatial contact: active compression, lift-off, and Coulomb friction',()=>{
 const run=(z,x,mu)=>solveSpatialFrameKernel(geom,{...settings,nodeOverrides:{B:{loads:{z,x}}},contacts:[{nodeId:'B',axis:'z',gapMm:0,frictionCoefficient:mu}]});
 const down=run(-1000,100,0.2);near(down.results.contact.records[0].normalReactionN,1000);near(down.results.contact.records[0].frictionN[0],-100);near(down.results.nodeResults.B.displacement[0],0);
 const sliding=run(-1000,500,0.2);near(sliding.results.contact.records[0].frictionN[0],-200);assert.equal(sliding.results.contact.records[0].mode,'SLIP');assert.ok(sliding.results.contact.converged);
 const up=run(1000,0,0.2);near(up.results.contact.records[0].normalReactionN,0);assert.ok(up.results.contact.records[0].clearanceMm>0);
 for(const res of [down,sliding,up])for(const v of res.results.globalEquilibrium)near(v,0,1e-5);
});
