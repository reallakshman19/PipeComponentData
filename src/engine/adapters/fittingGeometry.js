const add=(a,b)=>a.map((x,i)=>x+b[i]);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const scale=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a);
const unit=a=>scale(a,1/norm(a));
const coord=n=>[n.x,n.y,n.z];
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const positive=x=>Number.isFinite(x)&&x>0;
export function arcFromTangentIntersection(a,b,intersection,radius,tolerance=1){
  if(!point(a)||!point(b)||!point(intersection)||!positive(radius))return null;
  const v=sub(a,intersection),w=sub(b,intersection),l=norm(v),m=norm(w);
  if(!positive(l)||!positive(m)||Math.abs(l-m)>tolerance)return null;
  const u=unit(v),z=unit(w),cos=Math.max(-1,Math.min(1,dot(u,z))),half=Math.acos(cos)/2;
  if(!(half>1e-6&&half<Math.PI/2-1e-6))return null;
  if(Math.abs(l*Math.tan(half)-radius)>tolerance)return null;
  return {centerMm:add(intersection,scale(unit(add(u,z)),l/Math.cos(half)))};
}
export function expandFittingGeometry(geometry,settings={}){
  const nodes=[...(geometry.nodes??[])],byId=new Map(nodes.map(n=>[n.id,n])),segments=[],warnings=[...(geometry.diagnostics??[])];
  function warn(s,code,message){warnings.push({severity:'WARNING',code,entityId:s.id,message});}
  function addNode(id,p){if(byId.has(id))throw Error('Generated fitting node ID collision: '+id);const n={id,x:p[0],y:p[1],z:p[2],restraint:'FREE'};nodes.push(n);byId.set(id,n);return id;}
  for(const s of geometry.segments??[]){
    const a=byId.get(s.startNodeId),b=byId.get(s.endNodeId),m=s.meta??{};
    if(!a||!b||m.discretizedFitting){segments.push(s);continue;}
    const p=coord(a),q=coord(b);
    let points=[],count=0,developedLength=null,kind=null,arcNormal=null,arcRadius=null;
    if(['ELBOW','BEND','ARC'].includes(s.type)){
      const arc=m.arc;
      if(!arc||!point(arc.centerMm)){warn(s,'BEND_CHORD_ONLY','Bend geometry not specified; nominal straight chord, no ovalization model.');segments.push(s);continue;}
      const u=sub(p,arc.centerMm),v=sub(q,arc.centerMm),r=norm(u),r2=norm(v),n=cross(u,v);
      const tol=settings.arcGeometryToleranceMm??1e-3;
      if(!positive(r)||Math.abs(r-r2)>tol||norm(n)<1e-10*r*r){warn(s,'INVALID_BEND_ARC','Arc radius or plane inconsistent; chord retained for editing.');segments.push(s);continue;}
      const x=unit(u),axis=unit(n),y=cross(axis,x),angle=Math.atan2(dot(v,y),dot(v,x));
      const maxAngle=settings.arcMaxAngleDeg??10;
      if(!(positive(maxAngle)&&maxAngle<=90))throw Error('arcMaxAngleDeg must be in (0,90].');
      count=Math.max(2,Math.ceil(Math.abs(angle)*180/Math.PI/maxAngle));
      if(count>720)throw Error('Arc subdivision exceeds 720 elements; adjust angular increment.');
      for(let i=1;i<count;i++){const t=angle*i/count;points.push(add(arc.centerMm,scale(add(scale(x,Math.cos(t)),scale(y,Math.sin(t))),r)));}
      developedLength=r*Math.abs(angle);kind='ARC';arcNormal=axis;arcRadius=r;
      warn(s,'BEND_FRAME_APPROXIMATION','Curved centreline represented by converging straight frame elements; shell ovalization and code SIF require explicit or screening flexibility properties.');
    }else if(s.type==='REDUCER'){
      const od=m.pipe?.od_mm??m.od_mm??s.diameter,wall=m.pipe?.wall_mm??m.wall_mm??s.thickness;
      if(![od,wall,m.outletOdMm,m.outletWallMm].every(positive)||2*wall>=od||2*m.outletWallMm>=m.outletOdMm){segments.push(s);continue;}
      count=settings.reducerSubdivisions??8;
      if(!Number.isInteger(count)||count<1||count>256)throw Error('reducerSubdivisions must be 1–256.');
      for(let i=1;i<count;i++)points.push(add(p,scale(sub(q,p),i/count)));
      developedLength=norm(sub(q,p));kind='TAPER';
      warn(s,'REDUCER_FRAME_APPROXIMATION','Taper uses local circular sections; local transition stress concentration not represented.');
    }else {segments.push(s);continue;}
    const ids=[a.id,...points.map((pt,i)=>addNode(`${s.id}:F${i+1}`,pt)),b.id];
    for(let i=0;i<count;i++){
      const child={...s,id:`${s.id}:F${i+1}`,startNodeId:ids[i],endNodeId:ids[i+1],meta:{...m,sourceMemberId:s.id,discretizedFitting:kind,massLengthMm:developedLength/count}};
      if(Number.isFinite(m.massKg))child.meta.massKg=m.massKg/count;
      if(kind==='ARC'){child.meta.localZDirection=arcNormal;child.meta.bendRadiusMm=arcRadius;}
      if(m.massCenter||m.rigidEndOffsetsMm)throw Error('Rigid end offsets or a single component CG require an undiscretized straight body: '+s.id);
      if(kind==='TAPER'){
        const od=m.pipe?.od_mm??m.od_mm??s.diameter,wt=m.pipe?.wall_mm??m.wall_mm??s.thickness;
        const at=t=>[od+(m.outletOdMm-od)*t,wt+(m.outletWallMm-wt)*t];
        const [od0,t0]=at(i/count),[od1,t1]=at((i+1)/count),[mid,tm]=at((i+0.5)/count);
        const area=(d,t)=>Math.PI*t*(d-t),bore=(d,t)=>Math.PI*(d-2*t)**2/4;
        child.type='PIPE';child.diameter=mid;child.thickness=tm;
        child.meta={...child.meta,originalFittingType:'REDUCER',pipe:{...m.pipe,od_mm:mid,wall_mm:tm},od_mm:mid,wall_mm:tm,
          exactMassAreaMm2:(area(od0,t0)+4*area(mid,tm)+area(od1,t1))/6,
          exactFluidAreaMm2:(bore(od0,t0)+4*bore(mid,tm)+bore(od1,t1))/6};
      }
      segments.push(child);
    }
  }
  return {...geometry,nodes,segments,diagnostics:warnings};
}
