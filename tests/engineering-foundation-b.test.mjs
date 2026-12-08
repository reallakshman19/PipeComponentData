import test from 'node:test';
import assert from 'node:assert/strict';
import { solveGc3dKernel } from '../src/engine/screening/gc3d.js';
const nodes={A:{pos:[0,0,0],type:'anchor'},B:{pos:[20,0,0],type:'free'},C:{pos:[20,40,0],type:'anchor'}};
const edges=[{id:'1',startNode:'A',endNode:'B'},{id:'2',startNode:'B',endNode:'C'}];
const solve=(n,s)=>solveGc3dKernel({unit:'ft',includeSIF:false,nodes:n,segments:s,params:{tOperate:300,od_in:8.625,wt_in:0.322}});
const stress=r=>Math.max(...r.results.legResults.map(x=>x.SE_psi));
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
test('thermal frame invariant to subdivision, rotation and free expansion',()=>{
 const base=solve(nodes,edges);assert.ok(stress(base)>0);
 const split=solve({...nodes,D:{pos:[10,0,0],type:'free'}},[{id:'1a',startNode:'A',endNode:'D'},{id:'1b',startNode:'D',endNode:'B'},edges[1]]);
 near(stress(split),stress(base));
 const rot=Object.fromEntries(Object.entries(nodes).map(([k,n])=>[k,{...n,pos:[(n.pos[0]-n.pos[1])/Math.SQRT2,(n.pos[0]+n.pos[1])/Math.SQRT2,0]}]));
 near(stress(solve(rot,edges)),stress(base));
 near(stress(solve(Object.fromEntries(Object.entries(nodes).map(([k,n])=>[k,{...n,type:'free'}])),edges)),0,1e-5);
});
