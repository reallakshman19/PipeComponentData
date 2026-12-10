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
