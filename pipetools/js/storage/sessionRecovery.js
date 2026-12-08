// Durable overflow storage for engineering sessions. Transaction completion,
// not request success, is the evidence that a revision was saved.
const DB='pipetools-engineering-session',STORE='sessions',KEY='current';
let pending=Promise.resolve();
function database(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('IndexedDB unavailable'));return;}
  const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error??Error('Session database unavailable'));
  req.onblocked=()=>reject(Error('Session database upgrade blocked by another tab'));
 });
}
async function transaction(mode,action){
 const db=await database();
 return new Promise((resolve,reject)=>{
  let tx,result;
  try{tx=db.transaction(STORE,mode);action(tx.objectStore(STORE),v=>{result=v;});}catch(e){db.close();reject(e);return;}
  tx.oncomplete=()=>{db.close();resolve(result);};
  tx.onabort=tx.onerror=()=>{db.close();reject(tx.error??Error('Session storage transaction failed'));};
 });
}
function enqueue(action){
 const next=pending.catch(()=>{}).then(action);pending=next;return next;
}
export function saveRecoverySession(payload){
 // Capture immutable bytes before another edit changes the source object.
 const snapshot=JSON.parse(JSON.stringify(payload));
 return enqueue(()=>transaction('readwrite',(store,done)=>{
  const get=store.get(KEY);get.onsuccess=()=>{
   if((get.result?.updatedAt??0)>snapshot.updatedAt){done(false);return;}
   const put=store.put(snapshot,KEY);put.onsuccess=()=>done(true);
  };
 }));
}
export async function loadRecoverySession(){
 await pending.catch(()=>{});
 return transaction('readonly',(store,done)=>{const req=store.get(KEY);req.onsuccess=()=>done(req.result??null);});
}
export function clearRecoverySession(){return enqueue(()=>transaction('readwrite',(store,done)=>{const req=store.delete(KEY);req.onsuccess=()=>done(true);}));}
export function latestSession(local,recovery){
 return recovery&&(!local||(recovery.updatedAt??0)>(local.updatedAt??0))?recovery:local;
}
