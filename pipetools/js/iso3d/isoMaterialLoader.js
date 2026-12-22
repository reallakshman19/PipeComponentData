/** Lazy, code-sharded material loader; only model-used records cross the worker boundary. */
import { ISO_MATERIAL_CODES, ISO_MATERIAL_REVISION, ISO_DEFAULT_MATERIAL_CODE, isoMaterialCode,
  isoHasDeclaredMaterial, validateIsoMaterialPack, isoMaterialInputs } from '../../../src/iso3d/isoMaterialLibrary.js';

const requests=new Map(), loaded=Object.create(null), failures=new Set();
let generation=0;
function loadCode(code) {
  if (!ISO_MATERIAL_CODES.includes(code)) return;
  if (requests.has(code)) return requests.get(code);
  const url=new URL('../../data/iso-materials/v1/code-'+code+'.json',import.meta.url);
  url.searchParams.set('rev',ISO_MATERIAL_REVISION);
  const promise=fetch(url).then(res=>{
    if (!res.ok) throw Error('Library fetch '+res.status);
    return res.json();
  }).then(pack=>{loaded[code]=validateIsoMaterialPack(pack,code);generation++;return pack;})
    .catch(()=>{failures.add(code);generation++;return null;});
  requests.set(code,promise);
  return promise;
}
const codeOf=iso=>iso.solverConfig?.materialDataCode??ISO_DEFAULT_MATERIAL_CODE;
const needed=iso=>[...new Set([
  ...(iso.doc.segments??[]).filter(isoHasDeclaredMaterial).map(seg=>isoMaterialCode(seg,codeOf(iso))),
  ...(iso.activeDrawer==='process'&&iso.doc.selectedSegmentId?[isoMaterialCode(iso.doc.segments.find(s=>s.id===iso.doc.selectedSegmentId)??{},codeOf(iso))]:[]),
])];
export function isoMaterialChoices(iso,seg) {
  const rows=loaded[isoMaterialCode(seg,codeOf(iso))]?.materials??[];
  return [...new Map(rows.map(row=>[row.number,row])).values()];
}
export function ensureIsoMaterialCodes(state,rerender) {
  const iso=state.iso3d;
  for (const code of needed(iso)) {
    if (!ISO_MATERIAL_CODES.includes(code) || requests.has(code)) continue;
    void loadCode(code).then(()=>{if(state.activeModule==='3D Iso Draw')rerender();});
  }
}
export function isoMaterialLoading(iso) {
  return typeof window!=='undefined' && needed(iso).some(code=>ISO_MATERIAL_CODES.includes(code)&&!loaded[code]&&!failures.has(code));
}
export function retryIsoMaterialCodes(state,rerender) {
  for(const code of needed(state.iso3d)) if(failures.delete(code))requests.delete(code);
  ensureIsoMaterialCodes(state,rerender);rerender();
}
let cached;
export function isoMaterialSnapshot(iso) {
  const code=codeOf(iso), doc=iso.doc;
  if(cached?.segments===doc.segments&&cached?.cases===doc.caseInputs&&cached.code===code&&cached.generation===generation)return cached.result;
  const result=isoMaterialInputs(doc,loaded,code);
  cached={segments:doc.segments,cases:doc.caseInputs,code,generation,result};
  return result;
}
export function isoMaterialSolverConfig(iso) {
  if(typeof window==='undefined')return iso.solverConfig??{};
  const data=isoMaterialSnapshot(iso);
  return {...iso.solverConfig,bundledMaterialRegistry:data.registry,bundledMaterialAssignments:data.assignments,bundledMaterialIssues:data.issues};
}
