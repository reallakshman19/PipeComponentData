import { RACK_CANTILEVER_RESTRAINTS } from '../../../src/engine/rack/rackCantilevers.js';
import { cantileverSide } from '../../../src/engine/rack/rackColumnWidth.js';
import { tierElevationMm } from '../../../src/engine/rack/tierElevation.js';
import { esc } from './units.js';

const sides = { 'Y-': '−Y cantilever', 'Y+': '+Y cantilever' };
const restraints = { VERTICAL: 'Vertical bearing', PIN: 'Pin', ANCHOR: 'Anchor', GUIDE_X: 'Guide along X', GUIDE_Y: 'Guide along Y', STOP_Z: 'Vertical stop' };
const option = (value, text, selected) => `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(text)}</option>`;
const inputRows = state => Array.isArray(state.structuralSettings.cantilevers) ? state.structuralSettings.cantilevers : [];
const mm = value => Number(value.toFixed(2)).toLocaleString('en-US');

export function renderCantileverControls(state, supports, layout, numTiers) {
  const struct = state.structuralSettings;
  const rows = inputRows(state);
  const rowHtml = rows.map((row, index) => {
    const id = row?.id || `Row ${index + 1}`;
    const resolved = supports?.brackets.find(b => b.id === id);
    const diagnostics = supports?.diagnostics.filter(d => d.supportId === id && !d.lineId) ?? [];
    const attrs = key => `data-sd-cantilever-row="${index}" data-sd-cantilever-field="${key}"`;
    const field = (label, key, min, placeholder = '') => `<label>${label}<input type="number" step="any" min="${min}" ${attrs(key)} value="${esc(row?.[key])}" placeholder="${esc(placeholder)}"></label>`;
    return `<fieldset class="sd-cantilever-row"><legend>${esc(id)}</legend><div class="sd-cantilever-fields">
      ${field('Station X (mm)', 'stationMm', 0)}
      <label>Tier<select ${attrs('tier')}>${option('', 'Select', row?.tier ?? '')}${Array.from({ length: numTiers }, (_, i) => option(i + 1, `Tier ${i + 1}`, row?.tier)).join('')}</select></label>
      <label>Side<select ${attrs('side')}>${option('', 'Select', row?.side ?? '')}${Object.entries(sides).map(([key, label]) => option(key, label, row?.side)).join('')}</select></label>
      ${field('Reach from column C/L (mm)', 'reachMm', 0)}
      ${field('Top of steel Z (mm)', 'beamTopMm', 0, `Tier · ${tierElevationMm(struct, Number(row?.tier) || 1)}`)}
      <label>Pipe restraint<select ${attrs('restraint')}>${option('', 'Select', row?.restraint ?? '')}${RACK_CANTILEVER_RESTRAINTS.map(value => option(value, restraints[value] ?? value, row?.restraint)).join('')}</select></label>
      </div>${resolved ? `<div class="sd-cantilever-note">Y ${mm(resolved.rootYmm)} to ${mm(resolved.tipYmm)} mm · ${esc(resolved.lineIds.join(', ') || 'No resolved pipe bearing')}</div>` : ''}
      ${diagnostics.map(d => `<p class="solver-field-issue" role="status">${esc(d.message)}</p>`).join('')}
      <div class="sd-cantilever-actions">${resolved ? `<button type="button" class="sd-mini-btn" data-sd-cantilever-section="${resolved.stationMm}">Show section</button>` : ''}
      <button type="button" class="sd-mini-btn sd-btn-danger" data-sd-cantilever-remove="${index}" aria-label="Remove cantilever ${esc(id)}">Remove</button></div></fieldset>`;
  }).join('');
  return `<div class="sd-cantilever-settings" id="sd-cantilever-config">
    <label>Column C/C width (mm)<input type="number" step="any" min="0" data-sd-struct="columnWidthMm" value="${esc(struct.columnWidthMm)}" placeholder="${Number.isFinite(layout?.requiredColumnWidthMm) ? `Auto · ${mm(layout.requiredColumnWidthMm)}` : 'Auto'}"></label>
    ${supports?.brackets.length ? `<p class="sd-cantilever-note">Maximum steel span ${mm(supports.overallSteelWidthMm)} mm · Steel capacity unassessed</p>` : ''}
    <button type="button" class="detail-icon-btn" data-sd-cantilever-add>Add cantilever support</button>${rowHtml}
  </div>`;
}

