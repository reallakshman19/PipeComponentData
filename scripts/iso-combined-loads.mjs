// Signed loads for an external equilibrium check, independent of stress recovery.
export function combinedInputs(doc,caseFrames){
 const inputs=[];
 for(const [name,c] of Object.entries(caseFrames)){
  const frame=c.frame.results;
  for(const s of doc.segments){
   const id=s.id,profile=s.meta?.localSolid;
   if(!profile||profile.enabled===false)continue;
   const e=frame.elementResults[id],r=frame.rigidResults[id];
   const rec=e?.reducerRecovery??r?.sectionAssessment;
   if(!rec?.solid?.peak)throw Error(id+' local result missing');
   const x={name,id,type:s.type,profile,limit:c.members[id].allowableMPa,
    uniform:rec.solid.fine.uniform.stressMPa,tangential:rec.solid.fine.tangential.stressMPa,localMPa:rec.solid.stressMPa,retainedMPa:c.members[id].stressMPa,caseStatus:c.members[id].status};
   if(e){
    Object.assign(x,{L:e.lengthMm,pi:e.pressure.internalMPa,po:e.pressure.externalMPa??0,
     ends:e.localEndForces,q:e.distributedLoad,variation:e.distributedVariation});
   }else{
    const {startPointMm:a,endPointMm:b,forceAtRootN:F,momentAtRootNmm:M,mass}=r;
    Object.assign(x,{pi:rec.solid.internalMPa,po:rec.solid.externalMPa,
     a,b,F,M,weight:mass.force,center:mass.centerMm});
   }
   if(![x.pi,x.po,x.localMPa,x.limit].every(Number.isFinite))throw Error('Missing reference inputs on '+id);
   inputs.push(x);
  }
 }
 return inputs;
}
