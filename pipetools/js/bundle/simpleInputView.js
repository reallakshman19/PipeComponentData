import { sortedNpsList } from './bundleMath.js';
import { esc, fieldset, metrics, num as formatNumber, opts } from './bundleForm.js';
import { solverLink } from '../common/solverNavigation.js';
import { SUPPORT_PRESETS } from '../../../src/engine/frame/supportPresets.js';
import { bundleScheduleChoices, fieldIssue } from './bundlePropertyOptions.js';

const headerControlled = ' disabled title="Controlled by the route header"';
const axes = ['X', '-X', 'Y', '-Y', 'Z', '-Z'];
const loads = [['forceXN', 'Force X (N)'], ['forceYN', 'Force Y (N)'], ['forceZN', 'Force Z (N)'], ['pointMassKg', 'Added point mass (kg)']];
const movements = [['moveXMm', 'Movement X (mm)'], ['moveYMm', 'Movement Y (mm)'], ['moveZMm', 'Movement Z (mm)']];
const componentFields = [
  ['outletOdMm', 'Outlet OD (mm)'], ['outletWallMm', 'Outlet wall (mm)'], ['componentMassKg', 'Component dry mass (kg)'],
  ['containedMassKg', 'Rigid contained mass (kg)'], ['bodyCogFraction', 'Rigid center of gravity (0–1)'],
];
const prefixed = (prefix, key) => prefix + key[0].toUpperCase() + key.slice(1);
const number = (attr, key, title, value, { placeholder = '', disabled = false, attrs = '' } = {}) =>
  `<label>${esc(title)}<input type="number" step="any" ${attr}="${key}" value="${esc(value)}" placeholder="${esc(placeholder)}"${disabled ? headerControlled : ''} ${attrs}></label>`;
const select = (attr, key, title, options, disabled = false) => `<label>${esc(title)}<select ${attr}="${key}"${disabled ? headerControlled : ''}>${options}</select></label>`;

