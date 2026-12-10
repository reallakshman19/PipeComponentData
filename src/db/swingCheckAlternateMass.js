// Reconcile the one positively identified missing mass pair. No unit or variant defaults.
// The alternate table labels both mass columns KG; all other paired positive mass
// cells must agree exactly. Core construction lengths must match within the
// rounding precision of the metric and imperial source tables.
import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const SWING_MASS_METRIC='docs/Pipedata/Database/Vlfl/VLV51500.csv';
export const SWING_MASS_ALTERNATE='docs/Pipedata/Database/Vlfl/VLV5_Imperial_1500.csv';
export const SWING_MASS_ROW='VALVE|SWING_CHECK|FLANGED|NPS5|CL1500|RF';
const parse=s=>String(s).replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>splitCsvLine(l).map(x=>x.trim()));
const positive=x=>/^\d+(?:\.\d+)?$/.test(x??'')&&Number(x)>0;
export function reconcileSwingCheckMass(metricText,alternateText){
 const m=parse(metricText),a=parse(alternateText);
 if(m[1].join('|')!==a[1].join('|')||m[1][10]!=='RF/RTJ KG'||m[1][11]!=='BW KG')throw Error('Swing check mass source columns changed');
 const map=new Map(a.slice(2).map((r,i)=>[r[0]+'|'+r[1],{r,line:i+3}]));
 const index=m.findIndex((r,i)=>i>=2&&r[0]==='5'&&r[1]==='125'),mr=m[index],ar=map.get('5|125');
 if(index<0||!ar||!['N/A','0'].includes(mr[10])||!['N/A','0'].includes(mr[11]))throw Error('Expected missing metric mass witness changed');
 // 1 mm metric rounding + 0.005 inch source rounding + source truncation, conservative 1.6 mm.
 if([2,3,4,9].some(k=>!positive(mr[k])||!positive(ar.r[k])||Math.abs(Number(mr[k])-25.4*Number(ar.r[k]))>1.6))throw Error('Construction length witnesses disagree');
 let paired=0;
 for(const r of m.slice(2)){
  const alt=map.get(r[0]+'|'+r[1])?.r;
  if(!alt)continue;
  for(const k of [10,11])if(positive(r[k])&&positive(alt[k])){
   if(Number(r[k])!==Number(alt[k]))throw Error('Paired kg values disagree');
   paired++;
  }
 }
 if(!paired)throw Error('No corroborating paired kg values');
 const weights={};
 for(const [key,k] of [['rfRtjKg',10],['buttWeldKg',11]]){
  if(!positive(ar.r[k]))throw Error('Alternate source mass is unavailable');
  weights[key]={value:Number(ar.r[k]),basis:'SOURCE_VALUE',sourceColumn:a[1][k],unit:'kg',source:SWING_MASS_ALTERNATE,sourceRowNumber:ar.line,sourceColumnNumber:k+1,sourceCell:ar.r[k],sourceReconciliation:{metricSource:SWING_MASS_METRIC,metricRowNumber:index+1,metricCell:mr[k],method:'SAME_CONSTRUCTION_EXACT_KG_COLUMN'}};
 }
 return {rowId:SWING_MASS_ROW,pairedKgCells:paired,weights};
}
