// Checkpoint basis includes geometry, contact definitions and DOF ownership.
// Material stiffness and applied loads intentionally may change between stages.
export function contactRestartSignature(nodes,segments,links,contacts,fixed,spring,bases){
  return JSON.stringify([nodes.map(n=>[n.id,n.x,n.y,n.z]),segments.map(s=>[s.id,s.startNodeId,s.endNodeId]),links??[],contacts,[...fixed.keys()],spring,[...bases]]);
}
export function readContactRestart(checkpoint,signature,contacts,nd){
  if(!checkpoint)return null;
  if(checkpoint.signature!==signature||!Array.isArray(checkpoint.u)||checkpoint.u.length!==nd||!checkpoint.u.every(Number.isFinite)||!Array.isArray(checkpoint.records)||checkpoint.records.length!==contacts.length||
    contacts.some((c,i)=>checkpoint.records[i].contactId!==c.id||!['OPEN','BEARING','STICK','SLIDE'].includes(checkpoint.records[i].state))||
    !Number.isFinite(checkpoint.frictionWorkEstimateNmm)||checkpoint.frictionWorkEstimateNmm<0)throw Error('Contact checkpoint does not match current geometry/support basis.');
  return {u:[...checkpoint.u],records:checkpoint.records.map(r=>({...r})),frictionWorkEstimateNmm:checkpoint.frictionWorkEstimateNmm};
}
export function writeContactRestart(contact,signature,localU){
  if(!contact?.converged||contact.contactHistory.path==='FROZEN_OPERATING_TANGENT')return null;
  return {signature,u:[...localU],records:contact.records.map(r=>({contactId:r.contactId??r.nodeId,state:r.state})),frictionWorkEstimateNmm:contact.contactHistory.frictionWorkEstimateNmm};
}
