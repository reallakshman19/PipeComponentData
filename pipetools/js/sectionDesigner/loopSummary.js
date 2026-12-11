import { displayNumber, esc, formatUnit, getUnitLabel, readFiniteNumber, toEngineUnit } from './units.js';

const GEOMETRY_FIELDS = {
  W_ft: { label: 'Loop width (X)', invalid: value => value <= 0, hint: 'Enter a positive loop width, or clear the field for automatic width.' },
  H_ft: { label: 'Loop leg (Y)', invalid: value => value < 0, hint: 'Enter a non-negative loop leg, or clear the field for automatic sizing.' },
  loopRiseFt: { label: 'Rise (Z)', invalid: value => value < 0, hint: 'Enter a non-negative vertical rise. A spatial loop requires a positive rise.' },
};

export function renderLoopSummary(state) {
  const owners = state.lines ?? [];
  if (!owners.length) return '<p class="sd-log-line muted">Add a pipe line to edit loop geometry.</p>';
  const unit = state.globalSettings?.unitSystem;
  const length = getUnitLabel(unit, 'length');
  const calculated = state.loopResults?.lines ?? [];
  const byId = new Map(calculated.map(line => [line.id, line]));
  const rows = owners.map(line => renderRow(line, byId.get(line.id), unit, state.selectedLineId));
  return `<p class="sd-loop-summary-note" id="sd-loop-geometry-help">Edit line defaults here. Blank dimensions use automatic sizing. Set the loop leg to 0 for a straight run.</p>
    <table class="sd-table sd-loop-summary">
      <thead><tr><th scope="col">Line</th><th scope="col">Loop width (X), ${esc(length)}</th><th scope="col">Loop leg (Y), ${esc(length)}</th><th scope="col">Rise (Z), ${esc(length)}</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>${renderRequirements(calculated, unit, owners)}`;
}

function renderRow(line, result, unit, selectedId) {
  const id = esc(line.id);
  const selected = line.id === selectedId;
  const { dimensions = {} } = result ?? {};
  const warning = dimensions.isUnderRequired && !line.physicalRoute
    ? `<small class="sd-amber sd-loop-summary-warning">${result.physical ? 'Above screening allowable' : 'Below required length'}</small>` : '';
  const label = `<th scope="row"><button type="button" class="sd-mini-btn" aria-pressed="${selected}" data-sd-select="${id}">${id}</button> <span>Tier ${esc(line.tier ?? 1)}</span>${warning}</th>`;
  if (line.physicalRoute) {
    return `<tr>${label}<td colspan="3">Authored route <button type="button" class="sd-mini-btn" data-sd-summary-components="${id}">Open component table</button></td></tr>`;
  }
  const { W_ft, H_ft, bayDimensions } = line.loopOverrides ?? {};
  const rise = line.is3DLoop ? geometryInput(line, unit, 'loopRiseFt', line.loopRiseFt) : '—';
  const bays = Object.keys(bayDimensions ?? {});
  return `<tr>${label}
    <td>${geometryInput(line, unit, 'W_ft', W_ft, dimensions.W_ft)}</td>
    <td>${geometryInput(line, unit, 'H_ft', H_ft, dimensions.H_ft)}</td>
    <td>${rise}</td></tr>
    ${bays.length ? `<tr class="sd-loop-summary-bays"><td colspan="4">${id} uses bay overrides where specified in ${bays.map(esc).join(', ')}.</td></tr>` : ''}`;
}

function geometryInput(line, unit, key, stored, calculated) {
  const { label, invalid, hint } = GEOMETRY_FIELDS[key];
  const value = readFiniteNumber(stored);
  const invalidStored = value !== null && invalid(value);
  const explicitlySpatial = key === 'loopRiseFt';
  const auto = displayNumber(unit, 'length', calculated, 3);
  const placeholder = explicitlySpatial ? 'Enter rise' : auto === '' ? 'Unavailable' : auto;
  return `<input type="number" step="any" min="0" class="sd-in-sm" aria-label="${esc(`${line.id} ${label.toLowerCase()} (${getUnitLabel(unit, 'length')})`)}" aria-describedby="sd-loop-geometry-help" ${invalidStored ? 'aria-invalid="true"' : ''} title="${esc(hint)}" data-sd-summary-line="${esc(line.id)}" data-sd-summary-dim="${key}" value="${esc(displayNumber(unit, 'length', value, 3))}" placeholder="${esc(placeholder)}">`;
}

function renderRequirements(calculated, unit, owners) {
  const authored = new Set(owners.filter(line => line.physicalRoute).map(line => line.id));
  const rows = calculated.filter(result => !authored.has(result.id)).map(result => {
    const dims = result.dimensions ?? {};
    return `<tr><th scope="row">${esc(result.id)}</th><td>${esc(result.sizeNps)}&quot;</td><td>${formatUnit(unit, 'shortLength', result.deltaIn, 1)}</td>
      <td>${Number.isFinite(result.loopOrder) ? result.loopOrder.toFixed(1) : '—'}</td><td>${esc(result.nestingPosition ?? '—')}</td>
      ${['L_req_ft', 'G1_ft', 'G2_ft'].map(key => `<td>${formatUnit(unit, 'length', dims[key], 2)}</td>`).join('')}</tr>`;
  });
  if (!rows.length) return '';
  const len = esc(getUnitLabel(unit, 'length'));
  return `<details class="sd-loop-summary-details"><summary>Nesting calculation details</summary><table class="sd-table">
    <thead><tr><th>Line</th><th>Size</th><th>Growth (${esc(getUnitLabel(unit, 'shortLength'))})</th><th>Order</th><th>Position</th><th>Required length (${len})</th><th>G1 (${len})</th><th>G2 (${len})</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table></details>`;
}

export function bindLoopSummary(root, state, onDispatch, onOpenComponents) {
  const unit = state.globalSettings?.unitSystem;
  const owners = new Map((state.lines ?? []).map(line => [line.id, line]));
  for (const input of root.querySelectorAll('[data-sd-summary-dim]')) {
    const { sdSummaryLine: id, sdSummaryDim: dim } = input.dataset;
    const line = owners.get(id);
    const field = GEOMETRY_FIELDS[dim];
    if (!line || !Object.hasOwn(GEOMETRY_FIELDS, dim) || line.physicalRoute || (dim === 'loopRiseFt' && !line.is3DLoop)) continue;
    input.addEventListener('input', () => input.setCustomValidity(''));
    input.addEventListener('change', () => {
      const value = toEngineUnit(unit, 'length', input.value);
      if (input.validity.badInput || (input.value && (value === null || field.invalid(value)))) {
        input.setCustomValidity(field.hint);
        input.reportValidity();
        return;
      }
      input.setCustomValidity('');
      onDispatch(dim === 'loopRiseFt' ? { type: 'UPDATE_LINE', id, key: dim, value } : { type: 'UPDATE_LOOP_OVERRIDE', id, dim, value });
    });
  }
  for (const button of root.querySelectorAll('[data-sd-summary-components]')) {
    button.addEventListener('click', () => onOpenComponents(button.dataset.sdSummaryComponents));
  }
}
