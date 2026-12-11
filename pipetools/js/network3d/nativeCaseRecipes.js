import {appendCaseFamily,appendSignedRange,editNozzleCombination,removeNozzleCombination,caseReferenceWarnings} from '../../../src/engine/frame/caseFamilies.js';
import {settingsFor} from '../../../src/engine/frame/caseExecution.js';
export function nativeRecipePatch(n3,rows,kind,values){
 if(n3.rackPhysicalOwner||n3.sourceMode==='sectionLine'&&n3.rackInputMode==='linked')throw Error('Edit the source-owned rack cases in Section Designer.');
 const spec=n3.sourceMode==='editableRoute'?n3.projectCaseSpec:null;
 if(kind==='combination'||kind==='removeCombination'){
  const ids=(spec?.cases??rows).map(c=>c.id),nozzleDefinitions=kind==='removeCombination'?removeNozzleCombination(n3.frameSettings?.nozzleDefinitions??[],values.nozzleId,values.id):editNozzleCombination(n3.frameSettings?.nozzleDefinitions??[],ids,values);
  // Definitions belong to the common result schedule, not a resolved physical load case.
  return {frameSettings:{...n3.frameSettings,nozzleDefinitions},...(spec?{projectCaseSpec:spec}:{}),projectMessage:'Signed equipment schedule updated; existing physical cases retained.'};
 }
 if(spec){
  if(kind==='range')return {projectCaseSpec:{...spec,ranges:appendSignedRange(spec.ranges??[],spec.cases.map(c=>c.id),values)}};
  const reference=spec.cases.find(c=>c.id===values.reference);
  if(!reference)throw Error('Select the exact captured reference case whose physical inputs are inherited.');
  const all=appendCaseFamily(spec.cases,values),additions=all.slice(spec.cases.length).map(c=>({...c,settingsBasis:'RESOLVED',settings:settingsFor(reference.settings??{},c)}));
  return {projectCaseSpec:{...spec,cases:[...spec.cases,...additions]}};
 }
 if(kind==='range'){
  const old=n3.range??{from:'SUS',to:'OPE'},ranges=[...(old.from&&old.to?[{id:'RANGE',...old}]:[]),...(n3.authoredRanges??[])];
  const next=appendSignedRange(ranges,rows.map(c=>c.id),values);
  return {authoredRanges:[...(n3.authoredRanges??[]),next.at(-1)]};
 }
 const added=appendCaseFamily(rows,values).slice(rows.length).map(c=>{const {settings,...fields}=c,a=settings.accelerationMmS2;return {...fields,thermalEnabled:settings.thermalEnabled,...(settings.fluidDensityOverrideKgM3!==undefined?{fluidDensity:settings.fluidDensityOverrideKgM3}:{}),...(a?{ax:a[0],ay:a[1],az:a[2]}:{})};});
 return {cases:[...rows,...added]};
}

export function localCaseModePatch(n3,restore=false){
 if(restore){if(!n3.retainedProjectCaseSpec)throw Error('No retained captured case definitions.');return {projectCaseSpec:n3.retainedProjectCaseSpec,retainedProjectCaseSpec:undefined,projectCaseDraft:undefined,projectMessage:'Captured definitions restored; local case rows retained separately.'};}
 if(!n3.projectCaseSpec)return {};
 return {retainedProjectCaseSpec:n3.projectCaseSpec,projectCaseSpec:undefined,projectCaseDraft:undefined,projectMessage:'Local case editor selected. Captured case definitions retained for explicit restoration.'};
}
export function removeLocalCasePatch(n3,rows,id){
 const range=n3.range??{from:'SUS',to:'OPE'},refs=[...(range.from===id||range.to===id?['RANGE']:[]),...(n3.authoredRanges??[]).filter(r=>r.from===id||r.to===id).map(r=>r.id)];
 const cases=rows.filter(c=>c.id!==id),warnings=caseReferenceWarnings(cases.map(c=>c.id),[...(range.from&&range.to?[{id:'RANGE',...range}]:[]),...(n3.authoredRanges??[])],n3.frameSettings?.nozzleDefinitions??[]);
 return {cases,caseNodeOverrides:Object.fromEntries(Object.entries(n3.caseNodeOverrides??{}).filter(([k])=>k!==id)),projectMessage:warnings.length?'Case removed; review retained references: '+warnings.join(' '):refs.length?'Case removed; review retained range references: '+refs.join(', '):'Case removed.'};
}

