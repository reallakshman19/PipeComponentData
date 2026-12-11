import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateLoopGeometry,sizeLoopGeometry} from '../src/engine/rack/loopGeometry.js';
import {N_PER_LBF} from '../src/engine/units.js';
const base={anchorFt:100,widthFt:12,heightFt:15,odIn:8.625,wallIn:.322,modulusPsi:28e6,expansionInPer100ft:1.5,allowablePsi:20000,staticAnalysisMethod:'physical-flexibility-cases',installTempF:70,operateTempF:220};
const near=(a,b,tol=1e-3)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const solve=p=>evaluateLoopGeometry({...base,...p});
test('zero thermal strain produces zero nominal stress and anchor loads',()=>{const r=solve({expansionInPer100ft:0,operateTempF:70});near(r.stressPsi,0);for(const n of r.anchorReactions)for(const v of n.reaction)near(v,0);});
test('one fixed end gives free thermal expansion of straight pipe',()=>{const r=solve({heightFt:0,endRestraint:'FREE'});near(r.stressPsi,0);near(r.endDisplacementMm[0],1.5*25.4);assert.equal(r.anchorReactions.length,1);});
test('fully restrained straight pipe matches E epsilon and AE epsilon',()=>{const r=solve({heightFt:0}),eps=1.5/1200,A=Math.PI/4*(base.odIn**2-(base.odIn-2*base.wallIn)**2);near(r.stressPsi,base.modulusPsi*eps);near(Math.abs(r.anchorReactions[0].reaction[0]),A*base.modulusPsi*eps*N_PER_LBF);near(r.anchorReactions[0].reaction[0],-r.anchorReactions[1].reaction[0]);});
test('symmetric U-loop reactions satisfy force and moment equilibrium',()=>{const r=solve({});assert.equal(r.anchorReactions.length,2);const [a,b]=r.anchorReactions.map(n=>n.reaction);for(let i=0;i<3;i++)near(a[i]+b[i],0,1e-3);near(a[3]+b[3],0,1e-2);near(a[4]+b[4]-base.anchorFt*304.8*b[2],0,1e-2);near(a[5]+b[5]+base.anchorFt*304.8*b[1],0,1e-2);});
test('matched nominal U-loop reference comparison at second geometry',()=>{const a=solve({widthFt:18,heightFt:22}),b=solve({widthFt:18,heightFt:22,staticAnalysisMethod:'piping-load-cases'});near(a.stressPsi,b.stressPsi,.01);});
test('linear strain reversal preserves stress magnitude and reverses reactions',()=>{const a=solve({}),b=solve({expansionInPer100ft:-1.5,operateTempF:-80});near(a.stressPsi,b.stressPsi);for(let i=0;i<2;i++)for(let j=0;j<6;j++)near(a.anchorReactions[i].reaction[j],-b.anchorReactions[i].reaction[j]);});
test('higher loop changes stress and explicit sizing height remains authoritative',()=>{const a=solve({heightFt:8}),b=sizeLoopGeometry(base,{heightFt:25});assert.equal(b.heightFt,25);assert.equal(b.sizingMode,'USER_HEIGHT');assert.ok(b.stressPsi<a.stressPsi);});
test('invalid width and end restraint never become valid nominal stress',()=>{assert.equal(solve({widthFt:100}).stressPsi,null);assert.equal(solve({endRestraint:'CONTACT'}).stressPsi,null);});

import {calcLoopFromSpreadsheet} from '../spl2-bundle/js/spl2/spl2_loop_algo.js';
const workbook=(H,W=12,S=100,e=1.5)=>calcLoopFromSpreadsheet(S,40,H,W,8.625,.322,29,e,20000,27);
test('EMP R1 collapsed and overlapping worksheet loops cannot pass',()=>{
 for(const [H,W,S] of [[0,12,100],[.5,12,100],[10,1,100],[10,12,12],[10,12,13]]){const r=workbook(H,W,S);assert.equal(r.status,'NOT_APPLICABLE');assert.equal(r.max_stress,null);}
});
test('EMP R1 applicable worksheet retains numerical reference and signed force',()=>{
 const a=workbook(10),b=workbook(10,12,100,-1.5);near(a.Fx,963.4047413637896,1e-8);near(a.max_stress,9283.50224884066,1e-8);near(b.Fx,-a.Fx);near(b.max_stress,a.max_stress);
});
