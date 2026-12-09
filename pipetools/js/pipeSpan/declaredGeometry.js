import {normalizePipeSpanInput,resolveSpanRow} from './calculate.js';
import {spanNumeric as number,sectionInput,resolveReducerEndpoints} from './sectionGeometryInput.js';

// Geometry projection is independent of E, load, corrosion and the solve.
// Never send these display-only records to either numerical solver.
export function buildDeclaredSpanGeometry(input,base,bays,endMm,assets={}){
  if(!(endMm>0)||!base.row||!base.input)return [];
  const records=resolveReducerEndpoints(Array.isArray(input.sectionOverrides)?input.sectionOverrides:[],assets,[]);
  const intervals=records.map((r,i)=>({...r,index:i,startMm:number(r.startM)===null?null:number(r.startM)*1000,endMm:number(r.endM)===null?null:number(r.endM)*1000}));
  const located=intervals.filter(r=>r.startMm!==null&&r.endMm!==null&&r.endMm>r.startMm);
  const ambiguous=located.length!==intervals.length;
  const cuts=new Set([0,endMm,...bays.flatMap(b=>[b.startMm,b.endMm])]);
  for(const r of located)for(const x of [r.startMm,r.endMm])if(x>0&&x<endMm)cuts.add(x);
  const sorted=[...cuts].sort((a,b)=>a-b),out=[];
  for(let i=1;i<sorted.length;i++){
    const a=sorted[i-1],b=sorted[i],mid=(a+b)/2;
    const matches=located.filter(r=>mid>=r.startMm&&mid<r.endMm),r=matches[0];
    const kind=r?.kind??'PIPE',recordIndex=r?.index??null;
    const invalid=ambiguous||matches.length>1||r&&(r.startMm<0||r.endMm>endMm||!['PIPE','REDUCER'].includes(kind));
    const at=x=>{
      if(invalid)return {row:{odMm:null,thicknessMm:null,insulationMm:null},input:{insulation:null}};
      if(!r)return {row:base.row,input:base.input};
      const u=(x-r.startMm)/(r.endMm-r.startMm),inp=normalizePipeSpanInput(sectionInput(r,base,u),base.constants);
      const {row}=resolveSpanRow(inp,assets);
      // Unknown DB endpoint is never replaced by an earlier explicit value.
      if(r.geometrySource==='ENDPOINT_DB')return {row:{...row,odMm:null,thicknessMm:null},input:inp};
      return {row,input:inp};
    };
    const ra=at(a),rb=at(b),rc=at(mid);
    const D=rc.row.odMm,t=rc.row.thicknessMm;
    out.push({id:'GEO'+i,recordIndex,kind,startMm:a,endMm:b,odMm:D,wallMm:t,insulationMm:rc.row.insulationMm,
      startOdMm:ra.row.odMm,endOdMm:rb.row.odMm,geometryBasis:r?.endpointSourceIds?'DB_ENDPOINTS':r?.geometrySource==='ENDPOINT_DB'?'DB_ENDPOINTS':rc.row.geometryBasis,
      calculation:rc,startCalculation:ra,endCalculation:rb,
      unknownGeometry:!!invalid||!(ra.row.odMm>0&&rb.row.odMm>0),displayOnly:true});
  }
  return out;
}
// Keep location ownership even when an entered force or component mass is missing.
export function declaredUnknownPoints(input,loads,endMm){
  const out=[];
  for(const [records,indexKey,kind] of [[input.pointLoads,'pointIndex','point'],[input.componentLoads,'componentIndex','component']]){
    for(const [i,r] of (Array.isArray(records)?records:[]).entries()){
      const x=number(r.chainageM);
      if(x===null||x<0||x*1000>endMm||loads.some(l=>l.chainageMm!=null&&l[indexKey]===i))continue;
      out.push({chainageMm:x*1000,[indexKey]:i,kind:r.kind??kind,label:r.label??r.kind??'Point force'});
    }
  }
  return out;
}
