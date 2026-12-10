// Minimum total movement within preserved adjacent baseline gaps and owner bounds.
export function targetedPositions(rows,a,b,extra,bounds){
 if(!Number.isFinite(extra)||extra<=0)return null;
 const ordered=rows.slice().sort((a,b)=>a.x_mm-b.x_mm||a.id.localeCompare(b.id)),xs=ordered.map(r=>r.x_mm),i0=ordered.findIndex(r=>r.id===a),j0=ordered.findIndex(r=>r.id===b);
 if(i0<0||j0<0||i0===j0||xs.some(x=>!Number.isFinite(x)))return null;
 const i=Math.min(i0,j0),j=Math.max(i0,j0),lo=ordered.map(r=>bounds[r.id]?.lo??r.x_mm),hi=ordered.map(r=>bounds[r.id]?.hi??r.x_mm);
 if(xs.some((x,k)=>x<lo[k]||x>hi[k]))return null;
 const leftCap=Math.min(...xs.slice(0,i+1).map((x,k)=>x-lo[k])),rightCap=Math.min(...xs.slice(j).map((x,k)=>hi[j+k]-x));
 const minLeft=Math.max(0,extra-rightCap),maxLeft=Math.min(extra,leftCap);if(minLeft>maxLeft+1e-9)return null;
 const leftCost=i+1,rightCost=xs.length-j,L=leftCost<rightCost?maxLeft:leftCost>rightCost?minLeft:Math.max(minLeft,Math.min(maxLeft,extra/2)),R=extra-L;
 const positions=Object.fromEntries(ordered.map((r,k)=>[r.id,xs[k]+(k<=i?-L:k>=j?R:0)]));
 return {positions,moved:ordered.filter((r,k)=>Math.abs(positions[r.id]-xs[k])>1e-9).map(r=>r.id),totalMovementMm:leftCost*L+rightCost*R};
}

// D32: source-required gaps permit surplus clearance to be consumed.
export function minimumOpeningPositions(rows,a,b,extra,bounds,requiredGaps){
 const finite=Number.isFinite,eps=1e-9;
 if(!finite(extra)||extra<=0||!Array.isArray(requiredGaps))return null;
 const ordered=rows.slice().sort((x,y)=>x.x_mm-y.x_mm||x.id.localeCompare(y.id)),xs=ordered.map(r=>r.x_mm),n=xs.length,index=new Map(ordered.map((r,i)=>[r.id,i]));
 const ai=index.get(a),bi=index.get(b);if(ai===undefined||bi===undefined||ai===bi||index.size!==n||xs.some(x=>!finite(x)))return null;
 const i=Math.min(ai,bi),j=Math.max(ai,bi),lo=ordered.map(r=>bounds[r.id]?.lo??r.x_mm),hi=ordered.map(r=>bounds[r.id]?.hi??r.x_mm);
 if(xs.some((x,k)=>!finite(lo[k])||!finite(hi[k])||x<lo[k]||x>hi[k]))return null;
 const edges=new Map();
 for(const g of requiredGaps){
  const x=index.get(g.leftId),y=index.get(g.rightId);if(x===undefined||y===undefined||x===y||!finite(g.spacing)||g.spacing<0)continue;
  const l=Math.min(x,y),r=Math.max(x,y),key=l+':'+r,old=edges.get(key);
  edges.set(key,{l,r,need:Math.max(old?.need??0,g.spacing)});
 }
 // Unknown adjacent gap cannot be consumed; use the actual old separation.
 for(let k=0;k<n-1;k++){const key=k+':'+(k+1);if(!edges.has(key))edges.set(key,{l:k,r:k+1,need:xs[k+1]-xs[k]});}
 const requested=edges.get(i+':'+j)?.need??0;extra=Math.max(extra,requested-(xs[j]-xs[i]));
 const links=[...edges.values()].map(e=>({...e,slack:Math.max(0,xs[e.r]-xs[e.l]-e.need)}));
 const dl=Array(n).fill(Infinity),dr=Array(n).fill(Infinity);dl[i]=0;dr[j]=0;
 for(let k=i-1;k>=0;k--)for(const e of links)if(e.l===k&&e.r<=i)dl[k]=Math.min(dl[k],dl[e.r]+e.slack);
 for(let k=j+1;k<n;k++)for(const e of links)if(e.r===k&&e.l>=j)dr[k]=Math.min(dr[k],dr[e.l]+e.slack);
 const leftCap=Math.min(...xs.slice(0,i+1).map((x,k)=>x-lo[k]+dl[k])),rightCap=Math.min(...xs.slice(j).map((x,k)=>hi[j+k]-x+dr[j+k]));
 const minL=Math.max(0,extra-rightCap),maxL=Math.min(extra,leftCap);if(minL>maxL+eps)return null;
 const splits=[minL,maxL,...dl.filter(finite),...dr.filter(finite).map(v=>extra-v)].filter(v=>v>=minL-eps&&v<=maxL+eps).map(v=>Math.max(minL,Math.min(maxL,v)));
 let best=null;
 for(const L of splits){const R=extra-L,values=xs.map((x,k)=>x-(k<=i?Math.max(0,L-dl[k]):0)+(k>=j?Math.max(0,R-dr[k]):0));
  if(values.some((x,k)=>x<lo[k]-eps||x>hi[k]+eps)||links.some(e=>values[e.r]-values[e.l]+eps<Math.min(e.need,xs[e.r]-xs[e.l])))continue;
  const moved=ordered.filter((r,k)=>Math.abs(values[k]-xs[k])>eps).map(r=>r.id),totalMovementMm=values.reduce((sum,x,k)=>sum+Math.abs(x-xs[k]),0);
  if(!best||totalMovementMm<best.totalMovementMm-eps||Math.abs(totalMovementMm-best.totalMovementMm)<=eps&&moved.length<best.moved.length)best={positions:Object.fromEntries(ordered.map((r,k)=>[r.id,values[k]])),moved,totalMovementMm};
 }
 return best;
}
