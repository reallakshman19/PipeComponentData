const dot = (a,b) => a.reduce((total,value,i)=>total+value*b[i],0);

export function classifyIsoBranchPorts(vectors) {
  if (vectors.length!==3 || vectors.some(v=>!v?.every(Number.isFinite) || Math.hypot(...v)<1e-8)) return null;
  const directions=vectors.map(v=>v.map(value=>value/Math.hypot(...v)));
  const opposing=[[0,1],[0,2],[1,2]].filter(([a,b])=>dot(directions[a],directions[b])<-1+1e-8);
  if (opposing.length!==1) return null;
  const run=opposing[0], branch=[0,1,2].find(i=>!run.includes(i));
  if (Math.abs(dot(directions[run[0]],directions[branch]))>1-1e-8) return null;
  return {run,branch,directions,colinearity:-dot(directions[run[0]],directions[run[1]])};
}
