// Bernstein control-hull chord bound for a represented polynomial of degree <=4.
// It bounds frame interpolation only, not physical model-form error or a swept volume.
// Integrated physical centerlines retain numerical adaptive sampling.
// The existing owner clearance subdivision control determines refinement effort.
export function polynomialChordBound(points){
 const a=points[0],b=points[4],d=points.slice(1,4).map((p,i)=>p.map((v,k)=>v-a[k]-(b[k]-a[k])*(i+1)/4));
 const weights=[[4,-3,4/3],[-32/9,20/3,-32/9],[4/3,-3,4]];
 const bound=Math.max(...weights.map(w=>Math.hypot(...a.map((_,k)=>w.reduce((sum,v,i)=>sum+v*d[i][k],0)))));
 return bound+64*Number.EPSILON*Math.max(1,...points.flat().map(Math.abs));
}
export function refineDisplacedInterval(at,t0,t1,radius,samples,polynomial=false){
 const cache=new Map(),point=t=>{if(!cache.has(t))cache.set(t,at(t));return cache.get(t)},valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
 const depthLimit=Math.ceil(Math.log2(Math.max(1,samples))),tolerance=radius/(samples*samples),cuts=[],intervals=[];
 function visit(lo,hi,depth){
  const ts=[lo,lo+(hi-lo)/4,(lo+hi)/2,hi-(hi-lo)/4,hi],p=ts.map(point);
  if(!p.every(valid))return false;
  if(polynomial){
   const bound=polynomialChordBound(p);
   if(bound>tolerance&&depth<depthLimit)return visit(lo,ts[2],depth+1)&&visit(ts[2],hi,depth+1);
   cuts.push(lo,hi);intervals.push({lo,hi,errorBoundMm:bound});return true;
  }
  const scale=Math.max(1,...p.flat().map(Math.abs)),roundoff=64*Number.EPSILON*scale;
  const dev=Math.max(...p.slice(1,4).map((v,k)=>Math.hypot(...v.map((x,c)=>x-p[0][c]-(p[4][c]-p[0][c])*(k+1)/4))));
  if(dev<=roundoff){cuts.push(lo,hi);return true;}
  if(dev>tolerance&&depth<depthLimit)return visit(lo,ts[2],depth+1)&&visit(ts[2],hi,depth+1);
  cuts.push(...ts);return true;
 }
 if(!Number.isFinite(radius)||radius<=0||!Number.isInteger(samples)||samples<1||!visit(t0,t1,0))return null;
 return {cuts:[...new Set(cuts)].sort((a,b)=>a-b),at:point,...(polynomial?{intervals}: {})};
}
