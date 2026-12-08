import { buildContactPath, solveFrozenContactConfiguration } from './contactPath.js';
// Axis-aligned unilateral contact with incremental Coulomb stick/slip.
const axes=['x','y','z'];
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const norm=v=>Math.hypot(...v);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export function resolveNodeContacts(nodes,settings,fixed){
  const contacts=[];
  for(const [i,node] of nodes.entries()){
    const override=settings.nodeOverrides?.[node.id]??{},single=override.contact??node.meta?.contact;
    const multiple=(override.contacts??node.meta?.contacts??[]).filter(c=>c.enabled!==false);
    const specs=[...(single&&single.enabled!==false?[single]:[]),...multiple];
    if(specs.length>1&&specs.some(c=>c.normalVector||Number(c.frictionCoefficient??0)!==0))throw Error('Multiple stops at '+node.id+' currently require frictionless global-axis normals.');
    const seen=new Set();
    for(const [j,spec] of specs.entries()){
      const axis=axes.indexOf(spec.normalAxis),sign=spec.normalSign??1;
      const gap=spec.gapMm??0,settlement=spec.settlementMm??0,mu=spec.frictionCoefficient??0,k=spec.normalStiffnessNPerMm??null;
      if(axis<0||![1,-1].includes(sign)||!finite(gap)||gap<0||!finite(settlement)||!finite(mu)||mu<0||(k!==null&&(!finite(k)||k<=0)))throw Error('Invalid unilateral contact properties at '+node.id);
      const normal=6*i+axis,tangents=axes.map((_,j)=>6*i+j).filter(d=>d!==normal&&!fixed.has(d));
      if(fixed.has(normal))throw Error('Contact normal duplicates a prescribed restraint at '+node.id+'; remove the bilateral normal restraint.');
      const key=axis+':'+sign;if(seen.has(key))throw Error('Duplicate stop direction at '+node.id);seen.add(key);
      const id=specs.length===1&&!multiple.length?node.id:node.id+':'+(spec.id??'stop'+(j+1));
      contacts.push({id,nodeId:node.id,axis,sign,normal,tangents,gap,settlement,plane:settlement-gap,mu,k,multiple:specs.length>1});
    }
    const own=contacts.filter(p=>p.nodeId===node.id);
    for(const p of own)for(const q of own)if(p.axis===q.axis&&p.sign===1&&q.sign===-1&&p.plane>=-q.plane)throw Error('Opposing stops need positive net clearance at '+node.id);
  }
  if(new Set(contacts.map(c=>c.id)).size!==contacts.length)throw Error('Duplicate contact ID.');
  return contacts;
}
function controls(settings){
  const c={steps:settings.contactLoadSteps??12,iterations:settings.contactMaxIterations??100,
    forceTol:settings.contactForceToleranceN??1e-5,dispTol:settings.contactDisplacementToleranceMm??1e-7,
    relaxation:settings.contactRelaxation??.5,maxCuts:settings.contactMaxStepCuts??6,path:settings.contactLoadPath??'MECHANICAL_THEN_THERMAL'};
  if(!Number.isInteger(c.steps)||c.steps<1||c.steps>1000||!Number.isInteger(c.iterations)||c.iterations<1||c.iterations>1000||
    !Number.isInteger(c.maxCuts)||c.maxCuts<0||c.maxCuts>12||![c.forceTol,c.dispTol,c.relaxation].every(x=>finite(x)&&x>0)||c.relaxation>1||
    !['PROPORTIONAL','MECHANICAL_THEN_THERMAL'].includes(c.path))throw Error('Invalid contact solver controls.');
  return c;
}
function targetLoads(rhs,mechanical,m,t){return rhs.map((v,i)=>m*mechanical[i]+t*(v-mechanical[i]));}
// Minimize 1/2 f^T C f + d^T f inside the Coulomb disk.
// C is the actual condensed tangential compliance of the current frame.
// The positive multiplier makes the sliding force antiparallel to slip.
export function solveFrictionDisk(C,d,limit){
  if(!d.length||limit<=0)return {force:d.map(()=>0),stick:false};
  const n=d.length;
  function candidate(lambda){
    if(n===1)return [-d[0]/(C[0][0]+lambda)];
    const a=C[0][0]+lambda,b=(C[0][1]+C[1][0])/2,e=C[1][1]+lambda,det=a*e-b*b;
    if(!(det>0))throw Error('Tangential compliance is not positive definite.');
    return [(-e*d[0]+b*d[1])/det,(b*d[0]-a*d[1])/det];
  }
  const trial=candidate(0);
  if(norm(trial)<=limit)return {force:trial,stick:true};
  let lo=0,hi=Math.max(...C.map((r,i)=>r[i]),norm(d)/limit,Number.EPSILON);
  while(norm(candidate(hi))>limit)hi*=2;
  for(let i=0;i<64;i++){const mid=(lo+hi)/2;if(norm(candidate(mid))>limit)lo=mid;else hi=mid;}
  return {force:candidate(hi),stick:false};
}
function solveStep({rhs,mechanical,fixed,spring,contacts,solve,multiply},previous,target,c){
  const applied=targetLoads(rhs,mechanical,target.m,target.t);
  const baseFixed=new Map([...fixed].map(([d,v])=>[d,v*target.t]));
  const states=contacts.map((p,i)=>({active:previous?previous.records[i].state!=='OPEN':!p.multiple,
    mode:p.mu>0&&p.tangents.length?'STICK':'BEARING',ref:p.tangents.map(d=>previous?.u[d]??0),force:p.tangents.map(()=>0)}));
  const complianceCache=new Map();
  for(let iteration=1;iteration<=c.iterations;iteration++){
    const loads=[...applied],constraints=new Map(baseFixed),stiffness=[...spring];
    contacts.forEach((p,i)=>{
      const s=states[i];if(!s.active)return;
      if(p.k===null)constraints.set(p.normal,p.sign*p.plane);
      else{stiffness[p.normal]+=p.k;loads[p.normal]+=p.k*p.sign*p.plane;}
      if(s.mode==='STICK')p.tangents.forEach((d,j)=>constraints.set(d,s.ref[j]));
      else if(s.mode==='SLIDE')p.tangents.forEach((d,j)=>loads[d]+=s.force[j]);
    });
    let solved;
    try{solved=solve(loads,constraints,stiffness);}catch(e){return {error:e.message,iterations:iteration};}
    const u=solved.u,product=multiply(u);
    const assembledModes=states.map(x=>x.active?x.mode:'OPEN').join('|');
    const ground=product.map((v,i)=>v-applied[i]+spring[i]*u[i]);
    let changed=false;
    const records=contacts.map((p,i)=>{
      const s=states[i],separation=p.sign*u[p.normal]-p.plane;
      const n=s.active?(p.k===null?p.sign*ground[p.normal]:-p.k*separation):0;
      const tangent=s.active&&s.mode!=='BEARING'?p.tangents.map(d=>ground[d]):p.tangents.map(()=>0);
      const slip=p.tangents.map((d,j)=>u[d]-s.ref[j]),limit=p.mu*Math.max(0,n);
      if(!s.active&&separation < -c.dispTol){
        s.active=true;s.mode=p.mu>0&&p.tangents.length?'STICK':'BEARING';s.force=s.force.map(()=>0);changed=true;
      }else if(s.active&&n < -c.forceTol){
        s.active=false;s.force=s.force.map(()=>0);changed=true;
      }else if(s.active&&s.mode==='STICK'&&norm(tangent)>limit+c.forceTol){
        s.mode='SLIDE';s.force=tangent.map(v=>limit*v/norm(tangent));changed=true;
      }else if(s.active&&s.mode==='SLIDE'){
        const key=assembledModes+':'+i;
        let C=complianceCache.get(key);
        if(!C){
          const zeroConstraints=new Map([...constraints].map(([d])=>[d,0]));
          const columns=p.tangents.map(d=>{const f=Array(u.length).fill(0);f[d]=1;const delta=solve(f,zeroConstraints,stiffness).u;return p.tangents.map(j=>delta[j]);});
          C=p.tangents.map((_,j)=>columns.map(col=>col[j]));complianceCache.set(key,C);
        }
        const d=slip.map((v,j)=>v-dot(C[j],s.force));
        const disk=solveFrictionDisk(C,d,limit);
        if(disk.stick){s.mode='STICK';changed=true;}
        else if(norm(disk.force.map((v,j)=>v-s.force[j]))>c.forceTol/2){
          // Full correction is exact for a single sliding contact at fixed normal
          // load; relax coupled contact iterations to limit active-set oscillation.
          const relax=contacts.length===1?1:c.relaxation;
          s.force=s.force.map((v,j)=>v+relax*(disk.force[j]-v));changed=true;
        }
      }
      const force=[0,0,0];
      if(s.active){force[p.axis]=p.sign*n;p.tangents.forEach((d,j)=>{force[d%6]=tangent[j];});}
      return {nodeId:p.nodeId,contactId:p.id,state:s.active?s.mode:'OPEN',normalReactionN:n,separationMm:separation,
        normalAxis:axes[p.axis],normalSign:p.sign,frictionCoefficient:p.mu,frictionLimitN:limit,
        tangentialReactionN:norm(tangent),forceN:force,slipIncrementMm:slip,
        normalSpringEnergyNmm:s.active&&p.k!==null?.5*p.k*separation**2:0,
        frictionWorkEstimateNmm:s.active?Math.max(0,-dot(tangent,slip)):0,
        // Residuals use independent equilibrium and contact constitutive quantities.
        normalLawResidualN:s.active&&p.k!==null?Math.abs(p.sign*ground[p.normal]-n):0,
        coneExcessN:s.active?Math.max(0,norm(tangent)-limit):0,
        slidingLawResidualN:s.active&&s.mode==='SLIDE'&&norm(slip)>c.dispTol?norm(tangent.map((v,j)=>v+limit*slip[j]/norm(slip))):0,
        penetrationResidualMm:!s.active||p.k===null?Math.max(0,-separation):0,
        tensileResidualN:Math.max(0,-n)};
    });
    if(changed)continue;
    const residuals={normalN:Math.max(0,...records.map(r=>Math.max(r.normalLawResidualN,r.tensileResidualN))),
      coneN:Math.max(0,...records.map(r=>r.coneExcessN)),slidingN:Math.max(0,...records.map(r=>r.slidingLawResidualN)),
      penetrationMm:Math.max(0,...records.map(r=>r.penetrationResidualMm))};
    if(Math.max(residuals.normalN,residuals.coneN,residuals.slidingN)>c.forceTol*2||residuals.penetrationMm>c.dispTol*2)continue;
    const contactForce=Array(u.length).fill(0);
    contacts.forEach((p,i)=>records[i].forceN.forEach((v,j)=>{contactForce[p.normal-p.axis+j]+=v;}));
    const reactions=product.map((v,i)=>baseFixed.has(i)?v-applied[i]:contactForce[i]-spring[i]*u[i]);
    const residual=product.reduce((m,v,i)=>Math.max(m,Math.abs(v-applied[i]-reactions[i])),0);
    return {solved,u,records,residuals,reactions,residual,constraints,applied,target,iterations:iteration,
      springEnergy:records.reduce((s,r)=>s+r.normalSpringEnergyNmm,0)};
  }
  return {error:'Contact active-set iteration did not converge.',iterations:c.iterations};
}
export function solveContactSystem(problem,settings={}){
  if(settings.frozenContactStates)return solveFrozenContactConfiguration(problem,settings.frozenContactStates);
  const c=controls(settings),seed=settings.contactRestartSeed??null;
  if(seed&&settings.contactLoadStages)throw Error('Restart stages use full new load vectors; do not combine with scaled history.');
  const stages=seed?[{m:1,t:1,stageId:'CONTINUED',checkpoint:true}]:buildContactPath(settings,c);
  let last=null,iterations=0,dissipation=seed?.frictionWorkEstimateNmm??0,accepted=0,attempts=0,failure=null;
  const trace=[],checkpoints=[];
  function advance(target,depth){
    const from=last?.target??{m:0,t:0};
    attempts++;
    const out=solveStep(problem,last??seed,target,c);iterations+=out.iterations;
    if(!out.error){
      last=out;accepted++;dissipation+=out.records.reduce((s,r)=>s+r.frictionWorkEstimateNmm,0);
      trace.push({mechanicalFactor:target.m,thermalFactor:target.t,iterations:out.iterations,states:Object.fromEntries(out.records.map(r=>[r.contactId??r.nodeId,r.state]))});return true;
    }
    failure=out.error;
    if(seed||depth>=c.maxCuts)return false;
    const mid={m:(from.m+target.m)/2,t:(from.t+target.t)/2,stageId:target.stageId};
    return advance(mid,depth+1)&&advance(target,depth+1);
  }
  let converged=true;
  for(const target of stages){
    if(!advance(target,0)){converged=false;break;}
    if(target.checkpoint)checkpoints.push({id:target.stageId,mechanicalFactor:target.m,thermalFactor:target.t,displacement:[...last.u],reaction:[...last.reactions],states:Object.fromEntries(last.records.map(r=>[r.contactId??r.nodeId,r.state])),frictionWorkEstimateNmm:dissipation});
  }
  if(!last)throw Error('No stable contact equilibrium found: '+failure);
  return {...last,converged,contactHistory:{path:seed?'DISCRETE_CONTINUATION':settings.contactLoadStages?'EXPLICIT_SEQUENCE':c.path,requestedSteps:stages.length,acceptedSteps:accepted,attempts,iterations,
    frictionWorkEstimateNmm:dissipation,mechanicalFactor:last.target.m,thermalFactor:last.target.t,trace,checkpoints,
    ...(converged?{}:{warning:failure})}};
}
