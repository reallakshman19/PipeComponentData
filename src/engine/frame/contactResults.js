export function groupNodeContacts(records){
  const groups=new Map();
  for(const r of records??[]){const list=groups.get(r.nodeId)??[];list.push(r);groups.set(r.nodeId,list);}
  return new Map([...groups].map(([id,list])=>[id,list.length===1?list[0]:{nodeId:id,state:list.some(r=>r.state==='SLIDE')?'SLIDE':list.some(r=>r.state==='STICK')?'STICK':list.some(r=>r.state==='BEARING')?'BEARING':'OPEN',stops:list,forceN:[0,1,2].map(i=>list.reduce((s,r)=>s+r.forceN[i],0))}]));
}
