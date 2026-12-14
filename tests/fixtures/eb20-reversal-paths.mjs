// Physical reversal histories: real load cases, no injected plastic state.
import {branchCases} from './eb20-branch-paths.mjs';
import {stages} from './eb20-multicontact-reference.mjs';
export function reversalCases(){
 const seeds=branchCases().filter(c=>c.n===1);
 return [1,2,4,8].flatMap(n=>seeds.map(seed=>{
  const c=structuredClone(seed),b=c.b;
  const fractions=[...Array.from({length:n},(_,i)=>(i+1)/n),...Array.from({length:n},(_,i)=>(n-i-1)/n)];
  const appended=fractions.map(f=>({P:stages[3].P,t:stages[3].t,F:stages[3].F.map((v,j)=>v+(stages[2].F[j]-v)*f)}));
  const template=structuredClone(b.caseDefinitions[3]);
  b.id='EB20-REVERSAL-'+n+(c.reorder?'-REORDER':'');
  for(const h of appended){
   const caseDef=structuredClone(template),s=caseDef.settings;
   const i=b.caseDefinitions.length;
   caseDef.id='LOAD'+(i+1);
   for(const [j,node] of ['B','C'].entries()){
    const v=s.nodeOverrides[node].loads;
    Object.assign(v,{x:h.F[3*j],y:h.F[3*j+1],rz:h.F[3*j+2]});
   }
   b.caseDefinitions.push(caseDef);
  }
  b.steps=b.caseDefinitions.map((x,i)=>({...x,id:'STEP'+(i+1)}));
  return {...c,b,n,history:[...c.history,...appended]};
 }));
}
