// User intent and exact execution identity are distinct: a live catalog refresh
// supersedes the actual job, not the user's explicit request for the same model.
import {solverInputKey,packSolverPayload} from './solveCache.js';
import {isLiveCatalog} from '../../../src/engine/project/catalogAuthority.js';
export function flexibilityRequestKey(input){return solverInputKey('physical-flexibility-cases',input.payload,input.componentRows);}
export function flexibilityIntentKey(input){
 const live=input.linked?isLiveCatalog(input.settings):!(input.n3?.sourceMode==='editableRoute'&&Array.isArray(input.n3.projectCatalogRows)&&!isLiveCatalog(input.n3.frameSettings));
 if(!live)return flexibilityRequestKey(input);
 const packed=packSolverPayload(input.payload,input.componentRows??[]);
 return solverInputKey('physical-flexibility-cases',packed.payload,[]);
}
export function createFlexibilityRequests(){
 const intents=new WeakMap();
 return {request(owner,input){intents.set(owner,flexibilityIntentKey(input));},matches(owner,input){return intents.get(owner)===flexibilityIntentKey(input);},cancel(owner){intents.delete(owner);}};
}
