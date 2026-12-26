// Usage: node scripts/verify-iso-solids.mjs <folder with *-review.json files>
// Follow with python scripts/verify-iso-solids.py <same folder> (scikit-fem).
import fs from 'node:fs';
import path from 'node:path';
import {localSolid} from '../src/iso3d/solvers/engine/frame/localSolid.js';

const dir=process.argv[2],rows=[];
for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('-review.json'))){
 const {doc}=JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));
 const nodes=new Map(doc.nodes.map(n=>[n.id,n]));
 for(const s of doc.segments){
  const profile=s.meta?.localSolid;
  if(!profile||profile.enabled===false)continue;
  const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);
  const L=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const result=localSolid(profile,L,{internalMPa:1,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'},
   ()=>({axialN:0,transverseN:0,bendingResultantNmm:0,torsionNmm:0}));
  if(!Number.isFinite(result.stressMPa))throw Error(name+' / '+s.id+' '+result.warnings.join(' '));
  rows.push({model:name.split('_')[0],id:s.id,type:s.type,L,profile,peak:result.stressMPa});
 }
}
if(!rows.length)throw Error('No enabled profiles found');
fs.writeFileSync(path.join(dir,'benchmark-input.json'),JSON.stringify(rows));
console.log('Pressure profiles',rows.length);
