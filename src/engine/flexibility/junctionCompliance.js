// Exact coincident-node complementary flexibility; no surrogate beam or length.
import {validateJunctionStiffness} from '../frame/junctionMechanics.js';
import {axesTransform3d} from '../frame/stiffness3d.js';
import {dot,finite,norm,sub} from './vector.js';
export function compileJoint(j,a,b,tol=1e-10){
 if(!finite(j.axis,3)||norm(sub(a,b))>1e-6)throw Error(j.id+': junction requires explicit axis and coincident nodes.');
 const K=validateJunctionStiffness(j.stiffness),{R}=axesTransform3d(j.axis,j.planeNormal);
 const D=K.map((r,i)=>Math.sqrt(r[i]));
 if(D.some(v=>!(v>0)))throw Error(j.id+': released junction direction needs reference frame solver; physical force method supports positive definite junctions.');
 const A=K.map((r,i)=>[...r.map((v,k)=>v/D[i]/D[k]),...K.map((_,k)=>k===i?1:0)]);
 for(let i=0;i<6;i++){
  const pivot=A[i][i];if(!(pivot>tol))throw Error(j.id+': semidefinite junction requires reference frame solver; no artificial stiffness added.');
  A[i]=A[i].map(v=>v/pivot);
  for(let k=0;k<6;k++)if(k!==i){const f=A[k][i];A[k]=A[k].map((v,l)=>v-f*A[i][l]);}
 }
 const C=A.map((r,i)=>r.slice(6).map((v,k)=>v/D[i]/D[k]));
 return {C,R};
}
export function jointMotion(j,w){
 const local=[...j.R.map(r=>dot(r,w.slice(0,3))),...j.R.map(r=>dot(r,w.slice(3)))],d=j.C.map(r=>dot(r,local));
 const global=part=>[0,1,2].map(i=>j.R.reduce((sum,r,k)=>sum+r[i]*part[k],0));
 return [...global(d.slice(0,3)),...global(d.slice(3))];
}
export function jointDot(j,a,b){return dot(a,jointMotion(j,b));}
