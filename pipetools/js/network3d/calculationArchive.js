// Immutable input + result snapshots, independent of the current editable project.
const clone=v=>JSON.parse(JSON.stringify(v));
export function createCalculationRecord({id,projectId,projectRevision,signature,geometry,project,result,createdAt}){
  return clone({schema:'pipe-component-data.calculation',version:1,id,projectId,projectRevision,signature,createdAt,geometry,project,result});
}
const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
export function stressRecordCsv(record){
  const rows=[['project','revision','run','combination','member','sourceMember','status','stress_MPa','allowable_MPa','ratio','position_mm','required_wall_mm','warnings']];
  for(const [id,c] of Object.entries(record.result?.results?.combinations??{}))for(const [member,r] of Object.entries(c.records??{}))
    rows.push([record.projectId,record.projectRevision,record.id,id,member,r.sourceMemberId,r.status,r.stressMPa,r.allowableMPa,r.ratio,r.positionMm,r.pressureDesign?.requiredNominalMm,[r.diagnostic,...(r.missing??[]),...(r.warnings??[])].filter(Boolean).join('; ')]);
  return rows.map(row=>row.map(v=>quote(typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v)).join(',')).join('\r\n');
}
function database(){
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(Error('Browser calculation history storage unavailable.'));return;}
    const req=globalThis.indexedDB.open('pipetools-calculations',1);
    req.onupgradeneeded=()=>{const store=req.result.createObjectStore('runs',{keyPath:'id'});store.createIndex('projectId','projectId');};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error??Error('Cannot open calculation history.'));
    req.onblocked=()=>reject(Error('Calculation history database upgrade blocked by another tab.'));
  });
}
async function transaction(mode,action){
  const db=await database();
  return new Promise((resolve,reject)=>{
    let tx,req;try{tx=db.transaction('runs',mode);req=action(tx.objectStore('runs'));}catch(e){db.close();reject(e);return;}
    tx.oncomplete=()=>{db.close();resolve(req.result);};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??req.error??Error('Calculation history transaction failed.'));};
  });
}
export const saveCalculationRecord=record=>transaction('readwrite',store=>store.add(record));
export const loadCalculationRecord=id=>transaction('readonly',store=>store.get(id));
export async function listCalculationRecords(projectId){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const rows=[],tx=db.transaction('runs','readonly'),req=tx.objectStore('runs').index('projectId').openCursor(projectId);
    req.onsuccess=()=>{const cursor=req.result;if(!cursor)return;const {id,projectId,projectRevision,createdAt,result}=cursor.value;rows.push({id,projectId,projectRevision,createdAt,result:{status:result?.status}});cursor.continue();};
    tx.oncomplete=()=>{db.close();resolve(rows);};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??req.error??Error('Calculation history read failed.'));};
  });
}
export function downloadCalculationFile(name,content,type){
  const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
