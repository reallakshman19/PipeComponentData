import test from 'node:test';import assert from 'node:assert/strict';
import {integratedCases} from '../src/validation/professionalIntegratedModels.js';
import {independentSystem,compareIntegrated} from '../src/validation/independentIntegratedFrame.js';
import {independentCut,independentDisplacedPoint,compareRackGroups,stationKeys,compareStationSeries,compareDeformedSeries} from '../src/validation/independentIntegratedStations.js';
import {stationMembers,stationPlotSeries} from '../src/engine/frame/stationResults.js';
import {reactionSchedule} from '../src/engine/frame/staticResults.js';
import {rackGroupWrenches} from '../src/engine/frame/rackGroupWrench.js';
import {displacedPath} from '../pipetools/js/network3d/physicalPath.js';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
test('EB07 independently assembled full 3D integrated systems and all signed end actions',()=>{
 const evidence=[];for(const b of integratedCases){const ref=independentSystem(b),actual=solvePipingLoadCasesKernel({geometry:structuredClone(b.geometry),baseSettings:structuredClone(b.baseSettings),cases:structuredClone(b.caseDefinitions),ranges:[]}),rows=compareIntegrated(b,ref,actual);evidence.push({id:b.id,status:actual.status,nodes:b.geometry.nodes.length,members:b.geometry.segments.length,cases:b.caseDefinitions.length,matched:rows.filter(x=>x.passed).length,total:rows.length,failures:rows.filter(x=>!x.passed).slice(0,30),independentResidual:Math.max(...ref.cases.map(x=>x.maxFreeResidual)),independentEquilibrium:Math.max(...ref.cases.flatMap(x=>x.globalEquilibrium.map(Math.abs)))});}
 console.log('EB07_INTEGRATED '+JSON.stringify(evidence));assert.ok(evidence.every(x=>x.total>0&&x.matched===x.total&&x.independentResidual<.005&&x.independentEquilibrium<.1));
});

test('EB07 independent station cuts, exact deformed members and common-origin rack loads',()=>{const evidence=[];for(const b of integratedCases){const ref=independentSystem(b),actual=solvePipingLoadCasesKernel({geometry:b.geometry,baseSettings:b.baseSettings,cases:b.caseDefinitions,ranges:[]}),frames=Object.fromEntries(Object.entries(actual.results.cases).map(([id,c])=>[id,c.frame])),rack=rackGroupWrenches(b.geometry,reactionSchedule(b.geometry,frames));let stations=0,stationFail=0,curves=0,curveFail=0,maxCurveError=0;const failures=[],groups=[];for(const h of ref.cases){const frame=frames[h.id],members=new Map(stationMembers(frame).map(m=>[m.id,m]));groups.push(...compareRackGroups(b,h,rack));for(const s of b.geometry.segments){const m=members.get(s.id),e=frame.results.elementResults[s.id];if(!m||!e){stationFail++;continue;}for(const [i,key] of stationKeys.entries()){const series=stationPlotSeries(m,key,8).series;const checked=compareStationSeries(h.memberResults[s.id],e.localAxes,key,series,8);stations+=series.flatMap(x=>x.points).length;for(const row of checked.filter(x=>!x.passed)){stationFail++;if(failures.length<5)failures.push({case:h.id,id:s.id,key,...row});}}const points=displacedPath(s,frame,1,8),checked=compareDeformedSeries(b,h,s,points,8);curves+=points.length;for(const row of checked){maxCurveError=Math.max(maxCurveError,row.error??Infinity);if(!row.passed){curveFail++;if(failures.length<5)failures.push({case:h.id,id:s.id,...row});}}}}evidence.push({id:b.id,stations,stationFail,curves,curveFail,maxCurveError,rackChecks:groups.length,rackFail:groups.filter(x=>!x.passed).length,failures});}console.log('EB07_STATIONS '+JSON.stringify(evidence));assert.ok(evidence.every(x=>x.stations>0&&x.curves>0&&x.stationFail===0&&x.curveFail===0&&x.rackFail===0));});

test('EB07 actual-result checker rejects seven consequential seeded defects',()=>{
 const b=integratedCases[0],ref=independentSystem(b),actual=solvePipingLoadCasesKernel({geometry:b.geometry,baseSettings:b.baseSettings,cases:b.caseDefinitions,ranges:[]}),frames=Object.fromEntries(Object.entries(actual.results.cases).map(([id,c])=>[id,c.frame])),rack=rackGroupWrenches(b.geometry,reactionSchedule(b.geometry,frames)),h=ref.cases.find(c=>c.id==='BENCH'),frame=frames.BENCH;
 const member=b.geometry.segments.find(s=>s.id==='P0'),m=stationMembers(frame).find(m=>m.id===member.id),e=frame.results.elementResults[member.id],series=stationPlotSeries(m,'shearZN',8).series,curve=displacedPath(member,frame,1,8),bad=x=>x.some(r=>!r.passed),station=x=>compareStationSeries(h.memberResults[member.id],e.localAxes,'shearZN',x,8),deformed=x=>compareDeformedSeries(b,h,member,x,8),group=x=>compareRackGroups(b,h,x),row=rack.find(r=>r.caseId==='BENCH'&&Math.abs(r.forceN?.[2]??0)>1),mutate=fn=>rack.map(r=>r===row?fn(structuredClone(r)):r);
 assert.ok(row&&series.length&&curve.length===9);assert.ok(!bad(group(rack))&&!bad(station(series))&&!bad(deformed(curve)));
 const cases=[
 ['CF1 reversed rack force',()=>bad(group(mutate(r=>({...r,forceN:r.forceN.map(v=>-v)}))))],
 ['CF2 omitted moment transport / wrong datum',()=>bad(group(mutate(r=>({...r,pointMm:[1,0,0]}))))],
 ['CF3 wrong signed station force',()=>bad(station(series.map(s=>({...s,points:s.points.map(p=>({...p,value:p.value+1000}))}))))],
 ['CF4 omitted member interior displacement',()=>bad(deformed(curve.map((p,i)=>i===4?[p[0],p[1],p[2]+.1]:p)))],
 ['CF5 stale case station record',()=>bad(station(stationPlotSeries(stationMembers(frames.THERMAL).find(m=>m.id===member.id),'shearZN',8).series))],
 ['GF1 missing station',()=>bad(station(series.map(s=>({...s,points:s.points.slice(0,-1)}))))],
 ['GF2 duplicate rack contributor',()=>bad(group(mutate(r=>({...r,contributors:[...r.contributors,r.contributors[0]]}))))]
 ];
 const outcomes=cases.map(([id,run])=>({id,passed:run()}));console.log('EB07_FALSIFIERS '+JSON.stringify(outcomes));assert.ok(outcomes.every(x=>x.passed));
});
