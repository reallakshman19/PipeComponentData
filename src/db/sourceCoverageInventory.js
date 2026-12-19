const root='docs/Pipedata/Database/';
// Committed sources outside the Pipedata tree: their rows are traced, not unresolved.
export const EXTERNAL_SOURCES=Object.freeze(['docs/LoadCalc/ball-valve-weights.csv']);
const canonical=s=>String(s??'').replaceAll('\\','/').replace(/^\.\//,'');
export function auditSourceCoverage(paths,refs,folderMap){
 const folderFamilies=new Map((folderMap.folders??[]).map(x=>[x.folder.toLowerCase(),x]));
 const byPath=new Map(paths.map(path=>[path,{path,folder:path.split('/')[3],runtimeRows:0,caseAliasRows:0,families:{}}]));
 const lower=new Map();
 for(const path of paths){const key=path.toLowerCase();if(!lower.has(key))lower.set(key,[]);lower.get(key).push(path);}
 const unresolved={},external={};let linked=0,project=0,externalRows=0;
 for(const [id,family,source] of refs){
  const normalized=canonical(source),candidate=/^Database\//i.test(normalized)?'docs/Pipedata/'+normalized:normalized;
  if(EXTERNAL_SOURCES.includes(normalized)){const o=external[normalized]??={rows:0,families:{}};o.rows++;o.families[family]=(o.families[family]??0)+1;externalRows++;continue;}
  let path=byPath.has(candidate)?candidate:null;
  if(!path){const matches=lower.get(candidate.toLowerCase());if(matches?.length===1)path=matches[0];}
  if(!path){const key=normalized||'(missing)';const o=unresolved[key]??={rows:0,families:{}};o.rows++;o.families[family]=(o.families[family]??0)+1;if(/^adapter-default:/i.test(key))project++;continue;}
  const record=byPath.get(path);record.runtimeRows++;record.families[family]=(record.families[family]??0)+1;if(path!==candidate)record.caseAliasRows++;linked++;
 }
 const entries=[...byPath.values()].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const summary={csvFiles:entries.length,runtimeRows:refs.length,linkedRows:linked,externalRows,unresolvedRows:refs.length-linked-externalRows,projectDefaultRows:project,referencedFiles:0,alternateUnitCandidates:0,unreferencedAuxiliary:0,unreferencedComponent:0};
 const folders={};
 for(const e of entries){
  const mapped=folderFamilies.get(e.folder.toLowerCase());
  e.sourceFamily=mapped?.family??'UNMAPPED';e.sourceSubfamily=mapped?.subfamily??null;
  const unit=/(?:imperial|_inches|_uscust)/i.test(e.path.split('/').at(-1));e.unitNameHint=unit?'ALTERNATE_UNIT':/(?:millimetres|_metric)/i.test(e.path.split('/').at(-1))?'METRIC':'UNSPECIFIED';
  const aux=['APP_CONFIG','PIPE_AUX'].includes(e.sourceFamily);
  e.disposition=e.runtimeRows?'REFERENCED_RUNTIME':unit?'UNREFERENCED_ALTERNATE_UNIT':aux?'UNREFERENCED_AUXILIARY':'UNREFERENCED_COMPONENT';
  const key=e.disposition==='REFERENCED_RUNTIME'?'referencedFiles':e.disposition==='UNREFERENCED_ALTERNATE_UNIT'?'alternateUnitCandidates':e.disposition==='UNREFERENCED_AUXILIARY'?'unreferencedAuxiliary':'unreferencedComponent';
  summary[key]++;
  const f=folders[e.folder]??={sourceFamily:e.sourceFamily,files:0,referencedFiles:0,alternateUnitCandidates:0,unreferencedAuxiliary:0,unreferencedComponent:0,runtimeRows:0};
  f.files++;f[key]++;f.runtimeRows+=e.runtimeRows;
 }
 return {schema:'pipespec-source-path-inventory/v1',policy:'Direct canonical runtime row provenance; case-only and legacy Database/ aliases resolved; a referenced file is not evidence of complete cell coverage; unit name hints are not proof of equivalence.',summary,folders,external,unresolved,entries};
}
