import { summarizeDbIndex } from '../db/dbCoverage.js';
import { PIPE_SPAN_CONSTANT_FIELDS } from '../pipeSpan/catalog.js';
import { dimensionCalloutModeLabel, getDimensionCalloutMode, setDimensionCalloutMode } from '../svg/dimensionCalloutModeStore.js';
import { exportSourceSvgOffsetsPayload } from '../svg/sourceSvgOffsetStore.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function renderSettingsMain(state, actions = {}, host = document.getElementById('module-stage')) {
  if (!host) return;
  const settings = state.settings ?? {};
  const calloutMode = getDimensionCalloutMode();
  const offsetsPayload = exportSourceSvgOffsetsPayload();
  const offsetEntries = Object.entries(offsetsPayload.offsets || {});
  const dbSummary = summarizeDbIndex(state.dbIndex);

  host.innerHTML = `<div class="settings-shell" data-settings-view="true">
    <header class="pipe-span-header">
      <div><h3>Suite Settings & Calibration</h3><p>Manage theme, table density, calculator defaults, and SVG calibration overrides.</p></div>
      <div class="pipe-span-header-actions">
        <button class="detail-icon-btn" type="button" id="settings-reset-btn">Reset to Defaults</button>
        <button class="primary" type="button" id="settings-save-btn">Save Defaults</button>
      </div>
    </header>
    <div class="settings-grid">
      ${appearanceCard(settings)}
      ${bundleDefaultsCard(settings)}
      ${pipeSpanDefaultsCard(settings)}
      ${svgAndDbCard(calloutMode, offsetEntries, dbSummary)}
    </div>
  </div>`;

  bindSettingsEvents(host, actions, offsetsPayload);
}

function appearanceCard(settings) {
  const layout = settings.pipeSpecLayout || 'split';
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>Appearance & Pipe and Fitting data</h4></div>
    <div class="bundle-form-grid">
      <label>Color Theme<select data-setting-field="theme">
        <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Dark Engineering</option>
        <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Light Daylight</option>
      </select></label>
      <label>Pipe and Fitting data Pane Preset<select data-setting-field="pipeSpecLayout">
        <option value="split" ${layout === 'split' ? 'selected' : ''}>Balanced 3-Pane Split</option>
        <option value="focus-table" ${layout === 'focus-table' ? 'selected' : ''}>Wide Table Focus</option>
        <option value="focus-svg" ${layout === 'focus-svg' ? 'selected' : ''}>Wide SVG Focus</option>
      </select></label>
      <label>Default Table Density<select data-setting-field="tableCompact">
        <option value="true" ${settings.tableCompact ? 'selected' : ''}>Compact Rows</option>
        <option value="false" ${!settings.tableCompact ? 'selected' : ''}>Cozy Rows</option>
      </select></label>
      <label>Show advanced 3D calculations<select data-setting-field="showAdvanced3d"><option value="false" ${!settings.showAdvanced3d?'selected':''}>Hidden</option><option value="true" ${settings.showAdvanced3d?'selected':''}>Visible</option></select></label>
      <label>Default static method (new Bundle / Rack)<select data-setting-field="defaultStaticMethod"><option value="auto" ${settings.defaultStaticMethod==='auto'?'selected':''}>Auto — physical linear-static</option><option value="physical-flexibility-cases" ${settings.defaultStaticMethod==='physical-flexibility-cases'?'selected':''}>Physical force/flexibility</option><option value="piping-load-cases" ${settings.defaultStaticMethod==='piping-load-cases'?'selected':''}>Static FEA reference</option></select></label>
      <label>Default Table Columns<select data-setting-field="tableShowAllColumns">
        <option value="false" ${!settings.tableShowAllColumns ? 'selected' : ''}>Key Columns (6)</option>
        <option value="true" ${settings.tableShowAllColumns ? 'selected' : ''}>All Columns</option>
      </select></label>
    </div>
  </section>`;
}

function bundleDefaultsCard(settings) {
  const b = settings.bundleDefaults ?? {};
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>2D Bundle Calc Defaults</h4></div>
    <div class="bundle-form-grid">
      <label>Default Unit System<select data-setting-field="bundleUnits">
        <option value="SI" ${settings.bundleUnits === 'SI' ? 'selected' : ''}>SI Metric (mm / m / MPa / N)</option>
        <option value="Imperial" ${settings.bundleUnits === 'Imperial' ? 'selected' : ''}>Imperial (in / ft / psi / lbs)</option>
      </select></label>
      <label>Bundle clearance (mm)<input type="number" step="any" data-bundle-default="rackClearanceMm" value="${esc(b.rackClearanceMm)}"></label>
      <label>Bundle fallback metal density (kg/m³)<input type="number" step="any" data-bundle-default="rackPipeDensityKgM3" value="${esc(b.rackPipeDensityKgM3)}"></label>
      <label>Friction Factor (μ)<input type="number" step="0.05" data-bundle-default="frictionFactor" value="${esc(b.frictionFactor)}"></label>
      <label>Design Factor<input type="number" step="0.05" data-bundle-default="designFactor" value="${esc(b.designFactor)}"></label>
      <label>Natural Freq Factor C<input type="number" step="0.05" data-bundle-default="freqFactorC" value="${esc(b.freqFactorC)}"></label>
      <label>Insulation Density (kg/m³)<input type="number" step="any" data-bundle-default="insulationDensity" value="${esc(b.insulationDensity)}"></label>
      <label>Ambient Temp (°C)<input type="number" step="any" data-bundle-default="ambientTemp" value="${esc(b.ambientTemp)}"></label>
    </div>
  </section>`;
}