// Common equipment definitions are schedule inputs, not per-case mechanical overrides.
export function networkNozzleDefinitionsPatch(n3,text,rows=n3.cases??[]){
 if(n3.rackPhysicalOwner||n3.sourceMode==='sectionLine'&&n3.rackInputMode==='linked')throw Error('Edit source-owned nozzles in Section Designer.');
 const defs=JSON.parse(String(text??'').trim()||'[]');
 if(!Array.isArray(defs)||defs.some(d=>!d||typeof d!=='object'||Array.isArray(d)||typeof d.id!=='string'||!d.id.trim())||new Set(defs.map(d=>d.id)).size!==defs.length)throw Error('Expected an array of uniquely identified equipment connections.');
 const spec=n3.sourceMode==='editableRoute'?n3.projectCaseSpec:null;
 const ids=(spec?.cases??rows).map(c=>c.id),warnings=caseReferenceWarnings(ids,spec?.ranges??n3.authoredRanges??[],defs);
 return {frameSettings:{...n3.frameSettings,nozzleDefinitions:defs},...(spec?{projectCaseSpec:spec}:{}),projectMessage:['Equipment definitions applied; actual solver reports incomplete source or load data.',...warnings].join(' ')};
}

export function removeCapturedCasePatch(n3,id){
 if(n3.sourceMode!=='editableRoute'||!n3.projectCaseSpec)throw Error('No editable captured case schedule.');
 const spec=n3.projectCaseSpec;
 if(spec.cases.filter(c=>c.id===id).length!==1)throw Error('Select one exact captured case.');
 const cases=spec.cases.filter(c=>c.id!==id),warnings=caseReferenceWarnings(cases.map(c=>c.id),spec.ranges??[],n3.frameSettings?.nozzleDefinitions??[]);
 if(n3.displayCaseId===id||n3.selectedBoundaryCaseId===id)warnings.push('Selected case '+id+' was removed; select an explicit remaining input state.');
 return {projectCaseSpec:{...spec,cases},projectCaseDraft:undefined,projectMessage:['Captured case '+id+' removed; dependent definitions retained.',...warnings].join(' ')};
}

export function capturedCaseAllowancePatch(n3,id,value,kind='CASE'){
 if(n3.sourceMode!=='editableRoute'||!n3.projectCaseSpec||n3.rackPhysicalOwner)throw Error('Edit the actual source owner or open an independent captured project.');
 const spec=n3.projectCaseSpec;
 const key=kind==='CASE'?'cases':kind==='RANGE'?'ranges':null;if(!key||(spec[key]??[]).filter(c=>c.id===id).length!==1)throw Error('Select one exact captured '+(kind==='RANGE'?'range':'case')+'.');
 if(value==null)throw Error('Exact allowance input unavailable; existing case retained.');
 const blank=String(value).trim()==='',number=blank?null:Number(value);
 if(!blank&&(!Number.isFinite(number)||number<=0))throw Error('Enter an explicit positive nominal allowable or clear the field.');
 const values=spec[key].map(c=>{if(c.id!==id)return c;const next={...c};if(blank)delete next.allowableMPa;else next.allowableMPa=number;return next;});
 return {projectCaseSpec:{...spec,[key]:values},projectCaseDraft:undefined,projectMessage:(kind==='RANGE'?'Range ':'Case ')+id+' nominal allowance '+(blank?'cleared':'updated')+'; physical settings and other cases retained.'};
}

export function capturedRangeEndpointsPatch(n3,id,from,to){
 if(n3.sourceMode!=='editableRoute'||!n3.projectCaseSpec||n3.rackPhysicalOwner)throw Error('Edit the actual source owner or open an independent captured project.');
 const spec=n3.projectCaseSpec;
 if((spec.ranges??[]).filter(r=>r.id===id).length!==1)throw Error('Select one exact captured range.');
 if(from===to||![from,to].every(x=>spec.cases.filter(c=>c.id===x).length===1))throw Error('Choose two distinct existing case endpoints.');
 const ranges=spec.ranges.map(r=>r.id===id?{...r,from,to}:r);
 return {projectCaseSpec:{...spec,ranges},projectCaseDraft:undefined,projectMessage:'Range '+id+' endpoints updated; existing allowable and other definitions retained.'};
}
