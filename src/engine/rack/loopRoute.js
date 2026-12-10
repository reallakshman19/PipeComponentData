// Build the existing loop as a physical route; coordinates in ft, arc metadata in mm.
const MM=304.8,sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),scale=(a,k)=>a.map(v=>v*k),unit=a=>scale(a,1/Math.hypot(...a));
export function buildLoopRoute({anchorFt:S,widthFt:W,heightFt:H,leftRunFt,elbowRadiusFt,guideLeftFt,guideRightFt,endRestraint='ANCHOR',bendFactorMethod}={}){
 const L=leftRunFt??(S-W)/2,R=S-W-L,r=elbowRadiusFt??0;
 if(![L,R,r].every(Number.isFinite)||L<=0||R<=0||r<0||H>0&&r>0&&!(r<L&&r<R&&2*r<W&&2*r<H))return {error:'Elbow radius/loop position leaves no positive tangent length; adjust geometry.'};
 const guides=[['GL',guideLeftFt,L-r,false],['GR',guideRightFt,R-r,true]];
 for(const [id,g,max] of guides)if(g!=null&&(!Number.isFinite(g)||g<=0||g>=(H>0?max:S)))return {error:id+' must lie strictly within its straight anchor-to-loop tangent.'};
 if(H===0&&guideLeftFt!=null&&guideRightFt!=null&&guideLeftFt+guideRightFt>=S)return {error:'Straight-run guides must be ordered and distinct.'};
 const nodes=[],segments=[],nodeOverrides={},point=(id,pos,type='free')=>{nodes.push({id,pos,type});return id;};
 let prev=point('N0',[0,0,0],'anchor'),count=0;
 const line=(id,pos,type='free')=>{const next=point(id,pos,type);segments.push({id:'S'+count++,startNode:prev,endNode:next});prev=next;};
 const guide=(id,g,right)=>{if(g==null)return;line(id,[right?S-g:g,0,0]);nodeOverrides[id]={restraint:{x:false,y:true,z:true,rx:false,ry:false,rz:false}};};
 guide('GL',guideLeftFt,false);
 if(H>0){const p=[[0,0,0],[L,0,0],[L,H,0],[L+W,H,0],[L+W,0,0],[S,0,0]];
  for(let i=1;i<5;i++){const c=p[i];if(!r){line('C'+i,c);continue;}const incoming=unit(sub(c,p[i-1])),outgoing=unit(sub(p[i+1],c)),a=add(c,scale(incoming,-r)),b=add(c,scale(outgoing,r)),center=add(a,scale(outgoing,r)),sign=Math.sign(incoming[0]*outgoing[1]-incoming[1]*outgoing[0]);line('E'+i+'A',a);const end=point('E'+i+'B',b);segments.push({id:'E'+i,type:'ELBOW',startNode:prev,endNode:end,meta:{arc:{centerMm:scale(center,MM),normal:[0,0,1],sweepRad:sign*Math.PI/2},...(bendFactorMethod?{bendFactorMethod,bendPressureCorrection:'NO'}:{})}});prev=end;}
 }
 guide('GR',guideRightFt,true);line('END',[S,0,0],endRestraint.toLowerCase());
 return {nodes,segments,nodeOverrides,leftRunFt:L,centerlineLengthFt:S+2*H-(H>0?4*r*(2-Math.PI/2):0),elbowCount:H>0&&r>0?4:0};
}
