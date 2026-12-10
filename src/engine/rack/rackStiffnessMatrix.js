// Explicit passive rack stiffness on mapped global translation ports (N/mm).
// Each unordered off-diagonal pair may be authored once or twice consistently.
export function rackStiffnessMatrix(rows){
 const key=(g,a)=>JSON.stringify([String(g),a]),index=new Map(rows.map((r,i)=>[key(r.groupId,r.axis),i])),n=rows.length;
 const K=rows.map((r,i)=>rows.map((_,j)=>i===j?r.stiffnessNPerMm:0)),seen=new Map();
 for(const [i,r] of rows.entries()){
  if(r.crossStiffness===undefined)continue;
  if(!Array.isArray(r.crossStiffness))throw Error('crossStiffness must be an array of explicit groupId, axis and signed stiffnessNPerMm.');
  const targets=new Set();
  for(const c of r.crossStiffness){
   const j=index.get(key(c?.groupId,c?.axis)),v=c?.stiffnessNPerMm;
   if(j===undefined||j===i||!Number.isFinite(v)||targets.has(j))throw Error('Invalid, self, missing or duplicate cross stiffness port.');
   targets.add(j);const pair=JSON.stringify([Math.min(i,j),Math.max(i,j)]);
   if(seen.has(pair)&&seen.get(pair)!==v)throw Error('Cross stiffness reciprocity conflict.');
   seen.set(pair,v);K[i][j]=K[j][i]=v;
  }
 }
 // Pivoted symmetric Schur complements check positive semidefiniteness.
 // Relative numerical tolerance, not an engineering stiffness default.
 const scale=K.reduce((m,r)=>r.reduce((a,v)=>Math.max(a,Math.abs(v)),m),0);
 if(!scale)return K;
 const A=K.map(r=>r.map(v=>v/scale)),tol=1e-12;
 for(let k=0;k<n;k++){
  let p=k;for(let i=k+1;i<n;i++)if(A[i][i]>A[p][p])p=i;
  if(p!==k){[A[k],A[p]]=[A[p],A[k]];for(const r of A)[r[k],r[p]]=[r[p],r[k]];}
  const d=A[k][k];
  if(d < -tol)throw Error('Rack stiffness matrix is not positive semidefinite.');
  if(d<=tol){
   for(let i=k;i<n;i++)for(let j=k;j<n;j++)if(Math.abs(A[i][j])>tol)throw Error('Rack stiffness matrix is not positive semidefinite.');
   break;
  }
  for(let i=k+1;i<n;i++)for(let j=i;j<n;j++)A[j][i]=A[i][j]-A[i][k]*A[j][k]/d;
  for(let i=k+1;i<n;i++)for(let j=i+1;j<n;j++)A[i][j]=A[j][i];
 }
 return K;
}
