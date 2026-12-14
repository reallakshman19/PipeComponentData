// Actual native history-editor challenges, not injected result mutations.
import {checkBranchPath} from './fixtures/eb20-branch-paths.mjs';
import {integratedHistory} from './eb20-browser-readbacks.mjs';
export const editOrders=[
 ['CF01-initial-pressure',[2,2,3,4]],
 ['CF02-omit-high-load',[1,1,3,4]],
 ['CF03-stale-pressure-thermal',[1,2,2,4]],
 ['CF04-omit-reversal',[1,2,3,3]],
 ['CF05-swap-load-order',[1,3,2,4]]
];
export async function liveHistoryEdits({c,page,adv,panel,table,open,settled,download,read,num,project}){
 const records=[];
 for(const [id,order] of [...editOrders,['RESTORE',[1,2,3,4]]]){
  const rec={id,order,planned:{selection:order.length,ui:order.length*20,export:order.length*38}};
  try{
   for(const [i,j] of order.entries()){
    await open(adv);const select=adv.locator('[data-n3-history="'+i+'"]'),value='LOAD'+j;
    if(await select.inputValue()!==value)await select.selectOption(value);
   }
   await settled();await open(adv);
   rec.selected=await adv.locator('[data-n3-history]').evaluateAll(els=>els.map(e=>e.value));
   rec.selectionMatch=JSON.stringify(rec.selected)===JSON.stringify(order.map(j=>'LOAD'+j));
   await table.waitFor({state:'visible',timeout:90000});
   rec.rows=await table.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(cell=>cell.innerText.trim())));
   await open(panel);
   const actual=await read(await download(panel.locator('[data-engineering-export="json"]'),'live-'+id));
   if(actual.sourceId!==project.id||actual.result?.methodId!=='QUASISTATIC_COULOMB_HISTORY')throw Error('Live edit source/method mismatch');
   const changed={...c,history:order.map(j=>c.history[j-1])};
   const q=checkBranchPath(changed,actual.result),wrong=checkBranchPath(c,actual.result);
   rec.reference={matched:q.matched,total:q.total,complete:q.complete,trace:q.trace,matchedPaths:q.matchedPaths?.length??0};
   rec.baseline={matched:wrong.matched,total:wrong.total,complete:wrong.complete};
   const alternatives=(q.matchedPaths??[]).map(expected=>{
    const checks=[],add=(key,w,a,tol=0)=>checks.push({key,expected:w,actual:a,passed:typeof w==='string'?w===a:Number.isFinite(a)&&Math.abs(a-w)<=Math.max(tol,Math.abs(w)*1e-8)});
    for(const e of expected)integratedHistory(e,rec.rows,add,num);
    return checks;
   });
   rec.ui=alternatives.reduce((best,a)=>a.filter(x=>x.passed).length>best.filter(x=>x.passed).length?a:best,[]);
   rec.passed=rec.selectionMatch&&actual.result.status==='CALCULATED'&&q.complete&&q.matched===q.total&&rec.ui.length===rec.planned.ui&&rec.ui.every(x=>x.passed)&&(id==='RESTORE'?wrong.complete&&wrong.matched===wrong.total:!wrong.complete);
  }catch(e){rec.error=e.message;rec.passed=false;}
  records.push(rec);
 }
 return records;
}
