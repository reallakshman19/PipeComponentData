// The original header rows are evidence, not a standards mapping.
const sizeCell=v=>/^\d+(?:[+/]\d+)*(?:\.\d+)?$/.test(String(v??'').trim());
export function describeBranchColumns(table){
 const rows=table.rows??[],width=Math.max(0,...rows.map(r=>r.cells.length));
 const firstData=rows.findIndex((r,i)=>i>0&&sizeCell(r.cells[0])&&sizeCell(r.cells[1]));
 const header=firstData<0?rows.slice(1):rows.slice(1,firstData);
 const data=firstData<0?[]:rows.slice(firstData);
 const columns=Array.from({length:width},(_,i)=>{
  const labels=header.map(r=>({sourceRowNumber:r.sourceRowNumber,text:r.cells[i]??''})).filter(x=>x.text.trim()&&!/^N\/A$/i.test(x.text.trim()));
  const raw=labels.map(x=>x.text.trim()),last=raw.at(-1)??'';
  // Explicit unit tokens only. The file name never establishes a unit, pressure class or standard.
  const unit= i===0&&/^(in|ins)$/i.test(last)?'in':i===1&&last.toLowerCase()==='mm'?'mm':/(?:wt\s*\/?\s*kg|(?:^|\s)kg$)/i.test(last)?'kg':null;
  const role=i===0&&unit==='in'?'Source size designation':i===1&&unit==='mm'?'Source metric size designation':unit==='kg'?'Source mass column':/\b(?:lth|len|proj)\b/i.test(last)?'Source length/projection label — endpoints unresolved':'Source column — role unresolved';
  const sourceSchedule=labels.flatMap(h=>{const a=h.text.match(/\b(?:sch\s+)?(?:STD|XS|XXS|10|40|80|160)(?:\s*-\s*(?:STD|XS|XXS|10|40|80|160))?\b/gi)??[];return a.length?[{sourceRowNumber:h.sourceRowNumber,tokens:a.map(x=>x.toUpperCase())}]:[];});
  const constructionLabels=labels.filter(h=>/\b(?:thd|thp|sock|swp|elb|lat|lol|eol|lats|els)\b/i.test(h.text));
  const values=data.map(r=>r.cells[i]);
  return {column:i+1,labels,unit,role,sourceSchedule,constructionLabels,nonblank:values.filter(v=>v!=null&&v.trim()!=='').length,unavailable:values.filter(v=>v==null||!v.trim()||/^N\/A$/i.test(v.trim())).length};
 });
 return {firstDataRow:firstData<0?null:rows[firstData].sourceRowNumber,headerRows:header.map(r=>r.sourceRowNumber),columns};
}
