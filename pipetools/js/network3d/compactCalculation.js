// Optional versioned, lossless JSON-equivalent calculation record graph.
// Every object is emitted once in dependency order; no repeated result subtree.
// The existing v1 JSON export remains unchanged. No executable content.
import {resultBlob,writeResultChunks} from './resultSerialization.js';
const FORMAT='piping-calculation-graph/v1',RECORD='piping-calculation-record/v1';
const omitted=v=>v===undefined||typeof v==='function'||typeof v==='symbol';
const plain=v=>Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null;
export function* compactCalculationChunks(record,chunkChars=65536){
 if(record?.schema!==RECORD)throw Error('Expected v1 calculation record');
 if(!Number.isInteger(chunkChars)||chunkChars<1)throw Error('Invalid chunk size');
 const known=new WeakMap(),active=new WeakSet();let next=0,buffer='';
 function* line(row){const text=JSON.stringify(row)+'\n';if(buffer.length+text.length>chunkChars&&buffer){yield buffer;buffer='';}if(text.length>=chunkChars)yield text;else buffer+=text;}
 function* visit(v){
  if(v===null||typeof v!=='object'){if(typeof v==='bigint')throw Error('BigInt cannot be exported');return omitted(v)||typeof v==='number'&&!Number.isFinite(v)?null:v;}
  if(active.has(v))throw Error('Circular calculation result');
  if(known.has(v))return [known.get(v)];
  if(!plain(v))throw Error('Compact format requires a detached plain calculation record');
  active.add(v);let body,kind;
  if(Array.isArray(v)){kind='A';body=[];for(let i=0;i<v.length;i++)body.push(yield* visit(v[i]));}
  else{kind='O';body=[];for(const k of Object.keys(v)){const item=v[k];if(!omitted(item))body.push([k,yield* visit(item)]);}}
  active.delete(v);const id=next++;known.set(v,id);yield* line([kind,id,body]);return [id];
 }
 yield* line({schema:FORMAT,recordSchema:RECORD});
 const root=yield* visit(record);yield* line(['ROOT',root[0],next]);if(buffer)yield buffer;
}
export async function readCompactCalculation(lines){
 const objects=[];let header=false,root=null,ended=false;
 const resolve=v=>{if(Array.isArray(v)){if(v.length!==1||!Number.isInteger(v[0])||v[0]<0||v[0]>=objects.length)throw Error('Invalid compact calculation reference');return objects[v[0]];}if(v!==null&&typeof v==='object')throw Error('Invalid inline compact value');return v;};
 for await(const batch of lines)for(const raw of Array.isArray(batch)?batch:[batch]){if(!raw.trim())continue;if(ended)throw Error('Unexpected content after root');const row=JSON.parse(raw);
  if(!header){if(row.schema!==FORMAT||row.recordSchema!==RECORD)throw Error('Unsupported compact calculation format');header=true;continue;}
  if(!Array.isArray(row)||row.length!==3)throw Error('Invalid compact calculation row');
  const [kind,id,body]=row;
  if(kind==='ROOT'){if(!Number.isInteger(id)||id!==objects.length-1||body!==objects.length||objects[id]?.schema!==RECORD)throw Error('Invalid compact root');root=objects[id];ended=true;continue;}
  if(id!==objects.length||!Array.isArray(body)||!['A','O'].includes(kind))throw Error('Invalid compact calculation node');
  if(kind==='A')objects.push(body.map(resolve));else{const keys=new Set(),entries=body.map(pair=>{if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||keys.has(pair[0]))throw Error('Invalid compact property');keys.add(pair[0]);return [pair[0],resolve(pair[1])];});objects.push(Object.fromEntries(entries));}
 }
 if(!header||!ended)throw Error('Incomplete compact calculation record');
 return root;
}
// Read one stream chunk at a time, parsing lines in a synchronous batch. This
// avoids one async iterator round trip per object while retaining chunk-level
// cancellation, strict UTF-8 and the existing line-based public API.
export async function* compactFileBatches(file,{signal,onProgress,cooperate=false}={}){
 const reader=file.stream().getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let pending='',bytes=0,last=performance.now();
 const check=()=>{if(signal?.aborted)throw signal.reason??new DOMException('Open cancelled','AbortError');};
 const abort=()=>{void reader.cancel().catch(()=>{});};signal?.addEventListener('abort',abort,{once:true});
 try{while(true){check();const {done,value}=await reader.read();check();if(done)break;bytes+=value.byteLength;const text=pending+decoder.decode(value,{stream:true});let start=0,i;
  const batch=[];while((i=text.indexOf('\n',start))>=0){batch.push(text.slice(start,i));start=i+1;}pending=text.slice(start);if(batch.length){check();yield batch;check();}
  onProgress?.({bytes,total:file.size});if(cooperate&&performance.now()-last>=16){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();}
 }check();pending+=decoder.decode();if(pending)yield [pending];}
 finally{signal?.removeEventListener('abort',abort);await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function* compactFileLines(file,options){for await(const batch of compactFileBatches(file,options))for(const line of batch){if(options?.signal?.aborted)throw options.signal.reason??new DOMException('Open cancelled','AbortError');yield line;}}
export async function saveCompactCalculation(record,name='piping-calculation.pcalc',{preferPicker=true}={}){
 if(preferPicker&&typeof globalThis.showSaveFilePicker==='function'){
  const handle=await globalThis.showSaveFilePicker({suggestedName:name,types:[{description:'Compact piping calculation',accept:{'application/octet-stream':['.pcalc']}}]});
  await writeResultChunks(await handle.createWritable(),compactCalculationChunks(record));return;
 }
 const url=URL.createObjectURL(resultBlob(compactCalculationChunks(record),'application/octet-stream')),a=document.createElement('a');
 try{a.href=url;a.download=name;document.body.append(a);a.click();a.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