export function renderSimpleLegEditor(s, h, rows, length, result, units, index, count) {
  const last = index === count - 1;
  const a = 'data-simp-seg-field';
  const type = s.componentType ?? 'PIPE';
  const catalog = (key, label, values) => select(a, key, label, opts(['', ...values], s[key] ?? '', value => value || 'Inherit route default'));
  const direction = value => String(value ?? '').startsWith('-') ? value : value ? `+${value}` : '—';
  const shape = select(a, 'axis', 'Direction', opts(axes, s.axis, direction)) + number(a, 'len', `Length (${length})`, s.len);
  const component = select(a, 'componentType', 'Component', opts(['PIPE', 'REDUCER', 'RIGID'], type, value => ({ PIPE: 'Pipe', REDUCER: 'Reducer', RIGID: 'Rigid element' }[value] ?? value)));
  const schedule=bundleScheduleChoices({...s,nps:s.nps||h.nps,sectionRef:s.sectionRef??(!s.nps&&!s.sch?h.sectionRef:null)},rows,{inheritSchedule:h.sch??''});
  const fit = catalog('nps', 'Nominal pipe size', sortedNpsList(rows)) + `<label>Schedule<select data-simp-seg-field="sch" ${schedule.issue?`aria-invalid="true" aria-describedby="simple-leg-schedule-${s.id}"`:''}>${schedule.html}</select>${fieldIssue(`simple-leg-schedule-${s.id}`,schedule.issue)}</label>` +
    number(a, 'bendRadiusMm', 'Elbow radius (mm)', s.bendRadiusMm, { placeholder: 'Square corner if blank' }) +
    select(a, 'bendFactorMethod', 'Elbow factors', opts(['NOMINAL', 'B31J2017_UNFLANGED_90'], s.bendFactorMethod ?? 'NOMINAL', value => value === 'NOMINAL' ? 'Nominal section' : 'B31J-2017 unflanged 90°'));
  const restraint = last ? h.endRestraint ?? 'ANCHOR' : s.endSupport ?? 'FREE';
  const support = select(a, 'endSupport', 'Leg-end restraint', opts(SUPPORT_PRESETS, restraint), last);
  const loadsAndMovements = loads.map(([key, label]) => number(a, key, label, s[key])).join('') + movements.map(([key, label]) =>
    number(a, key, label, last ? h[prefixed('end', key)] : s[key], { disabled: last, placeholder: last ? 'Route defaults' : '' })).join('');
  return `<details class="solver-editor" data-simp-seg-id="${s.id}" data-n3-section="simple-leg-${s.id}" ${index === 0 ? 'open' : ''}>
    <summary><strong>Leg ${index + 1}</strong><span>${esc(direction(s.axis))} · ${esc(s.len ?? '—')} ${esc(length)}${last ? ' · Route end' : ''}</span></summary>
    <div class="bundle-form-grid">${shape}${component}</div>
    ${type !== 'PIPE' ? fieldset('Component dimensions and mass', componentFields.filter(([key]) => key === 'componentMassKg' || (type === 'REDUCER') === key.startsWith('outlet')).map(([key, label]) => number(a, key, label, s[key])).join('')) : ''}
    <details class="solver-disclosure" data-n3-section="simple-leg-fit-${s.id}"><summary>Pipe and elbow overrides</summary><div class="bundle-form-grid">${fit}</div></details>
    <details class="solver-disclosure" data-n3-section="simple-leg-load-${s.id}"><summary>${last ? 'Terminal loads and restraint' : 'Leg-end loads and restraint'}</summary>
      ${last ? `<p>${solverLink('simple-end-conditions', 'Edit terminal restraint')} or ${solverLink('simple-terminal-loads', 'edit prescribed movement')} in route settings. Forces and point mass on this leg are additional.</p>` : '<p>If an elbow follows this leg, these inputs apply at its incoming tangent.</p>'}
      <div class="bundle-form-grid">${support}${loadsAndMovements}</div>
    </details>
    ${result?.status ? metrics([['Thermal growth', `${formatNumber(result.expDisplay)} ${units.lenSm}`], ['Moment', `${formatNumber(result.momentDisplay, 0)} ${units.moment}`], ['Stress', `${formatNumber(result.stressDisplay, 1)} ${units.stress}`]]) : ''}
    <div class="solver-actions"><button class="detail-icon-btn" type="button" data-simp-del="${s.id}">Remove leg ${index + 1}</button></div>
  </details>`;
}

export function simpleHeaderFields(h) {
  const a = 'data-simp-field';
  const loading = select(a, 'thermalMode', 'Thermal loading', opts(['INCLUDE', 'MECHANICAL_ONLY'], h.thermalMode ?? 'INCLUDE', value => value === 'INCLUDE' ? 'Include thermal strain' : 'Mechanical only')) +
    select(a, 'gravityMode', 'Gravity', opts(['OFF', 'ON'], h.gravityMode ?? 'OFF', value => value === 'ON' ? 'On (global −Z)' : 'Off'));
  const properties = [['densityKgM3', 'Metal density (kg/m³)'], ['fluidDensityKgM3', 'Fluid density (kg/m³)'], ['insulationMm', 'Insulation (mm)'], ['insulationDensityKgM3', 'Insulation density (kg/m³)'], ['pressureMPa', 'Internal pressure (MPa)']];
  const pressure = select(a, 'pressureAxialBasis', 'Pressure axial basis', opts(['UNSPECIFIED', 'MEMBRANE_ONLY', 'CLOSED_END_EXTENSION', 'OPEN_END', 'AXIAL_INCLUDED_IN_FRAME'], h.pressureAxialBasis ?? 'MEMBRANE_ONLY', value => value.toLowerCase().replaceAll('_', ' ')));
  return fieldset('Loading and mass', loading + properties.map(([key, label]) => number(a, key, label, h[key])).join('') + pressure);
}

export function simpleNodeFields(h, prefix) {
  const values = [...movements, ...loads].map(([key, label]) => {
    const field = prefixed(prefix, key);
    return number('data-simp-field', field, label, h[field]);
  });
  return fieldset(prefix === 'start' ? 'Start node' : 'Terminal node', values.join(''));
}
