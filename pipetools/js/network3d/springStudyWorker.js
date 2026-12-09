import {solveSpringCandidates} from '../../../src/engine/frame/springCandidates.js';
globalThis.addEventListener('message',e=>{try{globalThis.postMessage({result:solveSpringCandidates(e.data)});}catch(err){globalThis.postMessage({error:err.message});}});
