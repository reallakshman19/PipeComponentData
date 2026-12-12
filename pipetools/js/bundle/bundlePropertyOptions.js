import { esc } from './bundleForm.js';
import { bundleInstallF, bundlePipeSection, convertInp, materialList, materialProblems, resolveBundleMaterial, scheduleListForNps } from './bundleProperties.js';

export function availabilityOptions(values, selected, reason, label=value=>value) {
  const selectedText=String(selected??'');
  const available=[],unavailable=[];
  for(const value of new Set([...values, ...(selectedText?[selectedText]:[])])) {
    const picked=String(value)===selectedText,issue=value?reason(value,picked):'';
    const text=`<option value="${esc(value)}"${picked?' selected':''}${issue&&!picked?' disabled':''}>${esc(label(value))}${issue?` — ${esc(issue)}`:''}</option>`;
    (issue&&!picked?unavailable:available).push(text);
  }
  return available.join('')+(unavailable.length?`<optgroup label="Unavailable for current inputs">${unavailable.join('')}</optgroup>`:'');
}

export function bundleMaterialChoices(state, row, thermal=true) {
  const isSI=state.units==='SI',tempF=convertInp(row.temp,'temp',isSI),installF=bundleInstallF(row,state.globals.ambientTemp,isSI);
  const known=Number.isFinite(tempF)&&(!thermal||Number.isFinite(installF));
  const problems=(mat,selected)=>materialProblems(resolveBundleMaterial(selected?row:{mat},tempF,installF,{thermal}),tempF,installF,thermal);
  const selectedIssues=problems(row.mat,true);
  return {options:availabilityOptions(materialList(),row.mat,(mat,selected)=>known?problems(mat,selected)[0]?.message:''),issues:selectedIssues};
}

export function bundleScheduleChoices(row, rows, {inheritSchedule=null}={}) {
  const options=['',...scheduleListForNps(row.nps,rows)];
  const problem=schedule=>{
    const section=bundlePipeSection({...row,sch:schedule},rows);
    return section.odMm>2*section.wallMm&&section.wallMm>0?'':'Section dimensions unavailable for this size and schedule.';
  };
  const issue=problem(row.sch||inheritSchedule);
  return {html:availabilityOptions(options,row.sch,problem,value=>value||(inheritSchedule!==null?'Inherit route schedule':'Select schedule')),issue};
}

export function fieldIssue(id,message) {
  return message?`<small id="${esc(id)}" class="solver-field-issue"><strong>Error</strong> · ${esc(message)}</small>`:'';
}
