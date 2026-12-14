// Capture the actual rendered table, not a reconstructed report image.
export async function inspectRecordTable(page,panel,tab,caseId,expectedRows){
 const select=panel.locator('[data-record-table]'),cases=panel.locator('[data-record-case]'),target=panel.locator('[data-record-rows]');
 await select.selectOption(tab);await cases.selectOption(caseId);
 await target.locator('tbody tr').first().waitFor({state:'visible'});
 await target.scrollIntoViewIfNeeded();
 await target.evaluate(async el=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 const info=await target.evaluate(el=>{const r=el.getBoundingClientRect(),s=el.querySelector('.bundle-table-scroll'),rows=[...el.querySelectorAll('tbody tr')].map(tr=>[...tr.cells].map(td=>td.innerText.trim()));return {headers:[...el.querySelectorAll('thead th')].map(th=>th.innerText.trim()),rows,width:r.width,viewport:innerWidth,left:r.left,right:r.right,scrollWidth:s?.scrollWidth,clientWidth:s?.clientWidth};});
 if(!info.rows.length||info.rows.some(r=>r[tab==='equipment'?1:0]!==caseId))throw Error(tab+': missing or stale case rows');
 if(expectedRows!=null&&info.rows.length!==expectedRows)throw Error(tab+': expected '+expectedRows+' rows, got '+info.rows.length);
 if(info.width>info.viewport+1||info.left<-.5||info.right>info.viewport+1)throw Error(tab+': record is outside viewport '+JSON.stringify(info));
 return info;
}
export function compareSignedTrace(b,tab,info){
 const values=v=>String(v??'').split(' / ').map(x=>x.trim()===''?NaN:Number(x));
 const h=b.hand,byId=id=>info.rows.find(r=>r[1]===id),row=tab==='frame-motion'?byId('B'):tab==='frame-reactions'?byId('A'):info.rows[0];
 if(!row)throw Error(tab+': required row absent');
 let pairs=[];
 if(tab==='frame-motion')pairs=h.motion.map((v,i)=>[v,[...values(row[2]),...values(row[3])][i],1e-7]);
 if(tab==='frame-reactions')pairs=h.reaction.map((v,i)=>[v,[...values(row[3]),...values(row[4])][i],1e-6]);
 if(tab==='calc-pressure')pairs=[[h.P,values(row[3])[0],1e-9],[h.C,Number(row[6]),1e-7],[h.eps,Number(row[8]),1e-12],[h.vm,Number(row[9]),1e-6]];
 if(tab==='ranges')pairs=[[h.indexed,Number(row[6]),.00051]];
 return pairs.map(([expected,actual,absTol],i)=>({key:tab+'/'+i,expected,actual:Number.isFinite(actual)?actual:null,passed:Number.isFinite(actual)&&Math.abs(expected-actual)<=Math.max(absTol,1e-7*Math.abs(expected))}));
}
