// Actual declared input and rendered output cells, keyed by case/contact.
export async function integratedInputs(cases,b,expected,add,num){
 const loads=await cases.locator('[data-n3-nodal-action-basis] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));
 const supports=await cases.locator('[data-n3-support-basis] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));
 for(const [i,e] of expected.entries()){
  const c=b.caseDefinitions[i],s=c.settings;
  for(const t of s.contacts){
   const p=e.step+'/'+t.nodeId+'/declared/',r=supports.find(r=>r[0]===c.id&&r[1]===t.id&&r[2]===t.nodeId&&r[3]==='Contact');
   add(p+'contact',t.id,r?.[1]);add(p+'node',t.nodeId,r?.[2]);add(p+'law','Contact',r?.[3]);add(p+'gap',t.gapMm,num(r?.[5]));add(p+'settlement',t.settlementMm,num(r?.[6]));add(p+'mu',t.frictionCoefficient,num(r?.[8]));add(p+'kt',t.tangentialStiffnessNPerMm,num(r?.[9]));
   const l=loads.find(r=>r[0]===c.id&&r[1]===t.nodeId&&r[2]==='Applied nodal load'),v=s.nodeOverrides[t.nodeId].loads;
   for(const [j,k] of ['x','y','z','rx','ry','rz'].entries())add(p+'load/'+k,v[k],num(l?.[3+j]));
  }
 }return {loads,supports};
}
export function integratedHistory(e,rows,add,num){
 for(const [j,node] of ['B','C'].entries()){
  const r=rows.find(r=>r[0]===e.step&&r[1]===node),p=e.step+'/'+node+'/';
  add(p+'mode',e.mode[j],r?.[2]?.split(' → ').at(-1));
  for(const [name,w,a,t] of [['N',e.normal[j],num(r?.[3]),.00051],['Fx',e.friction[j],num(r?.[4]),.00051],['ux',e.u[j],num(r?.[6]),1e-8],['uy',e.z[j],num(r?.[6],1),1e-8],['uz',0,num(r?.[6],2),1e-8],['plastic',e.plastic[j],num(r?.[9]),1e-8],['increment',e.increment[j],num(r?.[5]),1e-7],['work',e.work,num(r?.[7]),1e-7],['spring',e.energy[j],num(r?.[10]),1e-7]])add(p+name,w,a,t);
 }
}
