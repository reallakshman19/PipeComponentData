import {renderLineSpanStudy} from './spanStudyView.js';
import { FLANGE_CLASS_OPTIONS, MATERIAL_OPTIONS, SERVICE_OPTIONS } from './defaults.js';
import { listAvailablePipeNps, listSchedulesForNps, parseNpsValue } from './dbAdapter.js';
import { displayNumber, esc, getUnitLabel } from './units.js';

export function renderLeftDock(state, pipeRows = []) {
  const open = state.ui?.openSections || {};
  const unit = state.globalSettings.unitSystem || 'metric';
  const struct = state.structuralSettings;
  const clearance = Number(struct.rackSpacingMargin ?? 75);
  const numTiers = Math.max(1, parseInt(struct.numTiers || 4, 10));

  return `<aside class="sd-left-dock" aria-label="Section configuration">
    ${accordion('pipeMetadata', `Pipe Metadata (${state.lines.length})`, open.pipeMetadata !== false, renderPipeCards(state, pipeRows, unit))}
    ${accordion('tierConfig', 'Tier Configuration', open.tierConfig !== false, renderTierConfig(struct, numTiers))}
    ${accordion('misc', 'Misc & Envelope', Boolean(open.misc), renderMiscConfig(state, struct, clearance))}
    ${accordion('smartWeights', 'Smart Tier Weights', open.smartWeights !== false, renderSmartWeights())}
    ${accordion('spacingRuleset', 'Spacing Ruleset', Boolean(open.spacingRuleset), renderSpacingRuleset(struct, clearance))}
  </aside>`;
}

function accordion(key, title, isOpen, bodyHtml) {
  return `<section class="sd-accordion">
    <button type="button" class="sd-acc-head" data-sd-toggle="${key}" aria-expanded="${isOpen}">
      <span>${esc(title)}</span><b>${isOpen ? '▾' : '▸'}</b>
    </button>
    ${isOpen ? `<div class="sd-acc-body">${bodyHtml}</div>` : ''}
  </section>`;
}

function renderPipeCards(state, pipeRows, unit) {
  const npsOptions = listAvailablePipeNps(pipeRows);
  const cards = state.lines.map((line) => {
    const isSel = state.selectedLineId === line.id;
    const isEdit = state.editingLineId === line.id;
    const tempDisplay = displayNumber(unit, 'temp', line.tOperate, 0);
    const tempUnit = getUnitLabel(unit, 'temp');
    const svcShort = String(line.service || 'Process').split('-')[0];
    const matShort = String(line.material || '').toLowerCase().includes('stainless') ? 'SS' : 'CS';

    return `<article class="sd-line-card ${isSel ? 'selected' : ''}" data-sd-line="${esc(line.id)}" style="border-left:4px solid ${esc(line.color || '#38bdf8')}">
      <div class="sd-line-head">
        <button type="button" class="sd-mini-btn" data-sd-tier-move="${esc(line.id)}" data-dir="1" title="Move up tier">▲</button>
        <div class="sd-line-summary" data-sd-select="${esc(line.id)}">
          <strong style="color:${esc(line.color || '#38bdf8')}">${esc(line.id)}</strong>
          <span>${esc(line.sizeNps)}&quot; ${esc(svcShort)} · ${matShort} · T=${esc(tempDisplay)}${esc(tempUnit)} · Ins=${esc(line.insulationThk || 0)}mm · T${esc(line.tier)}</span>
        </div>
        <button type="button" class="sd-mini-btn" data-sd-tier-move="${esc(line.id)}" data-dir="-1" title="Move down tier">▼</button>
        <button type="button" class="sd-mini-btn" data-sd-edit-toggle="${esc(line.id)}" title="Edit line specs">${isEdit ? 'Done' : 'Edit'}</button>
      </div>
      <div class="sd-line-quick">
        <label>Gd<input type="number" class="sd-in-xs" data-sd-line-field="${esc(line.id)}" data-field="guide_mm" data-type="number" value="${esc(line.guide_mm ?? 50)}" />mm</label>
        <label class="sd-chk"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="stagger" data-type="bool" ${line.stagger !== false ? 'checked' : ''} />Stagger</label>
        <label class="sd-chk sd-amber"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="is3DLoop" data-type="bool" ${line.is3DLoop ? 'checked' : ''} />3D Loop</label>
        <select class="sd-sel-xs" data-sd-line-field="${esc(line.id)}" data-field="loopDir" aria-label="Loop direction">
          <option value="North" ${line.loopDir !== 'South' ? 'selected' : ''}>North</option>
          <option value="South" ${line.loopDir === 'South' ? 'selected' : ''}>South</option>
        </select>
      </div>
      ${renderLineSpanStudy(line,state.globalSettings)}
      ${isEdit ? renderLineEditor(line, npsOptions, pipeRows, unit, tempUnit) : ''}
    </article>`;
  }).join('');

  return `<div class="sd-line-list">${cards}
    <button type="button" class="primary sd-add-btn" data-sd-action="add-line">+ Add Pipe</button>
  </div>`;
}

