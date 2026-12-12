// Readable source-value index. Preserve the actual mounted label index across filters.
const remembered=new WeakMap();
export function bindDimensionReaderSearch(reader,entries){
 const doc=reader.ownerDocument,previous=remembered.get(reader)??{query:'',limited:false};
 remembered.set(reader,previous);
 const tools=doc.createElement('div');tools.className='dimension-reader-tools';
 const query=doc.createElement('input');query.type='search';query.placeholder='Find drawing dimension';query.setAttribute('aria-label','Find drawing dimension');query.value=previous.query;
 const label=doc.createElement('label'),limited=doc.createElement('input');limited.type='checkbox';limited.checked=previous.limited;label.append(limited,' Small labels only');
 const count=doc.createElement('output');count.setAttribute('aria-live','polite');tools.append(query,label,count);reader.append(tools);
 const list=doc.createElement('div');list.className='dimension-reader-list';reader.append(list);
 for(const entry of entries){
  const button=doc.createElement('button');button.type='button';button.dataset.dimensionReaderIndex=String(entry.index);button.dataset.dimensionReaderPath=entry.path??'';
  const name=doc.createElement('span'),value=doc.createElement('strong'),hint=doc.createElement('small');name.textContent=entry.name;value.textContent=entry.value;hint.textContent=entry.height.toFixed(1)+' px on drawing';
  button.append(name,value,hint);if(entry.limited)button.dataset.spaceLimited='true';list.append(button);
 }
 const apply=()=>{previous.query=query.value;previous.limited=limited.checked;const words=query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);let n=0;[...list.children].forEach((b,i)=>{const e=entries[i];b.hidden=(limited.checked&&!e.limited)||!words.every(w=>(e.name+' '+e.value+' '+(e.path??'')).toLowerCase().includes(w));if(!b.hidden)n++;});count.textContent=n+' / '+entries.length+' dimensions';};
 query.oninput=apply;limited.onchange=apply;apply();
}
