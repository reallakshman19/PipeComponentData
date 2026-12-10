// Exact Pareto skyline; incomplete screening and missing metrics never imply acceptance.
const finite=Number.isFinite;
export function objectiveAxes(config,objectives,primary){
 const axes=[...new Set(config.paretoAxes??[primary])];if(!axes.length)return [primary];
 if(axes.some(k=>!Object.hasOwn(objectives,k)))throw Error('Unknown trade-off objective.');return axes;
}
export function designTradeoffs(rows,baseline,axes,maximize=[]){
 const sign=k=>maximize.includes(k)?-1:1,groups={WITHIN_SCREEN:[],UNASSESSED:[]};
 for(const r of rows){r.tradeoff={status:'NOT_COMPARED',delta:Object.fromEntries(axes.map(k=>[k,finite(r.metrics[k])&&finite(baseline.metrics[k])?r.metrics[k]-baseline.metrics[k]:null]))};if(Object.hasOwn(groups,r.status)&&axes.every(k=>finite(r.metrics[k])))groups[r.status].push(r);}
 const dominates=(a,b)=>axes.every(k=>sign(k)*a.metrics[k]<=sign(k)*b.metrics[k])&&axes.some(k=>sign(k)*a.metrics[k]<sign(k)*b.metrics[k]),fronts={};
 for(const [status,group] of Object.entries(groups)){let front=[];for(const r of group){if(front.some(a=>dominates(a,r)))continue;front=front.filter(a=>!dominates(r,a));front.push(r);}const ids=new Set(front.map(r=>r.id));for(const r of group)r.tradeoff.status=ids.has(r.id)?status==='WITHIN_SCREEN'?'PARETO':'PROVISIONAL_PARETO':'DOMINATED';fronts[status]=front.map(r=>r.id);}
 return {axes,fronts,maximize};
}
