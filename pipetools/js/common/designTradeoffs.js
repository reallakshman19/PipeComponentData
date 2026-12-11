// Exact Pareto skyline; incomplete screening and missing metrics never imply acceptance.
const finite=Number.isFinite;
export function objectiveAxes(config,objectives,primary){
 const axes=[...new Set(config.paretoAxes??[primary])];if(!axes.length)return [primary];
 if(axes.some(k=>!Object.hasOwn(objectives,k)))throw Error('Unknown trade-off objective.');return axes;
}
// Exact fast front for one or two objectives, including equal peers.
function fastFront(group,axes,sign){
 const a=axes[0],b=axes[1],v=(r,k)=>sign(k)*r.metrics[k],sorted=group.slice().sort((x,y)=>v(x,a)-v(y,a)||(b?v(x,b)-v(y,b):0));
 if(!b)return sorted.filter(r=>v(r,a)===v(sorted[0],a));
 let best=Infinity,front=[];for(let i=0;i<sorted.length;){let j=i+1;while(j<sorted.length&&v(sorted[j],a)===v(sorted[i],a))j++;const y=v(sorted[i],b);if(y<best){for(let k=i;k<j&&v(sorted[k],b)===y;k++)front.push(sorted[k]);best=y;}i=j;}return front;
}
export function designTradeoffs(rows,baseline,axes,maximize=[]){
 const sign=k=>maximize.includes(k)?-1:1,groups={WITHIN_SCREEN:[],UNASSESSED:[]};
 for(const r of rows){r.tradeoff={status:'NOT_COMPARED',delta:Object.fromEntries(axes.map(k=>[k,finite(r.metrics[k])&&finite(baseline.metrics[k])?r.metrics[k]-baseline.metrics[k]:null]))};if(Object.hasOwn(groups,r.status)&&axes.every(k=>finite(r.metrics[k])))groups[r.status].push(r);}
 const dominates=(a,b)=>axes.every(k=>sign(k)*a.metrics[k]<=sign(k)*b.metrics[k])&&axes.some(k=>sign(k)*a.metrics[k]<sign(k)*b.metrics[k]),fronts={};
 for(const [status,group] of Object.entries(groups)){let front=[];if(axes.length<=2&&group.length)front=fastFront(group,axes,sign);else for(const r of group){if(front.some(a=>dominates(a,r)))continue;front=front.filter(a=>!dominates(r,a));front.push(r);}const ids=new Set(front.map(r=>r.id));front=group.filter(r=>ids.has(r.id));for(const r of group)r.tradeoff.status=ids.has(r.id)?status==='WITHIN_SCREEN'?'PARETO':'PROVISIONAL_PARETO':'DOMINATED';fronts[status]=front.map(r=>r.id);}
 return {axes,fronts,maximize};
}
