// Numerical adaptive sampling, not a certified continuous or swept bound.
// Reuse the owner's existing clearance subdivision setting; no engineering default.
export function refineDisplacedInterval(at,t0,t1,radius,samples){
 const cache=new Map(),point=t=>{if(!cache.has(t))cache.set(t,at(t));return cache.get(t)},valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
 const depthLimit=Math.ceil(Math.log2(Math.max(1,samples))),tolerance=radius/(samples*samples),cuts=[];
 function visit(lo,hi,depth){
  const ts=[lo,lo+(hi-lo)/4,(lo+hi)/2,hi-(hi-lo)/4,hi],p=ts.map(point);
  if(!p.every(valid))return false;
  const scale=Math.max(1,...p.flat().map(Math.abs)),roundoff=64*Number.EPSILON*scale;
  const dev=Math.max(...p.slice(1,4).map((v,k)=>Math.hypot(...v.map((x,c)=>x-p[0][c]-(p[4][c]-p[0][c])*(k+1)/4))));
  if(dev<=roundoff){cuts.push(lo,hi);return true;}
  if(dev>tolerance&&depth<depthLimit)return visit(lo,ts[2],depth+1)&&visit(ts[2],hi,depth+1);
  cuts.push(...ts);return true;
 }
 if(!Number.isFinite(radius)||radius<=0||!Number.isInteger(samples)||samples<1||!visit(t0,t1,0))return null;
 return {cuts:[...new Set(cuts)].sort((a,b)=>a-b),at:point};
}
