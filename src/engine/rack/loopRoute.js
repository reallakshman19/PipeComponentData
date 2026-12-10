// Single physical plan route, used by solver, drawing and developed length.
const MM=304.8,sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),scale=(a,k)=>a.map(v=>v*k),unit=a=>scale(a,1/Math.hypot(...a));
export function buildLoopRoute({anchorFt:S,widthFt:W,heightFt:H,leftRunFt,elbowRadiusFt,guideLeftFt,guideRightFt,endRestraint='ANCHOR',bendFactorMethod,shape='U'}={}){
 if(!['L','Z','U'].includes(shape)||!Number.isFinite(S)||S<=0||!Number.isFinite(H)||H<0)return {error:'Invalid route shape or projected dimensions.'};
 const r=elbowRadiusFt??0,L=shape==='U'?(leftRunFt??(S-W)/2):shape==='Z'?(leftRunFt??S/2):S;
 if(!Number.isFinite(r)||r<0)return {error:'Invalid elbow radius.'};
 if(H>0&&(!Number.isFinite(L)||L<=0||shape==='U'&&(!Number.isFinite(W)||W<=0||L+W>=S)||shape==='Z'&&L>=S))return {error:'Loop position leaves no positive tangent length.'};
 const p=H===0?[[0,0,0],[S,0,0]]:shape==='L'?[[0,0,0],[S,0,0],[S,H,0]]:shape==='Z'?[[0,0,0],[L,0,0],[L,H,0],[S,H,0]]:[[0,0,0],[L,0,0],[L,H,0],[L+W,H,0],[L+W,0,0],[S,0,0]];
 const lengths=p.slice(1).map((b,i)=>Math.hypot(...sub(b,p[i]))),bends=p.length-2;
 if(lengths.some((v,i)=>!(v>r*(Number(i>0)+Number(i<lengths.length-1)))))return {error:'Elbow radius/loop position leaves no positive tangent length; adjust geometry.'};
 const first=unit(sub(p[1],p[0])),last=unit(sub(p.at(-1),p.at(-2)));
 for(const [id,g,max] of [['GL',guideLeftFt,lengths[0]-(bends?r:0)],['GR',guideRightFt,lengths.at(-1)-(bends?r:0)]])if(g!=null&&(!Number.isFinite(g)||g<=0||g>=max))return {error:id+' must lie strictly within its straight anchor-to-loop tangent.'};
 if(!bends&&guideLeftFt!=null&&guideRightFt!=null&&guideLeftFt+guideRightFt>=S)return {error:'Straight-run guides must be ordered and distinct.'};
 const nodes=[],segments=[],nodeOverrides={},point=(id,pos,type='free')=>{nodes.push({id,pos,type});return id;};
 let prev=point('N0',p[0],'anchor'),count=0;
 const line=(id,pos,type='free')=>{const next=point(id,pos,type);segments.push({id:'S'+count++,startNode:prev,endNode:next});prev=next;};
 const guide=(id,g,end,direction)=>{if(g==null)return;line(id,add(end,scale(direction,g)));nodeOverrides[id]={restraint:{x:Math.abs(direction[0])<.5,y:Math.abs(direction[1])<.5,z:true,rx:false,ry:false,rz:false}};};
 guide('GL',guideLeftFt,p[0],first);
 for(let i=1;i<p.length-1;i++){
  const c=p[i];if(!r){line('C'+i,c);continue;}
  const incoming=unit(sub(c,p[i-1])),outgoing=unit(sub(p[i+1],c)),a=add(c,scale(incoming,-r)),b=add(c,scale(outgoing,r)),center=add(a,scale(outgoing,r)),sign=Math.sign(incoming[0]*outgoing[1]-incoming[1]*outgoing[0]);
  line('E'+i+'A',a);const end=point('E'+i+'B',b);
  segments.push({id:'E'+i,type:'ELBOW',startNode:prev,endNode:end,meta:{arc:{centerMm:scale(center,MM),normal:[0,0,1],sweepRad:sign*Math.PI/2},...(bendFactorMethod?{bendFactorMethod,bendPressureCorrection:'NO'}:{})}});prev=end;
 }
 guide('GR',guideRightFt,p.at(-1),scale(last,-1));line('END',p.at(-1),endRestraint.toLowerCase());
 return {nodes,segments,nodeOverrides,shape:H===0?'STRAIGHT':shape,leftRunFt:L,centerlineLengthFt:lengths.reduce((a,b)=>a+b,0)-bends*r*(2-Math.PI/2),elbowCount:r>0?bends:0};
}
