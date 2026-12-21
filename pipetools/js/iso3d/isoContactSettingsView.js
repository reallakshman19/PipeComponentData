import { ISO_CONTACT_BASES, ISO_CONTACT_NUMBERS, isoContactBasis, validateIsoContactControls } from '../../../src/iso3d/isoContactControls.js';
import { ISO_BEND_PRESSURE_CHOICES, validateIsoFrameSettings } from '../../../src/iso3d/isoFrameSettings.js';
import { PRESSURE_AXIAL_BASIS_OPTIONS } from '../../../src/iso3d/isoProcessAndSupportModel.js';
import { invalidateIsoResults } from './isoSolveJob.js';
import { isoSupportLinkEsc as esc, renderIsoSupportIssueList } from './isoSupportFocus.js';

const CASE_MODES = ['AUTO','ISO_CASES'];
const basisLabel = value => ISO_CONTACT_BASES.find(([key])=>key===value)?.[1] ?? 'Static frame';
const PRESSURE_BASIS_LABELS = {
  MEMBRANE_ONLY: 'Membrane stress only',
  CLOSED_END_EXTENSION: 'Closed-end pressure extension',
  AXIAL_INCLUDED_IN_FRAME: 'Axial force supplied by frame loads',
  OPEN_END: 'Open-end pressure strain',
  UNSPECIFIED: 'Unspecified',
};
const FRAME_CHOICES = [
  { key: 'pressureAxialBasis', label: 'Default pressure axial basis', choices: PRESSURE_AXIAL_BASIS_OPTIONS, labels: PRESSURE_BASIS_LABELS },
  { key: 'bendPressureCorrection', label: 'Default elbow pressure correction', choices: ISO_BEND_PRESSURE_CHOICES, labels: { YES:'Yes', NO:'No' } },
  { key: 'structuralWallBasis', label: 'Structural wall basis', choices: ['NOMINAL'], labels: { NOMINAL:'Nominal wall' }, defaultLabel:'Effective wall with allowances' },
];

function frameChoice({key,label,choices,labels,defaultLabel='Use model basis'}, config) {
  const options = choices.map(value=>`<option value="${value}" ${config[key]===value?'selected':''}>${labels[value]}</option>`);
  return `<label>${label}<select name="${key}"><option value="">${defaultLabel}</option>${options.join('')}</select></label>`;
}

function numericField({key,label,min,max,placeholder,integer}, config, disabled) {
  return `<label>${esc(label)}<input type="number" name="${key}" value="${esc(config[key])}"
    placeholder="${esc(placeholder)}" ${integer?`min="${min}" max="${max}" step="1"`:'step="any"'} ${disabled?'disabled':''}></label>`;
}

export function renderIsoContactSettings(iso) {
  if (iso.solverMode === 'gc3d-cantilever') return '';
  const config = iso.solverConfig ?? {};
  const caseMode = CASE_MODES.includes(iso.solverMode);
  const independent = !caseMode || isoContactBasis(iso.solverMode,config)==='INDEPENDENT';
  return `<details class="iso-case-inputs" data-iso-contact-settings ${iso.contactSettingsOpen?'open':''}>
    <summary>Contact settings · ${config.contactFriction===false?'Without friction':'With friction'}</summary>
    <form data-iso-contact-config>
      <label class="iso-case-check"><input type="checkbox" name="contactFriction" ${config.contactFriction!==false?'checked':''}> Include support friction</label>
      <div class="iso-form-grid">
        ${caseMode?`<label>Load-case basis<select name="contactBasis">${ISO_CONTACT_BASES.map(([value,label])=>
          `<option value="${value}" ${(config.contactBasis??'DEFAULT')===value?'selected':''}>${label}</option>`).join('')}</select></label>`:''}
        ${ISO_CONTACT_NUMBERS.filter(row=>caseMode||row.key!=='contactThermalSteps').map(row=>numericField(row,config,independent&&row.key==='contactThermalSteps')).join('')}
        ${FRAME_CHOICES.map(row=>frameChoice(row,config)).join('')}
      </div>
      ${caseMode?`<small data-iso-contact-increments-note ${independent?'hidden':''}>Automatic increments retry a failed hot step in four smaller steps.</small>`:''}
      <small>Defaults apply where the piece or case leaves the basis unset. Elbow pressure correction applies to supported B31J elbows.</small>
      <small>The structural wall is used for frame stress and pressure strain. The code wall check still uses the entered allowances.</small>
      <button type="submit" class="iso-mini-btn">Apply solver settings</button>
      <output role="alert"></output>
    </form>
  </details>`;
}