function pipeSpanDefaultsCard(settings) {
  const ps = settings.pipeSpanDefaults ?? {};
  const fields = PIPE_SPAN_CONSTANT_FIELDS.map((f) => `<label>${esc(f.label)} (${esc(f.unit)})
    <input type="number" step="${esc(f.step)}" data-span-default="${esc(f.key)}" value="${esc(ps[f.key])}"></label>`).join('');
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>Pipe Span Constant Defaults</h4></div>
    <div class="bundle-form-grid">${fields}</div>
  </section>`;
}

function svgAndDbCard(calloutMode, offsetEntries, dbSummary) {
  const offsetRows = offsetEntries.length
    ? offsetEntries.map(([code, off]) => `<div class="bundle-kv-row"><span>${esc(code)}</span><strong>zoom ${Math.round((off.scale || 1) * 100)}% · pan ${esc(off.panX)},${esc(off.panY)}</strong></div>`).join('')
    : '<p class="muted">No local Fix Offset overrides saved in browser storage.</p>';

  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>DXF SVG Calibration & DB Status</h4>
      <span class="chip">${esc(dbSummary.indexedRows)}/${esc(dbSummary.sourceRows)} DB rows · SVG ${esc(dbSummary.svgReady)}/${esc(dbSummary.families)}</span>
    </div>
    <div class="bundle-form-grid">
      <label>DXF Dimension Callouts<select id="settings-callout-mode">
        <option value="full" ${calloutMode === 'full' ? 'selected' : ''}>Callouts: Full</option>
        <option value="compact" ${calloutMode === 'compact' ? 'selected' : ''}>Callouts: Compact</option>
        <option value="off" ${calloutMode === 'off' ? 'selected' : ''}>Callouts: Off</option>
      </select></label>
      <div class="bundle-subbar-actions">
        <button class="detail-icon-btn" type="button" id="settings-copy-offsets">Copy Offsets JSON</button>
        <button class="detail-icon-btn" type="button" id="settings-clear-offsets" ${offsetEntries.length ? '' : 'disabled'}>Clear Local Offsets</button>
      </div>
    </div>
    <div>${offsetRows}</div>
    <p class="muted" id="settings-status-msg">${esc(dimensionCalloutModeLabel(calloutMode))} · stored locally in browser.</p>
  </section>`;
}

function bindSettingsEvents(host, actions, offsetsPayload) {
  const readPatch = () => {
    const patch = { pipeSpanDefaults: {}, bundleDefaults: {} };
    host.querySelectorAll('[data-setting-field]').forEach((el) => {
      const k = el.dataset.settingField;
      patch[k] = el.value === 'true' ? true : el.value === 'false' ? false : el.value;
    });
    host.querySelectorAll('[data-span-default]').forEach((el) => {
      if(el.value.trim()!=='')patch.pipeSpanDefaults[el.dataset.spanDefault] = Number(el.value);
    });
    host.querySelectorAll('[data-bundle-default]').forEach((el) => {
      patch.bundleDefaults[el.dataset.bundleDefault] = Number(el.value);
    });
    return patch;
  };

  host.querySelector('#settings-save-btn')?.addEventListener('click', () => {
    actions.updateSettings?.(readPatch());
    setMsg(host, 'Settings saved and applied.');
  });
  host.querySelector('#settings-reset-btn')?.addEventListener('click', () => {
    actions.resetSettings?.();
    setMsg(host, 'Factory defaults restored.');
  });
  host.querySelectorAll('[data-setting-field]').forEach((el) => el.addEventListener('change', () => {
    actions.updateSettings?.(readPatch());
  }));
  host.querySelector('#settings-callout-mode')?.addEventListener('change', (e) => {
    const next = setDimensionCalloutMode(e.target.value);
    setMsg(host, `${dimensionCalloutModeLabel(next)} applied.`);
  });
  host.querySelector('#settings-copy-offsets')?.addEventListener('click', async () => {
    const text = JSON.stringify(offsetsPayload, null, 2);
    if (globalThis.navigator?.clipboard?.writeText) await globalThis.navigator.clipboard.writeText(text);
    setMsg(host, 'Local SVG offset overrides JSON copied.');
  });
  host.querySelector('#settings-clear-offsets')?.addEventListener('click', () => {
    globalThis.localStorage?.removeItem?.('pipetools.dxf.sourceSvgOffsets.v1');
    actions.rerender?.();
  });
}

function setMsg(host, text) {
  const el = host.querySelector('#settings-status-msg');
  if (el) el.textContent = text;
}
