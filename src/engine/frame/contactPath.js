const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function buildContactPath(settings,controls){
  const explicit=settings.contactLoadStages;
  const targets=explicit??(controls.path==='MECHANICAL_THEN_THERMAL'?[{m:1,t:0},{m:1,t:1}]:[{m:1,t:1}]);
  if(!Array.isArray(targets)||!targets.length||targets.length>1000)throw Error('Load history needs 1–1000 explicit stages.');
  let prev={m:0,t:0};const stages=[];
  for(const [i,s] of targets.entries()){
    const m=s.m??s.mechanicalFactor,t=s.t??s.thermalFactor,n=s.steps??controls.steps;
    if(!finite(m)||m<0||!finite(t)||!Number.isInteger(n)||n<1||n>1000)throw Error('Invalid load history stage '+(i+1));
    for(let j=1;j<=n;j++)stages.push({m:prev.m+(m-prev.m)*j/n,t:prev.t+(t-prev.t)*j/n,stageId:s.id??String(i+1),checkpoint:j===n});
    prev={m,t};
  }
  return stages;
}
export function solveFrozenContactConfiguration({rhs,fixed,spring,contacts,solve,multiply},configuration){
  const constraints=new Map(fixed),stiffness=[...spring],loads=[...rhs];
  for(const p of contacts){
    const state=configuration[p.id];
    if(!state||!['OPEN','BEARING','STICK','SLIDE'].includes(state))throw Error('Missing operating contact state at '+p.id);
    if(state==='OPEN')continue;
    if(p.k===null)constraints.set(p.normal,0);else stiffness[p.normal]+=p.k;
    if(state==='STICK')for(const d of p.tangents)constraints.set(d,0);
  }
  const solved=solve(loads,constraints,stiffness),u=solved.u,product=multiply(u);
  const reactions=product.map((v,i)=>constraints.has(i)?v-loads[i]:-stiffness[i]*u[i]);
  const records=contacts.map(p=>{
    const state=configuration[p.id],force=[0,0,0];
    if(state!=='OPEN'){
      force[p.axis]=p.k===null?reactions[p.normal]+spring[p.normal]*u[p.normal]:-p.k*u[p.normal];
      if(state==='STICK')for(const d of p.tangents)force[d%6]=reactions[d]+spring[d]*u[d];
    }
    return {nodeId:p.nodeId,contactId:p.id,state,forceN:force,normalReactionN:p.sign*force[p.axis],separationMm:p.sign*u[p.normal],
      tangentialReactionN:Math.hypot(...p.tangents.map(d=>force[d%6])),frictionLimitN:null,normalAxis:['x','y','z'][p.axis],normalSign:p.sign,
      normalSpringEnergyNmm:p.k!==null&&state!=='OPEN'?.5*p.k*u[p.normal]**2:0};
  });
  const residual=product.reduce((m,v,i)=>Math.max(m,Math.abs(v-loads[i]-reactions[i])),0);
  return {solved,u,records,reactions,residual,constraints,applied:loads,target:{m:1,t:1},converged:true,residuals:null,
    springEnergy:records.reduce((s,r)=>s+r.normalSpringEnergyNmm,0),contactHistory:{path:'FROZEN_OPERATING_TANGENT',mechanicalFactor:1,thermalFactor:1,acceptedSteps:1,iterations:1,frictionWorkEstimateNmm:0,trace:[]}};
}