export function renderLineCantilever(line, supports) {
  const id = esc(line.id), selected = line.rackSupportZone ?? 'main';
  const outboard = cantileverSide(selected);
  const choices = supports?.brackets.filter(row => row.side === selected && row.tier === Number(line.tier)) ?? [];
  const diagnostics = supports?.diagnostics.filter(row => row.lineId === line.id) ?? [];
  return `<label>Support location<select data-sd-line-field="${id}" data-field="rackSupportZone" ${outboard ? `aria-describedby="sd-bearing-help-${id}"` : ''}>${option('main', 'Main rack', selected)}${Object.entries(sides).map(([value, label]) => option(value, label, selected)).join('')}</select></label>
    ${outboard ? `<div class="sd-line-editor-actions sd-cantilever-note" id="sd-bearing-help-${id}">
      <span>${line.physicalRoute ? 'The imported route owns the bearing coordinates.' : 'Enter transverse Y. Restraints come from the cantilever stations.'}</span>
      <button type="button" class="sd-mini-btn" data-sd-cantilever-open>Edit cantilever supports</button>
      ${diagnostics.map(d => `<span class="solver-field-issue">${esc(d.message)}</span>`).join('')}</div>
      <label>Cantilever IDs <input data-sd-cantilever-line="${id}" value="${esc(line.cantileverIds?.join?.(', ') ?? '')}" placeholder="All on tier and side" title="${esc(choices.map(row => row.id).join(', ') || 'No applicable cantilevers')}" /></label>` : ''}`;
}

export function bindCantileverControls(root, state, dispatch) {
  const rows = inputRows(state);
  const update = value => dispatch({ type: 'UPDATE_STRUCTURAL', key: 'cantilevers', value });
  root.querySelector('[data-sd-cantilever-add]')?.addEventListener('click', () => {
    const line = state.lines.find(row => row.id === state.selectedLineId);
    const next = 1 + rows.reduce((value, row) => Math.max(value, Number(/^C(\d+)$/.exec(row?.id)?.[1] ?? 0)), 0);
    update([...rows, { id: `C${next}`, stationMm: null, tier: Number(line?.tier ?? 1),
      side: cantileverSide(line?.rackSupportZone) ? line.rackSupportZone : 'Y+', reachMm: null, beamTopMm: null, restraint: 'VERTICAL' }]);
  });
  root.querySelectorAll('[data-sd-cantilever-remove]').forEach(button => button.addEventListener('click', () => {
    update(rows.filter((_, index) => index !== Number(button.dataset.sdCantileverRemove)));
  }));
  root.querySelectorAll('[data-sd-cantilever-field]').forEach(control => control.addEventListener('change', () => {
    const key = control.dataset.sdCantileverField;
    const value = control.value === '' ? null : ['side', 'restraint'].includes(key) ? control.value : Number(control.value);
    update(rows.map((row, index) => index === Number(control.dataset.sdCantileverRow) ? { ...row, [key]: value } : row));
  }));
  root.querySelectorAll('[data-sd-cantilever-line]').forEach(control => control.addEventListener('change', () => {
    const value = [...new Set(control.value.split(',').map(id => id.trim()).filter(Boolean))];
    dispatch({ type: 'UPDATE_LINE', id: control.dataset.sdCantileverLine, key: 'cantileverIds', value: value.length ? value : null });
  }));
  root.querySelector('[data-sd-cantilever-open]')?.addEventListener('click', () => {
    dispatch({ type: 'UPDATE_UI', patch: { openSections: { ...state.ui.openSections, cantilevers: true } } });
    requestAnimationFrame(() => document.getElementById('sd-cantilever-config')?.scrollIntoView({ block: 'nearest' }));
  });
  const showSection = stationMm => dispatch({ type: 'UPDATE_UI', patch: { centerTab: 'section', sectionDisplay: 'route', sectionStationMm: stationMm } });
  root.querySelectorAll('[data-sd-cantilever-section], [data-plan-cantilever-id]').forEach(control => {
    const open = () => showSection(Number(control.dataset.sdCantileverSection ?? control.dataset.stationXMm));
    control.addEventListener('click', open);
    if (control.hasAttribute('data-plan-cantilever-id')) control.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
    });
  });
}
