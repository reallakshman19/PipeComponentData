// Compare the actual source-member record; do not accept the first row of a mixed table.
const num=(v,j=0)=>v==='—'||v==null||String(v).trim()===''?NaN:Number(String(v).split(' / ')[j]);
const pair=(key,expected,actual,tol=0,rel=1e-7)=>({key,expected,actual,passed:typeof expected==='number'?Number.isFinite(actual)&&Math.abs(expected-actual)<=Math.max(tol,rel*Math.abs(expected)):actual===expected});
export function compareBendTrace(b,tab,info,elbowId){
 const h=b.hand,rows=info.rows,byId=id=>rows.find(x=>x[1]===id),r=byId(elbowId),p=(key,w,v,t)=>pair(tab+'/'+key,w,v,t);
 if(tab==='frame-motion')return [['B',h.motion],...(h.ends?[['C',h.tip]]:[])].flatMap(([id,w])=>w.map((v,i)=>p(id+'/'+i,v,num(byId(id)?.[i<3?2:3],i%3),1e-8)));
 if(tab==='frame-reactions')return h.reaction.map((v,i)=>p('A/'+i,v,num(byId('A')?.[i<3?3:4],i%3),1e-6));
 if(tab==='calc-pressure')return [p('basis',h.basis,r?.[2]),p('pressure',h.P,num(r?.[3]),1e-9),p('closed axial',h.C,num(r?.[6]),1e-7),p('closed force',h.C*h.A,num(r?.[7]),1e-3),p('strain',h.eps,num(r?.[8]),1e-12),p('VM',h.vm,num(r?.[9]),1e-6)];
 if(tab==='calc-bend'){
  const m=b.geometry.segments.find(s=>s.id==='E').meta,c=m.bendRigidCorrection;
  return [p('method',m.bendFactorMethod,r?.[2]),p('correction',h.correction,r?.[3]),p('correction pressure',h.correctionPressure,r?.[4]==='—'?null:num(r?.[4]),1e-9),p('h',h.h,num(r?.[5]),1e-8),p('k in',h.k,num(r?.[6]),1e-7),p('k out',h.k,num(r?.[6],1),1e-7),p('i in',h.ii,num(r?.[7]),1e-7),p('i out',h.io,num(r?.[7],1),1e-7),p('ends',h.ends,num(r?.[8])),...(c?[p('end k',c.k,num(r?.[9]),1e-9),p('end i',c.i,num(r?.[9],1),1e-9)]:[])];
 }
 return [];
}
export async function declaredBendRows(b,key,loc){
 const s=b.geometry.segments.find(x=>x.id==='E'),m=s.meta,h=b.hand,p=(name,w,a,t)=>pair('declared/'+name,w,a,t);
 if(key==='member-E'){
  const rows=await loc.locator('[data-n3-physical-member-basis] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));
  const value=name=>rows.find(r=>r[0]===name)?.[1],mat=await loc.locator('[data-n3-member-basis] tbody tr').first().evaluate(r=>[...r.cells].map(c=>c.textContent.trim()));
  return [p('E',h.E,num(mat[1]),1e-7),p('G',h.G,num(mat[2]),1e-7),p('nu',m.poisson,num(mat[3]),1e-12),p('radius',m.bendRadiusMm,num(value('Bend radius mm')),1e-9),p('sweep',m.arc.sweepRad,num(value('Arc sweep rad')),1e-12),p('method',m.bendFactorMethod,value('Bend factor method')),p('correction',m.bendPressureCorrection,value('Bend pressure correction')),p('flexibility option',m.bendFlexibilityOption,value('Flexibility option')),...(m.bendRigidCorrection?[p('ends',m.bendRigidCorrection.ends,num(value('Declared rigid end count'))),p('end k',m.bendRigidCorrection.k,num(value('Declared end k / i multipliers')),1e-12),p('end i',m.bendRigidCorrection.i,num(value('Declared end k / i multipliers'),1),1e-12),p('edition',m.bendRigidCorrection.edition,value('Declared end correction edition')),p('source',m.bendRigidCorrection.source,value('Declared end correction source'))]:[])];
 }
 if(key==='case-input'){const r=await loc.locator('[data-n3-captured-case-table] tbody tr').first().evaluate(r=>[...r.cells].map(c=>c.textContent.trim()));return [p('case','BENCH',r[0]),p('pressure',h.P,num(r[7]),1e-9),p('pressure basis',h.basis,r[8])];}
 if(key==='nodal-input'){const rows=await loc.locator('[data-n3-nodal-action-basis] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim()))),n=h.ends?'C':'B',r=rows.find(r=>r[0]==='BENCH'&&r[1]===n&&r[2]==='Applied nodal load');return [p('load node',n,r?.[1]),p('moment',h.moment,num(r?.[8]),1e-6)];}
 return [];
}
