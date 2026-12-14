import {professionalSupportCases} from '../../src/validation/professionalSupportReferences.js';
import {dimensions,scenarios,multisupportReference} from './eb16-multisupport-reference.mjs';
export function multisupportCases(){
 const cases=scenarios.flatMap(s=>[.3,0].map(mu=>({s,mu,kt:dimensions.kt})));const base=scenarios[0];cases.push({s:{id:'REVERSED',loads:base.loads.map(([a,b,c,d])=>[-a,-b,c,d])},mu:.3,kt:dimensions.kt},{s:{...base,id:'SOFT-TANGENT'},mu:.3,kt:50000},{s:{...base,id:'REORDER'},mu:.3,kt:dimensions.kt,reorder:true});
 return cases.map(({s,mu,kt,reorder})=>{
  const b=structuredClone(professionalSupportCases.find(x=>x.id==='SB-15B')),id='EB16-'+s.id+(mu?'‑FRICTION':'‑FRICTIONLESS');
  b.id=id.replaceAll('‑','-');b.geometry.nodes.push({...b.geometry.nodes[1],id:'C',x:2*dimensions.L});
  b.geometry.segments.push({...structuredClone(b.geometry.segments[0]),id:'Q',startNodeId:'B',endNodeId:'C'});
  b.baseSettings.contacts=['B','C'].map(nodeId=>({...b.baseSettings.contacts[0],id:'REST-'+nodeId,nodeId,frictionCoefficient:mu,tangentialStiffnessNPerMm:kt}));
  b.caseDefinitions=s.loads.map(([x1,x2,n1,n2],i)=>({id:'LOAD'+(i+1),category:'OPERATING',settingsBasis:'RESOLVED',settings:{...structuredClone(b.baseSettings),nodeOverrides:{B:{loads:{x:x1,y:0,z:-n1}},C:{loads:{x:x2,y:0,z:-n2}}}}}));
  b.steps=b.caseDefinitions.map((c,i)=>({...c,id:'STEP'+(i+1)}));
  if(reorder){b.geometry.nodes.reverse();b.geometry.segments.reverse();}
  return {b,mu,scenario:s,expected:multisupportReference({...dimensions,kt,mu,loads:s.loads})};
 });
}
export function exportComparisons(data,expected){
 const rows=[],add=(key,expected,actual,tol)=>rows.push({key,expected,actual,passed:typeof expected==='string'?actual===expected:Number.isFinite(actual)&&Math.abs(actual-expected)<=tol});
 for(let i=0;i<expected.length;i++){
  const s=data?.results?.steps?.[i],e=expected[i];
  add(e.step+'/status','CALCULATED',s?.status,0);add(e.step+'/identity',e.step,s?.id,0);
  for(const [j,node] of ['B','C'].entries()){
   const t=s?.transitions?.find(t=>t.nodeId===node&&t.id==='REST-'+node),p=e.step+'/'+node+'/';
   add(p+'mode',e.mode[j],t?.to,0);
   for(const [k,v,w,tol] of [['N',e.normal[j],t?.normalReactionN,1e-6],['Fx',e.friction[j],t?.frictionGlobalN?.[0],1e-6],['ux',e.u[j],t?.displacementMm?.[0],1e-9],['uz',e.z[j],t?.displacementMm?.[2],1e-9],['plastic',e.plastic[j],t?.plasticReferenceMm?.[0],1e-9],['work',e.increment[j],t?.incrementalDissipationNmm,1e-8],['energy',e.energy[j],t?.tangentialSpringEnergyNmm,1e-8]])add(p+k,v,w,tol);
  }
  add(e.step+'/cumulative',e.work,s?.totalDissipationNmm,1e-8);
  e.anchor.forEach((v,j)=>add(e.step+'/anchor/'+j,v,s?.frame?.results?.nodeResults?.A?.reaction?.[j],1e-5));
 }
 return rows;
}
