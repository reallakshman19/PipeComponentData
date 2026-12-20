import { editIsoCaseInputs, ISO_CASE_MODE, ISO_OPERATING_INPUTS } from '../../../src/iso3d/isoCaseInputs.js';
import { resolveIsoScreeningSc } from '../../../src/iso3d/isoCaseAllowables.js';
import { ISO_PROCESS_DEFAULTS } from '../../../src/iso3d/isoProcessDefaults.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { clearIsoCanvasAction } from './isoCanvasGestureActions.js';
import { isoSavedAttr } from './isoSavedFields.js';

const esc = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = value=>Number.isFinite(value)?Number(value.toFixed(3)):'—';
const numberField=(key,label,value,min='',saved=value)=>`<label>${esc(label)}<input type="number" name="${key}" value="${esc(value)}" step="any" ${min!==''?`min="${min}"`:''}${isoSavedAttr(saved)}></label>`;
const axialChoices=['MEMBRANE_ONLY','OPEN_END','CLOSED_END_EXTENSION','AXIAL_INCLUDED_IN_FRAME','UNSPECIFIED'];
export const isoUsesCaseInputs = mode => mode === ISO_CASE_MODE || mode === 'AUTO';

export function renderIsoCaseInputViews(iso) {
  if (!isoUsesCaseInputs(iso.solverMode)) return '';
  const inputs=iso.doc.caseInputs??{}, dis=iso.editMode?'':'disabled';
  const form=(id,fields,description)=>{
    const profile=inputs[id]??{},draft=iso.caseProfileDraft?.values??{};
    return `<details data-iso-case-detail="${id}"><summary>${id} · ${profile.enabled?'Enabled':'Off'}</summary>
      <form data-iso-case-profile="${id}"><fieldset ${dis}>
        <label class="iso-case-check"><input name="enabled" type="checkbox" ${(draft.enabled??profile.enabled)?'checked':''}${isoSavedAttr(profile.enabled)}> Enable ${id}</label>
        <p>${description}</p>
        <div class="iso-form-grid">${fields.map(([key,label,min])=>numberField(key,label,draft[key]??profile[key],min??'',profile[key]??null)).join('')}
          <label>Pressure axial basis<select name="axialBasis"${isoSavedAttr(profile.axialBasis)}><option value="">Inherit piece basis</option>
          ${axialChoices.map(key=>`<option ${(draft.axialBasis??profile.axialBasis)===key?'selected':''}>${key}</option>`).join('')}</select></label></div>
        <details><summary>Piece overrides</summary>
          <label>Piece process overrides (JSON)<textarea name="memberOverrides" rows="3" placeholder='{"S1":{"tOperate":150,"internalMPa":0}}'>${esc(draft.memberOverrides??(Object.keys(profile.memberOverrides??{}).length?JSON.stringify(profile.memberOverrides,null,2):''))}</textarea></label>
          <small>Piece values take precedence over the route. Use °F, MPa, mm and kg/m³.</small></details>
        <details><summary>Node overrides</summary>
          <label>Global DOFs and loads (JSON)
            <textarea name="nodeOverrides" rows="3" placeholder='{"N1":{"restraint":{"z":true},"loads":{"z":-500}}}'>${esc(draft.nodeOverrides??(Object.keys(profile.nodeOverrides??{}).length?JSON.stringify(profile.nodeOverrides,null,2):''))}</textarea>
          </label>
          <small>Use restraint, springs, loads or movement. Axes x/y/z and rx/ry/rz are global. Loads use N and N·mm.</small>
        </details>
        <button type="submit" class="iso-mini-btn">Apply ${id}</button>
      </fieldset><output data-iso-case-feedback role="alert"></output></form>
    </details>`;
  };
  const registry=inputs.registry;
  return `<details class="iso-case-inputs" data-iso-case-detail="case-inputs">
    <summary>Case inputs</summary><p>OPE1 uses Process inputs on each piece. SUS uses the matching mechanical loads.</p>
    ${form('OPE2',ISO_OPERATING_INPUTS,'Blank fields inherit OPE1. Enter a value, including zero, to override the route.')}
    <p><strong>HYD</strong> · SUS with a fixed fluid density of 1,000 kg/m³.</p>
    ${inputs.HYD?'<small>Earlier HYD profile values are retained in this project for reference.</small>':''}
    <label class="iso-case-check"><input type="checkbox" data-iso-operating-range ${inputs.operatingRange?'checked':''} ${dis}> Compare OPE2 − OPE1 (EXP12)</label>
    <details data-iso-case-detail="registry"><summary>Sc material registry · ${registry?.materials?.length??0} records</summary>
      <p>Import sourced basic allowable curves. Assign the exact material in Process on each piece.</p>
      <label>Material registry JSON <input type="file" accept=".json,application/json" data-iso-case-registry ${dis}></label>
      ${registry?`<button type="button" class="iso-mini-btn" data-iso-clear-registry ${dis}>Clear registry</button>`:''}
      <output data-iso-registry-feedback role="alert"></output>
    </details>
  </details>`;
}

