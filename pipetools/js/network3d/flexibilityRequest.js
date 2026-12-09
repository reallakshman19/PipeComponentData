// User intent and exact execution identity are distinct: a live catalog refresh
// supersedes the actual job, not the user's explicit request for the same model.
import {solverInputKey,packSolverPayload} from './solveCache.js';
import {isLiveCatalog} from '../../../src/engine/project/catalogAuthority.js';
export function flexibilityRequestKey(input){return solverInputKey('physical-flexibility-cases',input.payload,input.componentRows);}
export function flexibilityIntentKey(input){
 const live=input.linked?isLiveCatalog(input.settings):!(input.n3?.sourceMode==='editableRoute'&&Array.isArray(input.n3.projectCatalogRows)&&!isLiveCatalog(input.n3.frameSettings));
 const source=[input.n3?.sourceMode??null,input.linked===true,input.resolved?.sourceLineId??null,input.n3?.portableProject?.id??null];
 const key=live?solverInputKey('physical-flexibility-cases',packSolverPayload(input.payload,input.componentRows??[]).payload,[]):flexibilityRequestKey(input);
 return JSON.stringify(source)+'|'+key;
}
export function createFlexibilityRequests(){
 const intents=new WeakMap();
 return {request(owner,input){intents.set(owner,flexibilityIntentKey(input));},matches(owner,input){if(!intents.has(owner))return false;if(intents.get(owner)===flexibilityIntentKey(input))return true;intents.delete(owner);return false;},cancel(owner){intents.delete(owner);}};
}