function renderLineEditor(line, npsOptions, pipeRows, unit, tempUnit) {
  const curNps = parseNpsValue(line.sizeNps);
  const schs = listSchedulesForNps(pipeRows, line.sizeNps);
  const effectiveSchs = [...new Set(['',...schs,...(line.schedule?[String(line.schedule)]:[])])];
  const npsSelect = npsOptions.length
    ? `<select data-sd-line-field="${esc(line.id)}" data-field="sizeNps" data-type="number">${npsOptions.map((o) => `<option value="${o.value}" ${curNps !== null && Math.abs(curNps - o.value) < 1e-6 ? 'selected' : ''}>${esc(o.label)}"</option>`).join('')}</select>`
    : `<input type="number" step="0.25" data-sd-line-field="${esc(line.id)}" data-field="sizeNps" data-type="number" value="${esc(line.sizeNps)}" />`;

  return `<div class="sd-line-editor">
    <label>NPS${npsSelect}</label>
    <label>Schedule<select data-sd-line-field="${esc(line.id)}" data-field="schedule">${effectiveSchs.map((s) => `<option value="${esc(s)}" ${String(s) === String(line.schedule??'') ? 'selected' : ''}>${esc(s||'Select / unknown')}</option>`).join('')}</select></label>
    <label>Service<select data-sd-line-field="${esc(line.id)}" data-field="service">${SERVICE_OPTIONS.map((s) => `<option value="${esc(s)}" ${s === line.service ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    <label>Material<input list="sd-material-families" data-sd-line-field="${esc(line.id)}" data-field="material" value="${esc(line.material)}" /><datalist id="sd-material-families">${MATERIAL_OPTIONS.map(m => `<option value="${esc(m.value)}">${esc(m.label)}</option>`).join('')}</datalist></label>
    <label>E override (psi)<input type="number" min="0" placeholder="Material table" data-sd-line-field="${esc(line.id)}" data-field="modulusPsi" data-type="nullable-number" value="${esc(line.modulusPsi ?? '')}" /></label>
    <label>Expansion override (in/100 ft)<input type="number" step="0.01" placeholder="Differential expansion" data-sd-line-field="${esc(line.id)}" data-field="expansionInPer100ft" data-type="nullable-number" value="${esc(line.expansionInPer100ft ?? '')}" /></label>
    <label>Outside table range<select data-sd-line-field="${esc(line.id)}" data-field="materialRangePolicy"><option value="endpoint" ${line.materialRangePolicy !== 'unavailable' ? 'selected' : ''}>Endpoint estimate + warning</option><option value="unavailable" ${line.materialRangePolicy === 'unavailable' ? 'selected' : ''}>Use explicit data only</option></select></label>
    <label>T<sub>op</sub> (${esc(tempUnit)})<input type="number" data-sd-line-field="${esc(line.id)}" data-field="tOperate" data-type="unit-temp" value="${esc(line.tOperate==null?'':displayNumber(unit, 'temp', line.tOperate, 1))}" /></label>
    <label>T<sub>inst</sub> (${esc(tempUnit)})<input type="number" data-sd-line-field="${esc(line.id)}" data-field="tInstall" data-type="unit-temp" value="${esc(line.tInstall==null?'':displayNumber(unit, 'temp', line.tInstall, 1))}" /></label>
    <label>Insul (mm)<input type="number" min="0" data-sd-line-field="${esc(line.id)}" data-field="insulationThk" data-type="number" value="${esc(line.insulationThk || 0)}" /></label>
    <label>Flange<select data-sd-line-field="${esc(line.id)}" data-field="flange">${[...new Set(['',...FLANGE_CLASS_OPTIONS,...(line.flange?[line.flange]:[])])].map((c) => `<option value="${esc(c)}" ${c === (line.flange??'') ? 'selected' : ''}>${esc(c||'Select / unknown')}</option>`).join('')}</select></label>
    <label>Flange subtype<input data-sd-line-field="${esc(line.id)}" data-field="flangeSubtype" placeholder="Exact catalog subtype / blank" value="${esc(line.flangeSubtype??'')}" /></label>
    <label>Flg OD (mm)<input type="number" min="0" placeholder="DB" data-sd-line-field="${esc(line.id)}" data-field="flangeOdMm" data-type="nullable-number" value="${line.flangeOdMm ?? ''}" /></label>
    <label class="sd-chk"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="hasFlange" data-type="bool" ${line.hasFlange !== false ? 'checked' : ''} />Include Flange</label>
    <label>Color<input type="color" data-sd-line-field="${esc(line.id)}" data-field="color" value="${esc(line.color || '#38bdf8')}" /></label>
    <div class="sd-line-editor-actions">
      <button type="button" class="detail-icon-btn" data-sd-clear-pos="${esc(line.id)}" title="Restore auto X position">Auto X</button>
      <button type="button" class="detail-icon-btn sd-btn-danger" data-sd-remove-line="${esc(line.id)}">Remove</button>
    </div>
  </div>`;
}

function renderTierConfig(struct, numTiers) {
  const elevRows = Array.from({ length: numTiers }, (_, idx) => {
    const t = idx + 1;
    const val = Number(struct.tierElevations_mm?.[t]) || (4600 + idx * Number(struct.tierDiff_mm ?? 3000));
    return `<div class="sd-kv-row"><span>Tier-${t} Level (mm)</span><input type="number" step="100" class="sd-in-sm" data-sd-tier-elev="${t}" value="${val}" /></div>`;
  }).join('');
  return `<div class="sd-kv-list">
    <div class="sd-kv-row"><span>No. of Tiers</span><input type="number" min="1" max="5" class="sd-in-sm" data-sd-struct="numTiers" value="${numTiers}" /></div>
    <div class="sd-kv-row"><span>Tier Diff (mm)</span><input type="number" step="100" class="sd-in-sm" data-sd-struct="tierDiff_mm" value="${esc(struct.tierDiff_mm ?? 3000)}" /></div>
    ${elevRows}
  </div>`;
}

function renderMiscConfig(state, struct, clearance) {
  return `<div class="sd-kv-list">
    <div class="sd-kv-row"><span>Future Space (%)</span><input type="number" min="0" max="80" class="sd-in-sm" data-sd-struct="futureSpacePct" value="${esc(struct.futureSpacePct ?? 20)}" /></div>
    <div class="sd-kv-row"><span>Gusset Gap (mm)</span><input type="number" min="0" class="sd-in-sm" data-sd-struct="gussetGap_mm" value="${esc(struct.gussetGap_mm ?? 100)}" /></div>
    <div class="sd-kv-row"><span>Base Clearance (mm)</span><input type="number" min="0" class="sd-in-sm" data-sd-struct="rackSpacingMargin" value="${esc(clearance)}" /></div>
    <div class="sd-kv-row"><span>Spacing Mode</span>
      <select class="sd-sel-sm" data-sd-struct="spacingMethod" data-type="string">
        <option value="standard" ${struct.spacingMethod !== 'envelope' ? 'selected' : ''}>Standard (S_pipe)</option>
        <option value="envelope" ${struct.spacingMethod === 'envelope' ? 'selected' : ''}>Envelope</option>
      </select>
    </div>
    <label>Rack support preset <select data-sd-global="supportPreset" data-type="string">${['VERTICAL','GUIDE_X','GUIDE_Y','GUIDE_Z','PIN','ANCHOR','FREE'].map(k=>`<option ${k===(state.globalSettings.supportPreset??'VERTICAL')?'selected':''}>${k}</option>`).join('')}</select></label>
    <label class="sd-chk"><input type="checkbox" data-sd-global="useCatalogPipeWeight" data-type="bool" ${state.globalSettings.useCatalogPipeWeight ? 'checked' : ''} />Use exact catalog dry pipe weight (kg/m) in 3D static analysis</label>
    <label class="sd-chk"><input type="checkbox" data-sd-global="allowFlangeRatioEstimate" data-type="bool" ${state.globalSettings.allowFlangeRatioEstimate ? 'checked' : ''} />Use B16.5 ratio est. if DB missing</label>
  </div>`;
}

function renderSmartWeights() {
  return `<div class="sd-kv-list">
    <div class="sd-formula-box">Order = (NPS / 10) &times; (Temp &deg;C / 240)</div>
    <div class="sd-grid-2">
      <label>Size Div<input type="number" class="sd-in-sm" value="10" readonly /></label>
      <label>Temp Div<input type="number" class="sd-in-sm" value="240" readonly /></label>
    </div>
    <button type="button" class="sd-amber-btn" data-sd-action="smart-tier-fix">Smart Tier Fix</button>
  </div>`;
}

function renderSpacingRuleset(struct, clearance) {
  return `<div class="sd-kv-list">
    <div class="sd-formula-box">S_pipe = PhysGap + FlgAllow + Bowing + StdGap</div>
    <div class="sd-grid-2">
      <label>Base Gap (mm)<input type="number" class="sd-in-sm" value="${esc(clearance)}" readonly /></label>
      <label>Bowing Mult.<input type="number" step="0.05" class="sd-in-sm" data-sd-struct="bowingMultiplier" value="${esc(struct.bowingMultiplier ?? 0.15)}" /></label>
    </div>
  </div>`;
}