export function renderIsoMemberAllowables(iso,seg,sec,display) {
  if (!isoUsesCaseInputs(iso.solverMode)) return '';
  const registry=iso.doc.caseInputs?.registry, sc=resolveIsoScreeningSc(seg,registry,seg.meta?.tInstall ?? iso.solverConfig?.tInstall);
  const mapped=sc.basis==='MAPPED'? `Mapped ${fmt(sc.value)} MPa · ${sc.grade} · ${sc.source.title} · ${sc.source.locator}` : sc.warning;
  const fields=[['coldAllowableMPa','Sc override (MPa)'],['hotAllowableMPa','Sh · OPE1 (MPa)'],['hot2AllowableMPa','Sh · OPE2 (MPa)']];
  const rows=(registry?.materials??[]).filter(m=>m.properties?.basicAllowable);
  const selected=display('scMaterialId');
  const visible=` data-sec="pt" ${sec!=='pt'?'hidden':''}`;
  return fields.map(([key,label])=>`<label${visible}>${label}<input type="number" step="any" data-proc="${key}" value="${esc(display(key))}"
    ${key==='coldAllowableMPa'?`placeholder="${ISO_PROCESS_DEFAULTS.coldAllowableMPa}"`:''}>
    <small>${esc(key==='coldAllowableMPa'?mapped:!display(key) && sc.value!=null?'Blank Sh assumes Sc.':'')}</small></label>`).join('')+
    `<label${visible}>Sc material source<select data-proc="scMaterialId"><option value="">Match exact material ID</option>
    ${rows.map(r=>`<option value="${esc(r.id)}" ${r.id===selected?'selected':''}>${esc([r.specification,r.grade,r.productForm,r.condition].join(' · '))}</option>`).join('')}</select></label>
    <label${visible}>Sc / Sh reference<input value="${esc(display('caseAllowableSource'))}" placeholder="${ISO_PROCESS_DEFAULTS.caseAllowableSource}" data-proc="caseAllowableSource" type="text">${!display('caseAllowableSource')||display('caseAllowableSource')===ISO_PROCESS_DEFAULTS.caseAllowableSource?'<small>Project default</small>':''}</label>`;
}

export function bindIsoCaseControls(host,state,onMutate,rerender) {
  const control=host.querySelector('[data-iso-result-case]');
  if (control) control.onchange = () => {
    const iso=state.iso3d, result=iso.job?.cases?.[control.value];
    if (!result) return;
    state.iso3d={...clearIsoCanvasAction(iso),job:{...iso.job,result}};
    rerender();
    host.querySelector('[data-iso-result-case]')?.focus({preventScroll:true});
  };
  const apply=(id,raw,feedback)=>{
    const iso=state.iso3d, edit=assertIsoEditMode(iso,'change case inputs');
    const result=edit.ok?editIsoCaseInputs(iso.doc,id,raw):edit;
    if (!result.ok) { if(feedback) feedback.textContent=result.error; return; }
    if (id==='OPE2') state.iso3d={...iso,caseProfileDraft:null};
    if (result.doc!==iso.doc) onMutate(result.doc,`Updated ${id==='registry'?'Sc material registry':id} inputs`);
    else if (id==='OPE2') rerender();
  };
  for (const form of host.querySelectorAll('[data-iso-case-profile]')) {
    const remember=()=>{
      const values=Object.fromEntries(new FormData(form));
      values.enabled=values.enabled==='on';
      const iso=state.iso3d;
      state.iso3d={...iso,caseProfileDraft:{values,nodes:iso.doc.nodes,segments:iso.doc.segments}};
    };
    form.oninput=form.onchange=remember;
    form.onsubmit = event => {
      event.preventDefault();
      const data=Object.fromEntries(new FormData(form)), feedback=form.querySelector('output');
      try {
        data.nodeOverrides=data.nodeOverrides.trim()?JSON.parse(data.nodeOverrides):{};
        if (data.memberOverrides!=null) data.memberOverrides=data.memberOverrides.trim()?JSON.parse(data.memberOverrides):{};
        data.enabled=data.enabled==='on';
        apply(form.dataset.isoCaseProfile,data,feedback);
      } catch(error) { feedback.textContent=error.message; }
    };
  }
  const operatingRange=host.querySelector('[data-iso-operating-range]');
  if (operatingRange) operatingRange.onchange=()=>apply('operatingRange',operatingRange.checked);
  const report=host.querySelector('[data-iso-registry-feedback]');
  const file=host.querySelector('[data-iso-case-registry]');
  if (file) file.onchange=async () => {
    const doc=state.iso3d.doc, selected=file.files?.[0];
    if (!selected) return;
    try {
      const registry=JSON.parse(await selected.text());
      if (state.iso3d.doc===doc && file.isConnected) apply('registry',registry,report);
    } catch(error) { if(report?.isConnected) report.textContent=error.message; }
  };
  const clear=host.querySelector('[data-iso-clear-registry]');
  if (clear) clear.onclick=()=>apply('registry',null,report);
}
