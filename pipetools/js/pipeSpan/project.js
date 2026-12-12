import {createMaterialSnapshot} from './materialSnapshot.js';
import {normalizeProjectIdentities} from './physicalIdentity.js';
import {normalizePipeSpanInput} from './calculate.js';
import {parseNps,normalizeSchedule} from '../../../src/engine/props/catalogBridge.js';
export const PROJECT_SCHEMA='pipetools.pipe-span/v1';
const STORAGE_KEY='pipetools.pipe-span.project.v1';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const clone=v=>JSON.parse(JSON.stringify(v));
const clean=(key,value)=>['__proto__','prototype','constructor'].includes(key)?undefined:value;
const pipeKey=(n,s)=>parseNps(n)+'|'+normalizeSchedule(s);
export function effectiveSpanAssets(state){
  return state.spanProjectAssets??{pipeRows:state.pipeCatalogRows??[],componentRows:state.spanComponentRows??[]};
}
export function createSpanProject(input,assets={},metadata={}){
  const complete={continuousSpansCsv:'6,8,4',overhangM:2.2,gravityCase:'OPERATING',modulusBasis:'AUTO',corrosionMm:0,millTolerancePct:0,testFluidDensityKgM3:1000,additionalWeightNPerM:0,...normalizePipeSpanInput(input),...input};
  const selected=new Set();
  if(complete.geometrySource==='DB'&&!complete.customRow)selected.add(pipeKey(complete.nps,complete.schedule));
  for(const s of complete.sectionOverrides??[]){if(s.geometrySource==='DB'||s.geometrySource==='ENDPOINT_DB')selected.add(pipeKey(s.nps??complete.nps,s.schedule??complete.schedule));if(s.geometrySource==='ENDPOINT_DB')selected.add(pipeKey(s.endNps,s.endSchedule));}
  const ids=new Set((complete.componentLoads??[]).filter(c=>c.massSource==='DB').map(c=>c.kind+'|'+c.sourceId));
  // Retain every matching record, including conflicting source records. Never
  // reduce an ambiguous selection into a seemingly valid one when reopening.
  return clone({schema:PROJECT_SCHEMA,metadata:{name:String(metadata.name??'Pipe Support Span project'),reference:String(metadata.reference??'')},input:normalizeProjectIdentities(complete),
    assets:{materialCurves:assets.materialCurves??createMaterialSnapshot(),pipeRows:(assets.pipeRows??[]).filter(r=>selected.has(pipeKey(r.nps,r.schedule))),componentRows:(assets.componentRows??[]).filter(r=>ids.has(r.componentType+'|'+r.id))}});
}
export function parseSpanProject(text){
  const p=JSON.parse(text,clean);
  if(!object(p)||p.schema!==PROJECT_SCHEMA||!object(p.input)||!object(p.assets)||!Array.isArray(p.assets.pipeRows)||!Array.isArray(p.assets.componentRows))throw Error('This is not a supported Pipe Support Span project file.');
  for(const k of ['sectionOverrides','componentLoads','pointLoads','distributedLoads','supportIdentityRecords'])if(Object.hasOwn(p.input,k)&&(!Array.isArray(p.input[k])||p.input[k].some(x=>!object(x))))throw Error('Invalid project collection: '+k);
  for(const k of ['supportOverrides','spanEIOverrides','customRow','fitCases'])if(p.input[k]!=null&&!object(p.input[k]))throw Error('Invalid project object: '+k);
  if(p.input.supportOverrides&&Object.values(p.input.supportOverrides).some(x=>!object(x)))throw Error('Invalid support properties.');
  if([...p.assets.pipeRows,...p.assets.componentRows].some(r=>!object(r)))throw Error('Invalid saved source records.');
  return {schema:PROJECT_SCHEMA,input:normalizeProjectIdentities(p.input),assets:p.assets,metadata:{name:String(p.metadata?.name??'Pipe Support Span project'),reference:String(p.metadata?.reference??'')}};
}
export function saveSpanProject(project,storage=globalThis.localStorage){
  try{storage.setItem(STORAGE_KEY,JSON.stringify(project));return {ok:true};}
  catch(e){return {ok:false,message:'Browser storage could not save the project: '+e.message};}
}
export function readSpanProject(storage=globalThis.localStorage){
  const raw=storage.getItem(STORAGE_KEY);return raw?parseSpanProject(raw):null;
}
export function applySpanProject(state,p){
  state.spanInput=p.input;state.spanProjectAssets=p.assets;state.spanProjectMetadata=p.metadata;
}
