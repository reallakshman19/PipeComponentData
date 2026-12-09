import {splitCsvLine} from '../sourceParsers/csvCells.js';
const root='docs/Pipedata/Database/Ftbw/';
export const BW_REFERENCE_MAP=Object.freeze({
 FTBW1:[['ELBOW_45','odMm',2],['ELBOW_45','centerToEndMm',4]],
 FTBW2:[['ELBOW_45','odMm',2],['ELBOW_90','odMm',2],['ELBOW_45','centerToEndMm',3],['ELBOW_90','centerToEndMm',4]],
 FTBW2A:[['ELBOW_90_SR','odMm',2],['ELBOW_90_SR','centerToEndMm',4]],
 FTBW3:[['RETURN_180_LR','odMm',2],['RETURN_180_LR','flatToBackMm',3],['RETURN_180_LR','centerToEndMm',4],['RETURN_180_LR','sourceTotalMm',5]],
 FTBW3A:[['RETURN_180_SR','odMm',2],['RETURN_180_SR','flatToBackMm',3],['RETURN_180_SR','centerToEndMm',4],['RETURN_180_SR','sourceTotalMm',5]],
 FTBW6:[['TEE_STRAIGHT','odMm',2],['TEE_STRAIGHT','centerToEndMm',4]],
 FTBW7:[['TEE_REDUCING','odMm',2],['TEE_REDUCING','centerToEndMm',3]],
 FTBW8:[['CAP','odMm',2],['CAP','overCapMm',4],['CAP','overCapE1Mm',7]],
 FTBW9:[['CONCENTRIC','largeEndOdMm',2]],
 FTBW11:[['STUB_END_SHORT','odMm',2],['STUB_END_LONG','odMm',2],['STUB_END_SHORT','lapOdMm',6],['STUB_END_LONG','lapOdMm',6],['STUB_END_SHORT','minEndOdMm',7],['STUB_END_LONG','minEndOdMm',7],['STUB_END_SHORT','maxEndOdMm',8],['STUB_END_LONG','maxEndOdMm',8],['STUB_END_SHORT','lapRadiusMm',9],['STUB_END_LONG','lapRadiusMm',9],['STUB_END_SHORT','overallLengthMm',5],['STUB_END_LONG','overallLengthMm',5]]
});
const numeric=x=>/^\d+(?:\.\d+)?$/.test(x??'')&&Number(x)>0?Number(x):null;
const size=r=>String(r.largeNps??r.nps??'').split('x')[0];
const branch=r=>String(r.smallNps??String(r.nps??'').split('x')[1]??'');
const subtype=r=>r.subtype??r.reducerType;
export const referencePaths=()=>Object.keys(BW_REFERENCE_MAP).map(k=>root+k+'.csv');
export const referencePackPaths=['fittings.json','fittings-bw-elbow-sr-expanded.json','fittings-bw-return-lr-expanded.json','fittings-bw-return-sr-expanded.json','fittings-stub-end-expanded.json','reducers.json'].map(p=>'data/normalized/'+p);
export function reconcileBwReferences(read){
 const rows=referencePackPaths.flatMap(p=>JSON.parse(read(p)).rows);
 const buckets=new Map();
 for(const r of rows){const key=subtype(r)+'|'+size(r);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);}
 const entries=Object.entries(BW_REFERENCE_MAP).map(([code,mappings])=>{
  const source=root+code+'.csv',lines=read(source).replace(/^\uFEFF/,'').split(/\r?\n/),h=splitCsvLine(lines[1]).map(x=>x.trim());
  const summary={numericReferenceCells:0,comparisons:0,exact:0,different:0,unavailableRuntime:0,noRuntimeMatch:0},fields={},witnesses=[];
  const compare=(type,key,col,c,row,small=null)=>{
   const v=numeric(c[col]);if(v==null)return;
   const field=fields[type+'.'+key]??={referenceCells:0,comparisons:0,exact:0,different:0,unavailableRuntime:0,noRuntimeMatch:0,maxAbsDeltaMm:0};field.referenceCells++;summary.numericReferenceCells++;
   const matches=(buckets.get(type+'|'+c[0])??[]).filter(r=>small==null||branch(r)===small);
   if(!matches.length){field.noRuntimeMatch++;summary.noRuntimeMatch++;return;}
   for(const r of matches){const actual=r.dimensions?.[key]?.value;
    if(actual==null){field.unavailableRuntime++;summary.unavailableRuntime++;continue;}
    const delta=actual-v;field.comparisons++;summary.comparisons++;
    if(delta===0){field.exact++;summary.exact++;}
    else{field.different++;summary.different++;field.maxAbsDeltaMm=Math.max(field.maxAbsDeltaMm,Math.abs(delta));
     if(witnesses.length<16)witnesses.push({referenceRow:row,referenceColumn:col+1,referenceHeader:h[col],referenceCell:c[col],runtimeId:r.id,runtimeSource:r.source,runtimeValue:actual,deltaMm:delta,field:key});}
   }
  };
  for(let i=2;i<lines.length;i++){
   const c=splitCsvLine(lines[i]).map(x=>x.trim());if(!c[0])continue;
   for(const [type,key,col] of mappings)compare(type,key,col,c,i+1);
   if(code==='FTBW7'||code==='FTBW9')for(let j=4;j<h.length-1;j++)if(/^\d+(?:\+\d+\/\d+)?$/.test(h[j]))compare(code==='FTBW7'?'TEE_REDUCING':'CONCENTRIC',code==='FTBW7'?'branchCenterToEndMm':'overallLengthMm',j,c,i+1,h[j]);
  }
  return {source,disposition:'REFERENCE_COMPARED_NOT_RUNTIME_ROWS',headers:h,scope:code==='FTBW11'?'Pattern unspecified; compare both independently, never select by closeness':code==='FTBW9'?'Concentric reference comparison only; no eccentric identity inferred':'Explicit mapped dimensional fields only; ambiguous or unlabelled cells not interpreted',summary,fields,witnesses};
 });
 return {schema:'pipespec-bw-reference-reconciliation/v1',policy:'Exact comparison of raw reference and stored schedule-specific dimensions. Differences are reported, never used to overwrite runtime values. Counts are comparisons, not unique defects. No mass, tolerance or construction inferred from an unlabeled cell.',entries};
}
