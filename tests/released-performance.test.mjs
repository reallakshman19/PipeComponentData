import test from 'node:test';import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';
import {solveFlexibility} from '../src/engine/flexibility/solveFlexibility.js';
import {compileJoint} from '../src/engine/flexibility/junctionCompliance.js';
import {prismaticQuadrature,quadrature} from '../src/engine/flexibility/recovery.js';
const fix=Object.fromEntries(['x','y','z','rx','ry','rz'].map(k=>[k,{value:0}])),sec={E:200000,G:80000,A:1500,I:2000000,J:4000000},K=[0,2000,3000,400000,500000,600000],near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=1e-6*Math.max(1,Math.abs(y)),x+' != '+y);
function model(n,kind){const nodes=Array.from({length:n+1},(_,i)=>({id:String(i),xyz:[i*100,0,0],...(i===0?{supports:fix}:{}),...(i===n?{load:[100,0,0,0,0,0]}:{})})),members=Array.from({length:n},(_,i)=>({id:'P'+i,a:String(i),b:String(i+1),section:sec}));
 if(kind==='REDUNDANT')nodes[n].supports={x:{value:0,stiffness:500}};
 if(kind==='RELEASE'){const j=Math.floor(n/2),x=nodes[j].xyz;nodes.push({id:'J',xyz:x.slice(),supports:{x:{value:0}}});members[j].a='J';members.push({id:'J',a:String(j),b:'J',junction:compileJoint({id:'J',axis:[1,0,0],stiffness:K},x,x)});}
 return {units:'N-mm-MPa',nodes,members};
}
for(const n of [100,1000,5000])for(const kind of ['ROOTED','REDUNDANT','RELEASE'])test('E6 benchmark '+n+' '+kind,t=>{const start=performance.now(),r=solveFlexibility(model(n,kind)),ms=performance.now()-start,expected=kind==='ROOTED'?100*n*100/(sec.E*sec.A):kind==='REDUNDANT'?100/(sec.E*sec.A/(n*100)+500):100*(n-Math.floor(n/2))*100/(sec.E*sec.A);assert.ok(r.results,r.warnings.join(';'));near(r.results.nodeResults[String(n)].displacement[0],expected);near(r.results.diagnostics.equilibriumResidualScaledN,0);t.diagnostic(JSON.stringify({n,kind,ms,algorithm:r.results.diagnostics.algorithm,displacement:r.results.nodeResults[String(n)].displacement[0],nonzeros:r.results.diagnostics.equilibriumNonzeros??null}));});
test('E6 reduced sparse release exact dense parity all nodes',()=>{const p=model(10,'RELEASE'),a=solveFlexibility(p),b=solveFlexibility(p,{algorithm:'DENSE_FORCE_METHOD'});assert.ok(a.results&&b.results);for(const n of p.nodes)for(const k of ['displacement','rotation','reaction'])a.results.nodeResults[n.id][k].forEach((v,i)=>near(v,b.results.nodeResults[n.id][k][i]));});
test('E6 exact prismatic quadrature integrates powers through degree five',()=>{for(let p=0;p<=5;p++){let a=0,b=0;prismaticQuadrature(3,(x,w)=>a+=w*x**p);quadrature(3,(x,w)=>b+=w*x**p);near(a,3**(p+1)/(p+1));near(a,b);}});
