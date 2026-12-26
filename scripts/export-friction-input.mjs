import fs from 'node:fs';
import {evaluateIsoReadiness} from '../src/iso3d/isoSolverCompiler.js';
import {solveSpatialFrameKernel} from '../src/iso3d/solvers/engine/frame/solveSpatialFrame.js';
import {resolveContactSpecs} from '../src/iso3d/solvers/engine/frame/contactSpecs.js';
import {isoMaterialInputs,isoMaterialCode} from '../src/iso3d/isoMaterialLibrary.js';
const packs={};function materialConfig(doc,c){
for(let seg of doc.segments){const code=isoMaterialCode(seg,c.materialDataCode);packs[code]??=JSON.parse(fs.readFileSync('pipetools/data/iso-materials/v1/code-'+code+'.json'))}
const m=isoMaterialInputs(doc,packs,c.materialDataCode);return {...c,bundledMaterialRegistry:m.registry,bundledMaterialAssignments:m.assignments,bundledMaterialIssues:m.issues};}
const [dir,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const projects=fs.readdirSync(dir).filter(n=>n.endsWith('-cycle.json'));
if(!projects.length)throw Error('Expected verified *-cycle.json inputs');
for(const file of projects){
 const {doc,solverConfig}=JSON.parse(fs.readFileSync(dir+'/'+file));
 const {geometry,baseSettings,ready}=evaluateIsoReadiness(doc,'spatial-frame-3d',materialConfig(doc,solverConfig));
 if(!ready)throw Error('Input blocked');
 const stop=new Error('export complete');
 try{solveSpatialFrameKernel(geometry,{...baseSettings,inspectFrameInput:({nodes,els,links,fixed,spring,rhs,mechanical,thermalLift,constraints})=>{
 if(thermalLift||constraints.length||geometry.junctions?.length)throw Error('Unsupported boundary');
 const data={nodes:nodes.map(({id,x,y,z})=>[id,x,y,z]),fixed:[...fixed],spring,rhs,mechanical,
 links:links.map(s=>[s.startNodeId,s.endNodeId]),contacts:resolveContactSpecs(nodes,baseSettings),
 elements:els.map(({s,ix,T,kl,pl,L,thermalStrain,eigenstrainNodal})=>({id:s.id,ix,T,kl,pl,L,thermalStrain,eigenstrainNodal}))};
 console.log(file,nodes.length,links.length,fixed.size,els.length);
 const schedule=file.replace('-cycle.json','-schedule.json');
 if(dir!==out)fs.copyFileSync(dir+'/'+schedule,out+'/'+schedule);
 fs.writeFileSync(out+'/'+file.replace('-cycle.json','-deck.json'),JSON.stringify(data));throw stop;
 }});}catch(e){if(e!==stop)throw e;}
}
