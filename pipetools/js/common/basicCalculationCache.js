// Per-owner, per-surface single-revision cache. Keep exact content identity, not mutable object identity.
import {solverInputKey} from '../network3d/solveCache.js';
import {solveLoop,solveRack} from '../bundle/bundleMath.js';
import {solveRackLayout} from '../sectionDesigner/layoutSolver.js';
import {solvePipeRack} from '../sectionDesigner/loopOrder.js';
import {buildRackProjectGeometry} from '../../../src/engine/rack/rackProject.js';
const owners=new WeakMap();
function run(owner,surface,payload,rows,solve){
 let surfaces=owners.get(owner);if(!surfaces){surfaces=new Map();owners.set(owner,surfaces);}
 const key=solverInputKey(surface,payload,rows),prior=surfaces.get(surface);
 if(prior?.key===key){prior.hits++;return {result:prior.result,reused:true,solves:prior.solves,hits:prior.hits,elapsedMs:0};}
 const start=performance.now(),result=solve(),elapsedMs=performance.now()-start,entry={key,result,solves:(prior?.solves??0)+1,hits:prior?.hits??0};
 surfaces.set(surface,entry);return {result,reused:false,solves:entry.solves,hits:entry.hits,elapsedMs};
}
export function basicBundleCalculation(owner,tab,b){
 const rows=b.pipeCatalogRows??[],payload=tab==='loop'?{units:b.units,loop:b.loop,globals:{ambientTemp:b.globals?.ambientTemp}}:{units:b.units,rackRows:b.rackRows,globals:b.globals};
 if(!['loop','rack'].includes(tab))throw Error('Unknown basic bundle surface');
 return run(owner,tab,payload,rows,()=>tab==='loop'?solveLoop(b):solveRack(b));
}
// Do not trust persisted derived results after source or input revisions. All solver inputs retained.
function rackInput(sd,assets){const {executionMode,executionPolicy,unitSystem,...globalSettings}=sd.globalSettings??{}, {catalogState,...data}=assets??{};return {lines:sd.lines,globalSettings,structuralSettings:sd.structuralSettings,assets:data};}
export function basicSectionLayout(owner,sd,assets){
 const p=rackInput(sd,assets);return run(owner,'section-layout',p,p.assets.componentRows??[],()=>solveRackLayout(p.lines,p.globalSettings,p.structuralSettings,p.assets));
}
export function basicSectionLoops(owner,sd,assets){
 const p=rackInput(sd,assets);return run(owner,'section-loops',p,p.assets.componentRows??[],()=>solvePipeRack(p.lines,p.globalSettings,p.globalSettings.methodology,{frictionFactor:p.globalSettings.frictionFactor},p.assets));
}
export function basicSectionGeometry(owner,sd,assets){
 const p=rackInput(sd,assets);return run(owner,'section-geometry',p,p.assets.componentRows??[],()=>buildRackProjectGeometry(p,p.assets));
}
