import {diagnoseDesign} from './designDiagnosis.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rackMap={STRESS_EXCEEDS:['stress',['heights','widths','guideLeftFt','guideRightFt','physicalProfiles']],SUPPORT_REACTION:['force',['guideLeftFt','guideRightFt','stiffnessScales','physicalProfiles']],CLEARANCE_SHORTFALL:['clearance',['heights','widths','transverseSteps','spacingProfiles','bayProfiles','physicalProfiles']],SHARED_MOVEMENT:['movement',['stiffnessScales','heights','widths','physicalProfiles']],NOZZLE_EXCEEDS:['nozzle',['heights','widths','guideLeftFt','guideRightFt','stiffnessScales','spacingProfiles','physicalProfiles']]};
const loopMap={STRESS_EXCEEDS:['stress',['depths','widths','leftGuides','rightGuides']],SUPPORT_REACTION:['anchor',['depths','widths','leftGuides','rightGuides']]};
export function guidanceRows(scope,row){
 if(scope==='rack')return rackGuidanceRows(row);
 const m=row?.metrics??{},d={assessment:Number.isFinite(m.utilization)?{id:row.governingSegmentId,ratio:m.utilization,assessmentKind:'NOMINAL_SCREEN'}:null,support:Number.isFinite(m.anchor)?{id:'Anchor resultant'}:null,codeCoverage:{requested:1,available:Number.isFinite(m.utilization)?1:0}};
 return diagnoseDesign(d);
}
export function guidedStudyDraft(scope,draft,issue,values,lines=[]){
 const map=scope==='rack'?rackMap:loopMap,entry=map[issue?.kind],field=String(values.field??''),raw=String(values.alternatives??'').trim();
 if(!entry||!entry[1].includes(field)||!raw)throw Error('Choose an applicable variable and enter explicit alternatives. Source gaps require source data, not optimization.');
 const objective=scope==='rack'&&issue.objective?issue.objective:entry[0],next={...draft,objective,paretoAxes:[...new Set([...(draft.paretoAxes??[]),objective])]};
 const needsLine=['heights','widths','guideLeftFt','guideRightFt'].includes(field)&&scope==='rack';
 if(needsLine){
  const id=String(values.lineId??''),line=lines.find(l=>l.id===id&&!l.physicalRoute);
  if(!line)throw Error('Select the exact editable schematic line; use physical profiles for actual routes.');
  const key=field==='heights'?'H_ft':field==='widths'?'W_ft':field;
  next.individual={...draft.individual,[id]:{...draft.individual?.[id],[key]:raw}};
 }else next[field]=raw;
 if(scope==='rack'&&issue.kind==='NOZZLE_EXCEEDS'){
  next.nozzleLine=issue.lineId??'';next.nozzleId=issue.id??'';next.nozzleCase=issue.caseId??'';
 }
 // Existing limits/bounds remain unchanged; existing prepare function validates the complete edited draft.
 return next;
}
export function guidanceReference(basis=''){return basis.startsWith('Selected candidate')?'Candidate findings guide a new comparison against the unchanged owner baseline. Existing draft variables are retained; candidate changes are not implicitly applied.':'Owner baseline is the calculation source.';}
export function renderGuidedStudy(scope,row,lines=[],basis=''){
 const issues=guidanceRows(scope,row),map=scope==='rack'?rackMap:loopMap;if(!issues.length)return '';
 return '<details data-guided-study><summary>Configure corrective study from actual governing results'+(basis?' — '+esc(basis):'')+'</summary><p>'+esc(guidanceReference(basis))+'</p>'+issues.map((x,i)=>'<div data-guided-issue="'+i+'" data-guided-kind="'+esc(x.kind)+'"><p><strong>'+esc(x.kind.replaceAll('_',' ')+(x.objective?' / '+x.objective:''))+'</strong> '+esc([x.lineId,x.id,x.caseId].filter(Boolean).join(' / '))+' — ' +esc(x.action)+'</p>'+((scope==='rack'&&x.kind==='SOURCE_INCOMPLETE'&&x.caseId&&x.caseId!=='BASE'&&['CODE','CASE'].includes(x.sourceKind))?'<button type="button" data-guided-case-input>Locate named case assessment input</button>':'')+(map[x.kind]?'<label>Variable <select data-guided-field="field"><option value="">Choose</option>'+map[x.kind][1].map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>'+(scope==='rack'?'<label>Source line (schematic edits)<select data-guided-field="lineId"><option value="">Choose</option>'+lines.filter(l=>!l.physicalRoute).map(l=>'<option '+(x.lineId===l.id?'selected':'')+'>'+esc(l.id)+'</option>').join('')+'</select></label>':'')+'<label>Explicit alternatives / profile rows<textarea rows="2" data-guided-field="alternatives"></textarea></label><button type="button" data-guided-configure>Configure existing study</button> <button type="button" data-guided-execute>Configure and calculate</button>'+(scope==='rack'?' <button type="button" data-guided-source>Locate governing owner</button>':'')+'<p role="status" data-guided-status></p>':'<p>Review the source inputs; no fabricated candidate generated.</p><button type="button" data-guided-source>Locate source inputs</button><p role="status" data-guided-status></p>')+'</div>').join('')+'</details>';
}
export function bindGuidedStudy(root,scope,row,lines,read,validate,apply,focusSource){
 const issues=guidanceRows(scope,row);
 root.querySelectorAll('[data-guided-case-input]').forEach(el=>el.addEventListener('click',()=>{const section=el.closest('[data-guided-issue]'),issue=issues[Number(section.dataset.guidedIssue)];if(!focusSource?.({...issue,sourceKind:'CASE_ASSESSMENT_INPUT'}))section.querySelector('[data-guided-status]').textContent='Exact named case assessment input unavailable; original source retained.';}));
 root.querySelectorAll('[data-guided-source]').forEach(el=>el.addEventListener('click',()=>{const section=el.closest('[data-guided-issue]');if(!focusSource?.(issues[Number(section.dataset.guidedIssue)]))section.querySelector('[data-guided-status]').textContent='Exact source not available here; open the source owner editor. Existing inputs retained.';}));
 root.querySelectorAll('[data-guided-configure],[data-guided-execute]').forEach(el=>el.addEventListener('click',()=>{const section=el.closest('[data-guided-issue]'),values=Object.fromEntries([...section.querySelectorAll('[data-guided-field]')].map(f=>[f.dataset.guidedField,f.value]));try{const draft=guidedStudyDraft(scope,read(),issues[Number(section.dataset.guidedIssue)],values,lines);const plan=validate(draft);apply(draft,el.hasAttribute('data-guided-execute')?plan:null);}catch(e){section.querySelector('[data-guided-status]').textContent=e.message+' Existing draft retained.';}}));
}

// Resolve only identities present in owner, never substitute a different case or line.
export function guidedOwnerTarget(issue,lines=[],caseIds=[]){
 return {lineId:lines.some(l=>l.id===issue?.lineId)?issue.lineId:null,caseId:caseIds.includes(issue?.caseId)?issue.caseId:null,nozzle:issue?.kind==='NOZZLE_EXCEEDS'||issue?.sourceKind==='NOZZLE'};
}

export function rackGuidanceRows(row){
 const d=row?.decision??{},out=diagnoseDesign(d).map(q=>{if(q.kind!=='STRESS_EXCEEDS')return q;const match=x=>x?.id===q.id&&x?.caseId===q.caseId&&x?.lineId===q.lineId;const a=q.message.includes('nominal')||d.assessment?.assessmentKind==='NOMINAL_SCREEN'?d.screenAssessment:d.assessment;return match(a)?{...q,objective:a.assessmentKind==='CODE_EQUATION'?'codeUtilization':'nominalUtilization'}:q;});
 for(const a of row?.assessmentCoverage??[])for(const issue of a.issues??[])out.push(...assessmentGuidance(issue));
 for(const reason of row?.coverageIssues??[]){const source=coverageRepairTarget(reason);if(!source)continue;out.push({kind:'SOURCE_INCOMPLETE',...source,message:reason,action:reason+'. Repair the actual source and rerun the existing study; no geometry alternative is inferred.'});}
 const definitions={stress:['STRESS_EXCEEDS',d.member],nominalUtilization:['STRESS_EXCEEDS',row?.utilizationStudy?.nominalUtilization?.governing],codeUtilization:['STRESS_EXCEEDS',row?.utilizationStudy?.codeUtilization?.governing],force:['SUPPORT_REACTION',d.support],clearance:['CLEARANCE_SHORTFALL',d.clearance],movement:['SHARED_MOVEMENT',d.movement],nozzle:['NOZZLE_EXCEEDS',row?.nozzleStudy?.vendor??d.nozzle?.governing],nozzleForce:['NOZZLE_EXCEEDS',row?.nozzleStudy?.force],nozzleMoment:['NOZZLE_EXCEEDS',row?.nozzleStudy?.moment]};
 for(const c of row?.constraintReview?.checks??[]){
  if(c.source!=='ENTERED_LIMIT'||c.state!=='EXCEEDS'||!definitions[c.key])continue;
  const [kind,source]=definitions[c.key];if(!source)continue;
  const message='Entered '+c.key+' limit exceeded: '+c.value+' vs '+c.limit+'.';
  const existing=out.find(x=>x.kind===kind&&x.id===(source.id??source.a??source.groupId??null)&&x.lineId===(source.lineId??source.a??null)&&x.caseId===(source.caseId??null)&&(!x.objective||x.objective===c.key));
  const issue={kind,id:source.id??source.a??source.groupId??null,lineId:source.lineId??source.a??null,caseId:source.caseId??null,message,action:message+' Compare explicit geometry or stiffness alternatives and review all other constraints.',objective:c.key};
  if(existing&&!existing.objective)Object.assign(existing,issue);else out.push(issue);
 }
 return out;
}

export function coverageRepairTarget(reason){
 const s=String(reason??''),parts=s.split(' / ');
 if(/^(Geometry unavailable|Discontinuous geometry|BASE equilibrium unavailable|BASE frame )/.test(s))return {sourceKind:'GEOMETRY',lineId:parts[1]??null,id:null,caseId:'BASE'};
 if(s.startsWith('Named case ')){if(parts.length>2)return null;return {sourceKind:'CASE',lineId:null,id:null,caseId:parts[0].slice('Named case '.length)};}
 if(s.startsWith('BASE shared compatibility '))return {sourceKind:'COUPLING',lineId:null,id:null,caseId:'BASE'};
 if(s.startsWith('Layout '))return {sourceKind:'LAYOUT',lineId:null,id:null,caseId:null};
 if(s.startsWith('Bay '))return {sourceKind:'LAYOUT',lineId:null,id:null,caseId:null};
 return null;
}

export function assessmentGuidance(issue){
 const identity={sourceKind:issue.sourceKind,id:issue.id,lineId:issue.lineId,caseId:issue.caseId},reason=issue.reasons.join('; '),out=[];
 const exceeded=issue.status==='FAILED'&&[issue.nominalRatio,issue.codeRatio].some(r=>Number.isFinite(r)&&r>1);
 if(exceeded)for(const [objective,label,ratio] of [['codeUtilization','code equation',issue.codeRatio],['nominalUtilization','nominal screen',issue.nominalRatio]])if(Number.isFinite(ratio)&&ratio>1){const message='Recorded '+label+' utilization exceeds one; '+reason;out.push({kind:'STRESS_EXCEEDS',...identity,objective,message,action:message+' Compare actual physical or schematic alternatives; retain the same assessment basis.'});}
 if(!exceeded||issue.pressureFailed||issue.reasons.some(w=>!/^(Recorded member assessment FAILED\.?$)/.test(w)))out.push({kind:'SOURCE_INCOMPLETE',...identity,message:reason,action:reason+' Locate exact source, review applicable assessment basis and recalculate.'});
 return out;
}