export function bindIsoContactSettings(host,state,rerender) {
  const details = host.querySelector('[data-iso-contact-settings]');
  if (!details) return;
  details.ontoggle = () => {
    if (details.isConnected) state.iso3d = {...state.iso3d,contactSettingsOpen:details.open};
  };
  const form = details.querySelector('form');
  const basis = form.elements.namedItem('contactBasis');
  if (basis) basis.onchange = () => {
    const independent = isoContactBasis(state.iso3d.solverMode,{contactBasis:basis.value})==='INDEPENDENT';
    form.elements.namedItem('contactThermalSteps').disabled = independent;
    form.querySelector('[data-iso-contact-increments-note]').hidden = independent;
  };
  form.onsubmit = event => {
    event.preventDefault();
    const iso = state.iso3d, before = iso.solverConfig ?? {}, data = new FormData(form);
    const config = {...before};
    if (data.has('contactFriction')) delete config.contactFriction;
    else config.contactFriction = false;
    if (basis?.value === 'DEFAULT') delete config.contactBasis;
    else if (basis) config.contactBasis = basis.value;
    for (const {key} of ISO_CONTACT_NUMBERS) {
      const value = data.get(key);
      if (value !== null) {
        if (value === '') delete config[key];
        else config[key] = Number(value);
      }
    }
    for (const {key} of FRAME_CHOICES) {
      const value = data.get(key);
      if (value === '') delete config[key];
      else if (value !== null) config[key] = value;
    }
    const message = form.querySelector('output');
    const issues = [...validateIsoContactControls(config), ...validateIsoFrameSettings(config)];
    if (issues.length) { message.textContent = issues.join(' '); return; }
    if (JSON.stringify(config) === JSON.stringify(before)) { message.textContent = 'Settings applied.'; return; }
    invalidateIsoResults(state);
    state.iso3d = {...state.iso3d, solverConfig:config, contactSettingsOpen:true};
    rerender();
    const applied = host.querySelector('[data-iso-contact-config] output');
    if (applied) applied.textContent = 'Settings applied. Run Check.';
  };
}

export function renderIsoContactBasis(job) {
  const solve = job?.raw?.contactSolve;
  return solve ? [basisLabel(solve.basis), solve.friction?'Friction as modelled':'Without friction'].join(' · ') : '';
}

export function renderIsoContactFailure(job,fresh) {
  const result = job?.result?.contactFailure ? job.result
    : ['OPE1','OPE','SUS','OPE2','HYD'].map(id=>job?.cases?.[id]).find(c=>c?.contactFailure);
  if (!result) return '';
  const failure = result.contactFailure;
  const history = job.raw?.raw?.contactHistories?.find(run=>run.to===result.caseId);
  const attempts = history?.attempts ?? [];
  const title = [result.caseId,'Contact convergence failed'].filter(Boolean).join(' · ');
  const progress = [
    failure.iterations==null?'':`${failure.iterations} of ${failure.iterationLimit} iterations`,
    failure.thermalFactor==null?'':`${Number((failure.thermalFactor*100).toFixed(1))}% operating temperature change`,
    failure.lastConvergedStep?`Last converged step ${failure.lastConvergedStep}`:'',
  ].filter(Boolean).join(' · ');
  const items = failure.nodes.map(issue=>{
    const side = /:([XYZ]):(-?1)$/.exec(issue.contactId??'');
    const axis = side ? (side[2]==='-1'?'−':'+')+side[1] : '';
    const value = issue.value==null?'':`${Number(issue.value.toPrecision(4))} ${issue.unit}`;
    return {nodeId:issue.nodeId,text:[issue.nodeId,axis,issue.message,value].filter(Boolean).join(' · ')};
  });
  const links = fresh ? Object.fromEntries(items.map(item=>[item.text,{nodeId:item.nodeId}])) : {};
  return `<div class="iso-warn-box" role="status"><strong>${esc(title)}</strong>
    ${progress?`<p>${esc(progress)}</p>`:''}<p>${esc(failure.reason)}</p>
    ${attempts.length>1?`<p>Tried ${esc(attempts.map(a=>a.increments).join(' and '))} operating increments.</p>`:''}
    ${items.length?`<details open><summary>Unresolved contact nodes</summary><ul>${renderIsoSupportIssueList(items.map(item=>item.text),links)}</ul></details>`:''}
  </div>`;
}
