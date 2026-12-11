// Advisory projection of exact solved candidate and authored limits; never an approval gate.
const finite=Number.isFinite,unique=a=>[...new Set(a??[])],number=v=>finite(v)?v:null;
export function constraintReview(row,limits={}){
 const d=row?.decision??{},checks=[];
 for(const [key,limit] of Object.entries(limits??{})){
  if(!finite(limit))continue;
  const value=number(row?.metrics?.[key]),direction=key==='clearance'?'MIN':'MAX',margin=value===null?null:direction==='MIN'?value-limit:limit-value;
  checks.push({key,source:'ENTERED_LIMIT',direction,value,limit,margin,state:margin===null?'UNKNOWN':margin<0?'EXCEEDS':'WITHIN'});
 }
 const assessments=[['codeOrScreen',d.assessment],...(d.screenAssessment&&d.assessment?.assessmentKind!=='NOMINAL_SCREEN'?[['nominalScreen',d.screenAssessment]]:[]),['vendor',d.nozzle?.governing]];
 for(const [key,assessment] of assessments){
  if(!assessment)continue;
  const value=number(assessment.ratio),margin=value===null?null:1-value;
  checks.push({key,source:key==='vendor'?'RECORDED_VENDOR_RATIO':assessment.assessmentKind??'RECORDED_ASSESSMENT',direction:'MAX',value,limit:1,margin,state:margin===null?'UNKNOWN':margin<0?'EXCEEDS':'WITHIN',id:assessment.id??null,lineId:assessment.lineId??null,caseId:assessment.caseId??null,authority:assessment.source??null,basis:assessment.basis??null});
 }
 const violations=unique(row?.violations),unknown=unique([...(row?.unknown??[]),...(row?.coverageIssues??[])]),warnings=unique(row?.warnings);
 if(d.codeCoverage?.requested>d.codeCoverage?.available)unknown.push('Recorded code equation coverage incomplete.');
 if(d.nozzle&&(d.nozzle.coverage?.expected||d.nozzle.warnings?.length)&&!d.nozzle.complete)unknown.push('Recorded vendor nozzle coverage incomplete.');
 const status=row?.status==='INVALID'?'INVALID':violations.length||checks.some(c=>c.state==='EXCEEDS')||row?.status==='EXCEEDS'?'RECORDED_EXCEEDANCE':unknown.length||checks.some(c=>c.state==='UNKNOWN')||row?.status==='UNASSESSED'?'INCOMPLETE':'NO_RECORDED_EXCEEDANCE';
 return {status,checks,violations,unknown:unique(unknown),warnings,assessmentCoverage:row?.assessmentCoverage??[]};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>finite(v)?Number(v.toPrecision(7)).toLocaleString('en-US'):'—';
export function renderConstraintReview(review,baseline=null,units={}){
 if(!review)return '';
 const list=(label,values)=>values?.length?'<p><strong>'+esc(label)+'</strong></p><ul>'+values.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':'';
 return '<details open data-constraint-review><summary>Constraint diagnosis — '+esc(review.status.replaceAll('_',' '))+'</summary><p>Margins in native units; negative margin exceeds. Missing data is not a pass. Advisory, not design approval.</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Constraint / source</th><th>Baseline</th><th>Selected</th><th>Limit</th><th>Margin</th><th>Recorded status</th></tr></thead><tbody>'+review.checks.map(c=>{const before=baseline?.checks?.find(b=>b.key===c.key&&b.source===c.source&&b.direction===c.direction);return '<tr><td>'+esc([c.key,units[c.key]??(['codeOrScreen','nominalScreen','vendor'].includes(c.key)?'ratio':''),c.source,c.lineId,c.id,c.caseId,c.authority,c.basis].filter(Boolean).join(' / '))+'</td><td>'+num(before?.value)+'</td><td>'+num(c.value)+'</td><td>'+esc(c.direction)+' '+num(c.limit)+'</td><td>'+num(c.margin)+'</td><td>'+esc(c.state)+'</td></tr>';}).join('')+'</tbody></table></div>'+((review.assessmentCoverage??[]).length?'<details><summary>Named-case equilibrium versus assessment</summary>'+review.assessmentCoverage.map(a=>'<p>'+esc(a.lineId+' / '+a.caseId+' · equilibrium '+a.equilibrium+' · assessment '+a.assessment+' · '+(a.assessmentBasis??'Recorded basis not available'))+'</p>'+list('Affected members',a.issues.map(i=>[i.id,i.status,...i.reasons].filter(Boolean).join(' / ')))).join('')+'</details>':'')+list('Actual violations',review.violations)+list('Unresolved inputs / coverage',review.unknown)+list('Warnings',review.warnings)+'</details>';
}

// A recorded failing ratio must not be advertised as a within-screen recommendation.
// Keep incomplete coverage and native failures visible; never change editable input authority.
export function reconcileConstraintScreen(row,limits={}){
 const review=constraintReview(row,limits);
 const recorded=review.checks.filter(c=>c.state==='EXCEEDS'&&c.source!=='ENTERED_LIMIT').map(c=>'Recorded '+c.source+' exceeds one'+([c.lineId,c.id,c.caseId].filter(Boolean).length?' / '+[c.lineId,c.id,c.caseId].filter(Boolean).join(' / '):''));
 if(row.status==='INVALID'||!recorded.length)return {...row,constraintReview:review};
 const next={...row,status:'EXCEEDS',violations:unique([...(row.violations??[]),...recorded])};
 return {...next,constraintReview:constraintReview(next,limits)};
}
