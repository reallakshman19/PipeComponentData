import test from 'node:test';import assert from 'node:assert/strict';
import {solveCoupledFriction} from '../src/engine/frame/coupledFriction.js';
import {input,profiles,reference,flexibility} from './fixtures/eb19-curved-reference.mjs';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
function trial(profile,angle,sign=1,seed=0,permute=false){
 const e=reference(profile,.3,angle)[1],C=flexibility(e.k,e.count),F=input.loads[1],free=C.map((r,i)=>r.reduce((s,v,j)=>s+v*F[j],0)+(i<2?input.R*(e.thermal+e.pressure):0)),a=C[0][0]-C[0][1]**2/C[1][1]+1/input.kt,beta=-C[1][0]/C[1][1]*sign,n0=-free[1]/C[1][1],d=(free[0]-C[0][1]*free[1]/C[1][1])*sign,current=seed*sign;
 const p={slip:[d+a*current,0],current:[current,0],columns:[[a,0],[0,2*a]],normal:n0+beta*current,beta:[beta,0],mu:.3,toleranceN:1e-6};
 if(permute){p.slip.reverse();p.current.reverse();p.beta.reverse();p.columns=[[2*a,0],[0,a]];}
 const r=solveCoupledFriction(p);assert.ok(r);assert.equal(r.stick,false);near(r.force[permute?1:0],e.friction*sign);near(r.normalReactionN,e.N);near(Math.hypot(...r.force),.3*r.normalReactionN);assert.ok(Math.abs(r.residualN)<=1e-6);return r;
}
for(const p of profiles)test('coupled disk: '+p.id+' tensile stick / compressive slip',()=>{for(const a of [4,2,1])trial(p,a);});
test('coupled disk: signed tangent reversal',()=>trial(profiles[1],1,-1));
test('coupled disk: different starting forces preserve equilibrium',()=>{for(const f of [-100,-1000,1000])trial(profiles[1],1,1,f);});
test('coupled disk: permuted tangent basis',()=>trial(profiles[1],1,1,0,true));
test('coupled disk: serialized compliance and zero coupling fallback',()=>{const p={slip:[1,0],current:[0,0],columns:[[.01,0],[0,.01]],normal:1000,beta:[.2,0],mu:.3,toleranceN:1e-6};assert.deepEqual(solveCoupledFriction(p),solveCoupledFriction(JSON.parse(JSON.stringify(p))));assert.equal(solveCoupledFriction({...p,beta:[0,0]}),null);});
