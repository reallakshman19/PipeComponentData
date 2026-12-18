// Transport bridge only: the actual production Web Worker code runs inside a real Node worker thread.
import { parentPort, workerData } from 'node:worker_threads';
globalThis.addEventListener=(type,fn)=>{if(type==='message')parentPort.on('message',data=>fn({data}));};
globalThis.postMessage=data=>parentPort.postMessage(data);
await import(workerData);
