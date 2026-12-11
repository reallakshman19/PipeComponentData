// Corrective navigation always opens current authoritative owner, not candidate geometry.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(line,id,type,caseId,label)=>'<button type="button" data-impact-open="'+esc(type)+'" data-impact-line="'+esc(line)+'" data-impact-id="'+esc(id)+'" data-impact-case="'+esc(caseId)+'">'+esc(label)+'</button>';
export function renderImpactActions(records){
 return '<details open><summary>Affected physical identities and corrective actions</summary>'+records.map(r=>'<h5>'+esc(r.lineId)+'</h5>'+r.nodes.map(id=>'<p>Node '+esc(id)+' '+button(r.lineId,id,'node','BASE','Edit current owner restraint / coordinates')+'</p>').join('')+r.members.map(m=>'<p>'+esc(m.id+' ('+m.family+')')+(m.arcLost?' — curved geometry needs redefinition':'')+(m.beforeOwner&&m.beforeOwner!==m.afterOwner?' — source mass/catalog needs review':'')+' '+button(r.lineId,m.id,'member','BASE','Edit current owner member')+'</p>').join('')+r.references.map(x=>'<p>'+esc(x.caseId+' / '+x.id+' / '+x.field+' / '+(x.before&&x.after?'retained':x.before?'prior only':'new'))+' '+button(r.lineId,x.id,x.type,x.caseId,x.caseId==='BASE'?'Edit current owner BASE input':'Inspect current owner case')+(x.caseId!=='BASE'?button(r.lineId,x.id,x.type,x.caseId,'Open named case inputs').replace('data-impact-open="'+esc(x.type)+'"','data-impact-open="case"'):'')+'</p>').join('')).join('')+'<p>Candidate remains unapplied. BASE opens the actual physical editor; named cases open linked review (edit named cases in Section Designer). Owner edits are explicit and immediate; rerun the study afterward. Candidate references are not silently remapped.</p></details>';
}
export function impactTarget(project,lineId,id,type,caseId){
 const line=project.lines?.find(l=>l.id===lineId),g=line?.physicalRoute?.geometry;
 if(!g||!['node','member'].includes(type)||!['BASE',...(project.globalSettings?.rackCases??[]).map(c=>c.id)].includes(caseId))return null;
 if(!(type==='node'?g.nodes:g.segments).some(x=>x.id===id))return null;
 return {lineId,id,type,caseId,tab:type==='node'?'Supports':'Properties'};
}

export function guidedPhysicalTarget(project,issue){
 if(!['STRESS_EXCEEDS','SOURCE_INCOMPLETE'].includes(issue?.kind)||issue.kind==='SOURCE_INCOMPLETE'&&issue.sourceKind!=='CODE')return null;
 return impactTarget(project,issue.lineId,issue.id,'member',issue.caseId);
}
