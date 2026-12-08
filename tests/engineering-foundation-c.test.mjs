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

import { sectionForSegment,massForSegment } from '../src/engine/props/sectionProps.js';
test('tapered reducer exact frustum mass and axial compliance',()=>{
 const s={...pipe,type:'REDUCER',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5}};
 const L=3000,E=200000,P=1000,area1=Math.PI/4*(200**2-180**2),area2=area1/4;
 const g={...geom,segments:[s]};
 const res=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{x:P}}}});
 near(res.results.nodeResults.B.displacement[0],P*L/(E*Math.sqrt(area1*area2)));
 near(massForSegment(s,L,settings).steelKg,((area1+Math.sqrt(area1*area2)+area2)/3)*.003*7.85);
 const uniform={...s,meta:{outletOdMm:200,outletWallMm:10}};
 const t=solveSpatialFrameKernel({...geom,segments:[uniform]},{...settings,nodeOverrides:{B:{loads:{z:-1000}}}});
 const plain=solveSpatialFrameKernel({...geom,segments:[{...uniform,type:'PIPE'}]},{...settings,nodeOverrides:{B:{loads:{z:-1000}}}});
 near(t.results.nodeResults.B.displacement[2],plain.results.nodeResults.B.displacement[2]);
});
