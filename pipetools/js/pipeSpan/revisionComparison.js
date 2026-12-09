import {analyzeSpan,compareGravityCases} from './spanAnalysis.js';
import {governingMetrics} from './governingMetrics.js';
import {inspectMaterialSnapshot} from './materialSnapshot.js';
// Canonical object comparison: property ordering is not an engineering change.
// Array order remains significant unless a collection has an explicit key.
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const clean=v=>v===undefined?null:v;
const finite=Number.isFinite;
function diffFields(a,b){
 const keys=[...new Set([...Object.keys(a??{}),...Object.keys(b??{})])].sort();
 return keys.filter(k=>!same(a?.[k],b?.[k])).map(k=>({field:k,before:clean(a?.[k]),after:clean(b?.[k])}));
}
function grouped(rows,key){const m=new Map();for(const [i,r] of (rows??[]).entries()){const k=key(r,i);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;}
function records(before,after,key,collection,unordered=false){
 const a=grouped(before,key),b=grouped(after,key),out=[];
 for(const id of [...new Set([...a.keys(),...b.keys()])].sort()){
  const x=a.get(id)??[],y=b.get(id)??[];
  const sort=rows=>unordered?[...rows].sort((p,q)=>JSON.stringify(canonical(p)).localeCompare(JSON.stringify(canonical(q)))):rows;
  if(same(sort(x),sort(y)))continue;
  out.push({collection,id,change:!x.length?'ADDED':!y.length?'REMOVED':'MODIFIED',before:x,after:y,
   fields:x.length===1&&y.length===1?diffFields(x[0],y[0]):[]});
 }
 return out;
}
const collections=['sectionOverrides','componentLoads','pointLoads','distributedLoads'];
const excluded=new Set([...collections,'supportIdentityRecords','supportOverrides','supportIdentitySequence','supportIdentityNotice','supportIdentityDraft','supportLastValidSpansCsv','sectionEditNotice','showDetailed','materialCurveSnapshot','materialSnapshotAudit']);
const supportProps=['twoWay','fixedRotation','axialFixed','stiffnessNPerMm','gapMm','settlementMm','bearingLengthMm','bearingWidthMm','bearingAllowableMPa','lateralRestraint'];
function supportRecords(project,a){
 const ids=project.input.supportIdentityRecords??[];
 return a.model.supports.map(s=>{
  const explicit=ids.some(r=>r.uid===s.supportUid&&r.chainageMm===s.chainageMm);
  return {identity:explicit?'SAVED_UID':'CHAINAGE',id:explicit?s.supportUid:String(s.chainageMm),chainageMm:s.chainageMm,
   ...Object.fromEntries(supportProps.map(k=>[k,s[k]??null]))};
 });
}
function materialChanges(a,b){
 if(same(a,b))return [];
 const x=inspectMaterialSnapshot(a),y=inspectMaterialSnapshot(b);
 return [{collection:'materialCurves',id:'TABLES_AND_MAPPINGS',change:!a?'ADDED':!b?'REMOVED':'MODIFIED',
  before:{status:x.status,sourceBlob:x.sourceBlob,fingerprint:x.actualFingerprint,recordedFingerprint:x.recordedFingerprint},
  after:{status:y.status,sourceBlob:y.sourceBlob,fingerprint:y.actualFingerprint,recordedFingerprint:y.recordedFingerprint},
  fields:diffFields({sourceBlob:a?.sourceBlob,modulusKeys:a?.modulusKeys,expansionKeys:a?.expansionKeys,modulus:a?.modulus,expansion:a?.expansion},{sourceBlob:b?.sourceBlob,modulusKeys:b?.modulusKeys,expansionKeys:b?.expansionKeys,modulus:b?.modulus,expansion:b?.expansion}).map(f=>({...f,...(['modulus','expansion'].includes(f.field)?{before:f.before?'See baseline snapshot':null,after:f.after?'See current snapshot':null}:{})}))}];
}
function metricDelta(a,b){
 const both=finite(a.value)&&finite(b.value);
 const disposition=both?(a.coverage==='CALCULATED'&&b.coverage==='CALCULATED'?'COMPARABLE':'PARTIAL'):a.coverage==='NOT_APPLICABLE'&&b.coverage==='NOT_APPLICABLE'?'NOT_APPLICABLE':'UNAVAILABLE';
 return {key:a.key,label:a.label,unit:a.unit,before:a,after:b,delta:both?b.value-a.value:null,comparison:disposition};
}
export function compareSpanRevisions(baseline,current){
 // Project snapshots belong to each calculation; no live-catalogue substitution.
 const a=analyzeSpan(baseline.input,baseline.assets),b=analyzeSpan(current.input,current.assets);
 const ac=compareGravityCases(baseline.input,baseline.assets,a,true),bc=compareGravityCases(current.input,current.assets,b,true);
 const scalar=p=>Object.fromEntries(Object.entries(p.input).filter(([k])=>!excluded.has(k)));
 const inputChanges=diffFields(scalar(baseline),scalar(current));
 const entities=collections.flatMap(name=>records(baseline.input[name],current.input[name],(r,i)=>r.physicalUid??'ORDINAL-'+(i+1),name));
 // Detect priority/order changes separately even if stable records are identical.
 for(const name of collections){const x=(baseline.input[name]??[]).map((r,i)=>r.physicalUid??'ORDINAL-'+(i+1)),y=(current.input[name]??[]).map((r,i)=>r.physicalUid??'ORDINAL-'+(i+1));if(!same(x,y))inputChanges.push({field:name+' order',before:x,after:y});}
 const as=supportRecords(baseline,a),bs=supportRecords(current,b);
 // If either side lacks explicit persistent IDs, compare that pair by
 // physical chainage rather than misreporting an ordinal match as a move.
 const tracked=new Set(as.filter(s=>s.identity==='SAVED_UID'&&bs.some(t=>t.identity==='SAVED_UID'&&t.id===s.id)).map(s=>s.id));
 const normal=rows=>rows.map(s=>tracked.has(s.id)&&s.identity==='SAVED_UID'?s:{...s,identity:'CHAINAGE',id:String(s.chainageMm)});
 entities.push(...records(normal(as),normal(bs),s=>s.identity+':'+s.id,'supports'));
 const sourceChanges=[
  ...records(baseline.assets.pipeRows,current.assets.pipeRows,r=>String(r.id??[r.nps,r.schedule].join('|')),'pipeRows',true),
  ...records(baseline.assets.componentRows,current.assets.componentRows,r=>String(r.componentType)+'|'+String(r.id),'componentRows',true),
  ...materialChanges(baseline.assets.materialCurves,current.assets.materialCurves)
 ];
 const cases=ac.map(x=>{const y=bc.find(c=>c.name===x.name),am=governingMetrics(x),bm=governingMetrics(y);return {name:x.name,beforeStatus:x.status,afterStatus:y.status,metrics:am.map((m,i)=>metricDelta(m,bm[i])),beforeWarnings:x.warnings,afterWarnings:y.warnings};});
 return {schema:'pipetools.pipe-span.revision-comparison/v1',baseline,current,inputChanges,entityChanges:entities,sourceChanges,cases,
  notes:['Deltas are current minus baseline, not a pass/fail verdict. Partial values retain their coverage.','Matching saved IDs indicate record correspondence, not proof of common project ancestry. Untracked supports match by chainage; untracked load records by ordinal.','Both revisions are recalculated with their own retained sources, including any missing or conflicting rows.']};
}
