// Incremental JSON and CSV encoding. Ordinary JSON schema, no reference tokens,
// no dropped engineering rows. A Blob fallback retains output bytes, not a giant JS string.
const omitted=v=>v===undefined||typeof v==='function'||typeof v==='symbol';
function prepare(value,key){
 if(value!==null&&(typeof value==='object'||typeof value==='function'||typeof value==='bigint')){
  const toJSON=value.toJSON;if(typeof toJSON==='function')value=toJSON.call(value,key);
 }
 if(value instanceof Number||value instanceof String||value instanceof Boolean)value=value.valueOf();
 return value;
}
function ordinaryScalarRecord(value){
 if(!value||Object.getPrototypeOf(value)!==Object.prototype||'toJSON' in value)return false;
 const keys=Object.keys(value);if(keys.length>12)return false;
 return keys.every(k=>{const d=Object.getOwnPropertyDescriptor(value,k);return d&&Object.hasOwn(d,'value')&&(d.value===null||['number','string','boolean','undefined'].includes(typeof d.value));});
}
function* tokens(value,stack){
 if(value===null||typeof value!=='object'){yield JSON.stringify(value)??'null';return;}
 if(stack.has(value))throw new TypeError('Circular calculation result cannot be exported as JSON.');
 // Numeric engineering vectors are small ordinary dense arrays. Native encoding
 // avoids a recursive generator per DOF. Accessors, sparse arrays, custom
 // serialization and non-scalar contents retain the original recursive path.
 if(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype&&!('toJSON' in value)&&value.length<=12){
  let scalar=true;
  for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d||!Object.hasOwn(d,'value')||!(d.value===null||['number','string','boolean','undefined'].includes(typeof d.value))){scalar=false;break;}}
  if(scalar){yield JSON.stringify(value);return;}
 }
 if(ordinaryScalarRecord(value)){yield JSON.stringify(value);return;}
 stack.add(value);const array=Array.isArray(value);yield array?'[':'{';
 if(array){for(let i=0;i<value.length;i++){if(i)yield ',';yield* tokens(prepare(value[i],String(i)),stack);}}
 else{let first=true;for(const k of Object.keys(value)){const v=prepare(value[k],k);if(omitted(v))continue;if(!first)yield ',';first=false;yield JSON.stringify(k);yield ':';yield* tokens(v,stack);}}
 yield array?']':'}';stack.delete(value);
}
export function* jsonChunks(value,chunkChars=65536){
 if(!Number.isInteger(chunkChars)||chunkChars<1)throw Error('Invalid JSON chunk size.');
 value=prepare(value,'');if(omitted(value))return;
 let buffer='';for(const token of tokens(value,new Set())){if(buffer.length+token.length>chunkChars&&buffer){yield buffer;buffer='';}if(token.length>=chunkChars)yield token;else buffer+=token;}if(buffer)yield buffer;
}
export function* csvChunks(rows,chunkChars=65536){
 let buffer='',first=true;for(const row of rows){const value=(first?'':'\r\n')+row;first=false;if(buffer.length+value.length>chunkChars&&buffer){yield buffer;buffer='';}if(value.length>=chunkChars)yield value;else buffer+=value;}if(buffer)yield buffer;
}
export function resultBlob(chunks,type){return new Blob([...chunks],{type});}
export async function writeResultChunks(writable,chunks){
 try{for(const part of chunks)await writable.write(part);await writable.close();}
 catch(error){try{await writable.abort?.();}catch{}throw error;}
}
export async function saveLargeJson(name,value){
 // Called synchronously by an explicit user click. Cancellation is not an error
 // that should start a second unwanted download.
 if(typeof globalThis.showSaveFilePicker!=='function')return false;
 const handle=await globalThis.showSaveFilePicker({suggestedName:name,types:[{description:'JSON calculation record',accept:{'application/json':['.json']}}]});
 await writeResultChunks(await handle.createWritable(),jsonChunks(value));return true;
}

export async function cooperativeResultBlob(chunks,type,{signal,onProgress,yieldMs=16}={}){
 const parts=[];let bytes=0,last=performance.now();
 for(const chunk of chunks){if(signal?.aborted)throw signal.reason??new DOMException('Cancelled','AbortError');const part=new Blob([chunk]);parts.push(part);bytes+=part.size;if(performance.now()-last>=yieldMs){onProgress?.(bytes);await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();}}
 if(signal?.aborted)throw signal.reason??new DOMException('Cancelled','AbortError');onProgress?.(bytes);return new Blob(parts,{type});
}
