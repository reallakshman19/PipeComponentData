import {compareSignedTrace} from './eb13-record-capture.mjs';
export function compareBendTrace(b,tab,info){
 if(tab!=='calc-bend')return compareSignedTrace(b,tab,info).filter(x=>tab!=='ranges');
 const h=b.hand,r=info.rows.find(x=>x[1]==='E')??info.rows[0],num=(v,j=0)=>v==='—'||v==null?NaN:Number(v.split(' / ')[j]);
 const pairs=[['correction',h.correction,r?.[3],0],['correction pressure',h.correctionPressure,r?.[4]==='—'?null:num(r?.[4]),1e-9],['h',h.h,num(r?.[5]),1e-8],['k in',h.k,num(r?.[6]),1e-7],['k out',h.k,num(r?.[6],1),1e-7],['i in',h.ii,num(r?.[7]),1e-7],['i out',h.io,num(r?.[7],1),1e-7],['ends',h.ends,num(r?.[8]),0]];
 return pairs.map(([key,expected,actual,tol])=>({key:'calc-bend/'+key,expected,actual,passed:typeof expected==='number'?Number.isFinite(actual)&&Math.abs(expected-actual)<=Math.max(tol,1e-8*Math.abs(expected)):actual===expected}));
}
