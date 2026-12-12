// Advisory source/table/route audit. Uses real committed rows only; does not claim browser proof.
import {createHash} from 'node:crypto';
import {completeTableFields} from '../pipetools/js/pipeSpecExactColumns.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {tableFields,tablePropertyFact} from '../pipetools/js/pipespecTableView.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {catalogSchedule,catalogRating} from '../pipetools/js/catalogIdentity.js';
import {describeBranchColumns} from '../pipetools/js/branchReferenceColumns.js';
import {bs10ColumnEvidence} from '../src/db/bs10SourceReference.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(resolve(root,p),'utf8');
const json=p=>JSON.parse(read(p));
const index=json('pipetools/data/db-index.json');
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const inventory=json('data/audit/pipespec-source-path-inventory.json');
const sourcePaths=new Map(inventory.entries.map(e=>[e.path.toLowerCase(),e.path]));
const csvCache=new Map();
function sourceLine(fact){
 if(!fact.source||!fact.sourceRowNumber)return null;
 const name=String(fact.source).replaceAll('\\','/').replace(/^Database\//i,'docs/Pipedata/Database/');
 const p=sourcePaths.get(name.toLowerCase());
 if(!p)return null;
 if(!csvCache.has(p))csvCache.set(p,read(p).split(/\r?\n/));
 const line=csvCache.get(p)[Number(fact.sourceRowNumber)-1];
 return line===undefined?null:splitCsvLine(line);
}
function size(row){
 if(Number(row.dn)>0)return Number(row.dn)/25.4;
 const raw=String(row.largeNps??row.inletNps??row.nps??'').split(/[x×]/i)[0];
 return raw.split('+').reduce((sum,part)=>{const [n,d]=part.split('/').map(Number);return sum+(Number.isFinite(n)?(d?n/d:n):0);},0);
}
const legacyGroupKey=row=>[row.componentType,row.subtype??'UNSPECIFIED',row.endType??'',row.standard??'',row.facing??''].join('|');
const groupKey=row=>JSON.stringify([legacyGroupKey(row),row.classRating??catalogRating(row),catalogSchedule(row),row.smallSchedule??null,row.inletClassRating??null,row.outletClassRating??null,row.construction??row.reducerType??null]);
function pick(rows){
 const sorted=[...rows].sort((a,b)=>size(a)-size(b)||String(a.id).localeCompare(String(b.id)));
 return [...new Map([sorted[0],sorted[Math.floor(sorted.length/2)],sorted.at(-1)].filter(Boolean).map(r=>[r.id,r])).values()];
}
function inspect(family,row){
 const curated=tableFields(family,row.subtype);
 const fields=completeTableFields([row],curated,tablePropertyFact);
 const table=fields.flatMap(field=>{const fact=tablePropertyFact(row,field);return fact?.available?[{field,path:fact.path,value:fact.rawValue,unit:fact.unit}]:[];});
 const facts=componentPropertyFacts(row).filter(f=>f.available);
 const symbol=selectDxfSymbol(manifest,row);
 return {id:row.id,source:row.source,sourceRow:row.sourceRowNumber??row.sourceRow??null,
  drawing:symbol?{code:symbol.sourceCode,referenceOnly:!!symbol.referenceOnly}:['PRESSURE_SAFETY','SHOE','GUIDE'].includes(row.subtype)?{code:'SOURCE_FACT_SHEET',referenceOnly:true}:null,
  table,storedNotInTable:facts.filter(f=>!table.some(t=>t.path===f.path)).map(f=>({path:f.path,value:f.rawValue,unit:f.unit,applicability:f.applicability})),
  sourceWitnesses:facts.map(f=>{const cells=sourceLine(f);
   const match=cells&&f.sourceCell!=null?cells.some(c=>c.trim()===String(f.sourceCell).trim()):null;
   const column=Number(f.sourceColumnNumber),exact=cells&&column>0&&f.sourceCell!=null?cells[column-1]?.trim()===String(f.sourceCell).trim():null;
   const raw=column>0?cells?.[column-1]:null;
   const numericEquality=exact===true&&f.basis==='SOURCE_VALUE'&&raw?.trim()&&Number.isFinite(Number(raw))&&typeof f.rawValue==='number'?Math.abs(Number(raw)-f.rawValue)<1e-9:null;
   return {path:f.path,source:f.source,sourceRow:f.sourceRowNumber,sourceColumn:f.sourceColumn,sourceColumnNumber:f.sourceColumnNumber,sourceCell:f.sourceCell,rowContainsCell:match,exactColumnMatch:exact,numericEquality,unit:f.unit,basis:f.basis,rawValue:f.rawValue,applicability:f.applicability};
  })
 };
}
const groups=[],legacyGroups=new Set();
for(const family of index.families){
 const rows=canonicalCatalogRows(family.repositoryPaths.flatMap(p=>json(p).rows)).map(normalizePipeSpecRow);
 const map=new Map();
 for(const row of rows){legacyGroups.add(legacyGroupKey(row));const key=groupKey(row);if(!map.has(key))map.set(key,[]);map.get(key).push(row);}
 for(const [key,group] of map){
  const selected=pick(group).map(row=>inspect(family,row));
  groups.push({key,rows:group.length,requested:3,actual:selected.length,samples:selected});
 }
}
const layouts=Array.from({length:5},(_,i)=>json('data/audit/db-b2-layout-'+(i+1)+'.json').entries).flat();
const layoutByPath=new Map(layouts.map(e=>[e.path.toLowerCase(),e]));
// Exact content equality (after BOM and line-ending normalization) is safe to
// classify as a duplicate, unlike a similar file name or apparent column role.
const hashes=new Map();
function digest(p){return createHash('sha256').update(read(p).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trimEnd()).digest('hex');}
for(const e of inventory.entries.filter(e=>e.runtimeRows>0)){
 const hash=digest(e.path);if(!hashes.has(hash))hashes.set(hash,[]);hashes.get(hash).push(e.path);
}
const sourceReferences=[...json('pipetools/data/source-reference-flom.json').tables,...json('pipetools/data/source-reference-branch.json').tables,...json('pipetools/data/source-reference-api6b.json').tables,...json('pipetools/data/source-reference-bs10.json').tables];
const refsByPath=new Map(sourceReferences.map(t=>[t.source.toLowerCase(),t]));
const candidateHashes=new Map();
for(const e of inventory.entries.filter(e=>e.disposition==='UNREFERENCED_COMPONENT')){const key=digest(e.path);if(!candidateHashes.has(key))candidateHashes.set(key,[]);candidateHashes.get(key).push(e.path);}
const candidates=inventory.entries.filter(e=>e.disposition==='UNREFERENCED_COMPONENT').map(e=>{
 const layout=layoutByPath.get(e.path.toLowerCase()),reference=refsByPath.get(e.path.toLowerCase());
 const duplicateOf=hashes.get(digest(e.path))??[];
 const lines=read(e.path).replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim());
 const headers=lines.slice(0,2).map(splitCsvLine);
 return {path:e.path,family:e.sourceFamily,subfamily:e.sourceSubfamily,
  classification:reference?'PUBLISHED_SOURCE_REFERENCE':duplicateOf.length?'EXACT_CONTENT_DUPLICATE':layout?.status??'SOURCE_IDENTITY_REVIEW',
  referenceRows:reference?.rows.length??0,
  duplicateOf,exactCandidatePeers:(candidateHashes.get(digest(e.path))??[]).filter(p=>p!==e.path),priorClassification:layout?.status??null,reason:layout?.reason??null,headers,nonBlankLines:lines.length,...(reference?.witnesses?{columnEvidence:describeBranchColumns(reference),sampleWitnessRows:reference.witnesses}:reference?.id.startsWith('BS10_')?{sourceColumnEvidence:bs10ColumnEvidence(reference)}: {})};
});
const summary={indexedRows:index.families.reduce((n,f)=>n+f.rowCount,0),legacyGroups:legacyGroups.size,groups:groups.length,samples:groups.reduce((n,g)=>n+g.actual,0),unfilled:groups.reduce((n,g)=>n+3-g.actual,0),missingRoutes:groups.flatMap(g=>g.samples).filter(s=>!s.drawing).length,sourceCandidates:candidates.length,publishedReferenceFiles:sourceReferences.length,publishedReferenceRows:sourceReferences.reduce((n,t)=>n+t.rows.length,0),exactDuplicates:candidates.filter(c=>c.duplicateOf.length).length,candidateClassifications:candidates.reduce((o,c)=>(o[c.classification]=(o[c.classification]??0)+1,o),{}),unexposedFacts:groups.flatMap(g=>g.samples).reduce((n,s)=>n+s.storedNotInTable.length,0),exactColumnWitnesses:groups.flatMap(g=>g.samples).flatMap(s=>s.sourceWitnesses).filter(w=>w.exactColumnMatch!==null).length,exactColumnMismatches:groups.flatMap(g=>g.samples).flatMap(s=>s.sourceWitnesses).filter(w=>w.exactColumnMatch===false).length};
const observations=groups.flatMap(g=>g.samples);
summary.physicalDrawingSamples=observations.filter(s=>s.drawing&&!s.drawing.referenceOnly).length;
summary.referenceDrawingSamples=observations.filter(s=>s.drawing?.referenceOnly&&s.drawing.code!=='SOURCE_FACT_SHEET').length;
summary.sourceSheetSamples=observations.filter(s=>s.drawing?.code==='SOURCE_FACT_SHEET').length;
summary.numericDirectComparisons=observations.flatMap(s=>s.sourceWitnesses).filter(w=>w.numericEquality!==null).length;
summary.numericDirectDifferences=observations.flatMap(s=>s.sourceWitnesses).filter(w=>w.numericEquality===false).length;
summary.candidateDuplicateGroups=[...candidateHashes.values()].filter(p=>p.length>1).length;
summary.branchExplicitUnitColumns=candidates.flatMap(c=>c.columnEvidence?.columns??[]).filter(c=>c.unit).length;
summary.branchUnresolvedUnitColumns=candidates.flatMap(c=>c.columnEvidence?.columns??[]).filter(c=>!c.unit).length;
const report={summary,limitations:['Stored property paths and resolver choices are not visual proof.','CSV cell occurrence is a witness only, not column or matrix ownership proof.','Prior classifications are carried forward, not newly verified.','Direct numeric equality does not establish unit conversion or dimensional role.','Branch reference rows include headers, metadata and unavailable cells; counts are not normalized components.'],groups,candidates};
const output=resolve(process.argv[2]??'pipe-and-fitting-data-audit.json');mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(summary));
