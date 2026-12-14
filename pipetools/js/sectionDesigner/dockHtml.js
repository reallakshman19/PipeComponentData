import {renderLineSpanStudy} from './spanStudyView.js';
import { FLANGE_CLASS_OPTIONS, MATERIAL_OPTIONS, SERVICE_OPTIONS } from './defaults.js';
import { listAvailablePipeNps, listSchedulesForNps, parseNpsValue } from './dbAdapter.js';
import { displayNumber, esc, getUnitLabel } from './units.js';
import { resolveRackLineSection } from '../../../src/engine/props/catalogBridge.js';
import { resolveRackLoopMaterial } from '../../../src/engine/rack/loopMaterials.js';
import { tierElevationMm } from '../../../src/engine/rack/tierElevation.js';
import { rackGuideClearanceMm } from '../../../src/engine/rack/spacing.js';
import { materialProblems } from '../bundle/bundleProperties.js';
import { availabilityOptions, fieldIssue } from '../bundle/bundlePropertyOptions.js';
import { renderSmartTierControls } from './smartTierView.js';
import { renderSpacingRules } from './spacingRulesView.js';
import { renderStationHardwareEditor } from './stationHardwareView.js';
import { resolveSpacingRules } from '../../../src/engine/rack/spacingRules.js';
import { cantileverSide } from '../../../src/engine/rack/rackColumnWidth.js';
import { renderCantileverControls, renderLineCantilever } from './cantileverView.js';
export { bindSmartTierControls } from './smartTierView.js';
export { bindSpacingRules } from './spacingRulesView.js';
export { bindStationHardware } from './stationHardwareView.js';
export { bindCantileverControls } from './cantileverView.js';

export function renderLeftDock(state, pipeRows = [], layout, preview) {
  const open = state.ui?.openSections || {};
  const unit = state.globalSettings.unitSystem || 'metric';
  const struct = state.structuralSettings;
  const numTiers = Math.max(1, parseInt(struct.numTiers || 4, 10));

  return `<aside class="sd-left-dock" id="sd-inputs" tabindex="-1" aria-label="Section configuration">
    ${accordion('pipeMetadata', `Pipes (${state.lines.length})`, open.pipeMetadata !== false, renderPipeCards(state, pipeRows, unit, layout, preview))}
    ${accordion('cantilevers', 'Cantilever supports', Boolean(open.cantilevers), renderCantileverControls(state, preview?.cantileverSupports, layout, numTiers))}
    ${accordion('tierConfig', 'Tier elevations', Boolean(open.tierConfig), renderTierConfig(struct, numTiers))}
    ${accordion('misc', 'Rack envelope', Boolean(open.misc), renderMiscConfig(state, struct))}
    ${accordion('smartWeights', 'Tier ordering rules', Boolean(open.smartWeights), renderSmartTierControls(state))}
    ${accordion('spacingRuleset', 'Spacing rules', Boolean(open.spacingRuleset), renderSpacingRules(state))}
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

function renderPipeCards(state, pipeRows, unit, layout, preview) {
  const npsOptions = listAvailablePipeNps(pipeRows);
  const cards = state.lines.map((line) => {
    const placed = layout?.layout.find(item => item.id === line.id);
    const book = layout?.spacingRules;
    const guideDefault = book ? resolveSpacingRules(book,line,line).values.guideDefaultMm : rackGuideClearanceMm();
    const flagEnabled = book ? [line,...state.lines.filter(other => other.tier === line.tier)].some(other => resolveSpacingRules(book,line,other).values.flangeRule === 'flagged') : state.structuralSettings.spacingMethod !== 'envelope';
    const staggerHelp = flagEnabled ? 'Pairs using legacy flags take the larger flange radius when both lines enable the flag.' : 'The active flange rule uses dimensions alone.';
    const isSel = state.selectedLineId === line.id;
    const isEdit = state.editingLineId === line.id;
    const tempDisplay = displayNumber(unit, 'temp', line.tOperate, 0);
    const tempUnit = getUnitLabel(unit, 'temp');
    const service = String(line.service || 'Service unspecified').replaceAll('-', ' ');

    return `<article class="sd-line-card ${isSel ? 'selected' : ''}" data-sd-line="${esc(line.id)}" style="border-left:4px solid ${esc(line.color || '#38bdf8')}">
      <div class="sd-line-head">
        <button type="button" class="sd-mini-btn" data-sd-tier-move="${esc(line.id)}" data-dir="1" aria-label="Move up tier" title="Move up tier" ${Number(line.tier)>=Number(state.structuralSettings.numTiers)?'disabled':''}>▲</button>
        <button type="button" class="sd-line-summary" data-sd-select="${esc(line.id)}" aria-pressed="${isSel}">
          <strong style="color:${esc(line.color || '#38bdf8')}">${esc(line.id)}</strong>
          <span>NPS ${esc(line.sizeNps || '—')} · ${esc(service)} · Tier ${esc(line.tier)}${tempDisplay !== '' ? ` · ${esc(tempDisplay)} ${esc(tempUnit)}` : ''}</span>
        </button>
        <button type="button" class="sd-mini-btn" data-sd-tier-move="${esc(line.id)}" data-dir="-1" aria-label="Move down tier" title="Move down tier" ${Number(line.tier)<=1?'disabled':''}>▼</button>
        <button type="button" class="sd-mini-btn" data-sd-edit-toggle="${esc(line.id)}" aria-label="${isEdit ? 'Finish editing' : 'Edit pipe'} ${esc(line.id)}">${isEdit ? 'Done' : 'Edit'}</button>
      </div>
      <div class="sd-line-quick">
        <label title="Blank inherits the default guide clearance from the spacing rules.">Guide clearance (mm)<input type="number" min="0" step="any" class="sd-in-xs" data-sd-line-field="${esc(line.id)}" data-field="guide_mm" data-type="number" placeholder="${guideDefault}" value="${esc(line.guide_mm)}" /></label>
        <label class="sd-chk" title="${esc(staggerHelp)}"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="stagger" data-type="bool" ${line.stagger ? 'checked' : ''} ${flagEnabled ? '' : 'disabled'} />Flange stagger</label>
        <label class="sd-chk sd-amber"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="is3DLoop" data-type="bool" ${line.is3DLoop ? 'checked' : ''} />3D Loop</label>
        <select class="sd-sel-xs" data-sd-line-field="${esc(line.id)}" data-field="loopDir" aria-label="Loop direction">
          <option value="North" ${line.loopDir !== 'South' ? 'selected' : ''}>North</option>
          <option value="South" ${line.loopDir === 'South' ? 'selected' : ''}>South</option>
        </select>
      </div>
      ${renderLineSpanStudy(line,state.globalSettings)}
      ${isEdit ? renderLineEditor(line, npsOptions, pipeRows, state.globalSettings, unit, tempUnit, placed, preview?.cantileverSupports) + renderStationHardwareEditor(line, state.ui?.hardwareLineId === line.id, preview?.stationHardware?.find(item => item.lineId === line.id)) : ''}
    </article>`;
  }).join('');

  return `<div class="sd-line-list">${cards}
    <button type="button" class="solver-primary sd-add-btn" data-sd-action="add-line">Add pipe</button>
  </div>`;
}

function renderLineEditor(line, npsOptions, pipeRows, global, unit, tempUnit, placed, supports) {
  const curNps = parseNpsValue(line.sizeNps);
  const lengthUnit=getUnitLabel(unit,'length');
  const schs = listSchedulesForNps(pipeRows, line.sizeNps);
  const assets={pipeRows};
  const scheduleProblem=schedule=>resolveRackLineSection({...line,schedule},assets).missing?'Section dimensions unavailable for this size and schedule.':'';
  const scheduleIssue=line.physicalRoute?'':scheduleProblem(line.schedule);
  const materialProblem=material=>{
    if(line.physicalRoute)return '';
    const {properties,operatingF,installationF}=resolveRackLoopMaterial({...line,material},global);
    return materialProblems(properties,operatingF,installationF).find(issue=>issue.field==='mat')?.message;
  };
  const materialIssue=materialProblem(line.material),materialListId=`sd-material-${line.id}`;
  const npsSelect = npsOptions.length
    ? `<select data-sd-line-field="${esc(line.id)}" data-field="sizeNps" data-type="number">${npsOptions.some(o=>Math.abs((curNps??-1)-o.value)<1e-6)?'':`<option value="${esc(line.sizeNps)}" selected>${esc(line.sizeNps||'Select size')} · stored</option>`}${npsOptions.map((o) => `<option value="${o.value}" ${curNps !== null && Math.abs(curNps - o.value) < 1e-6 ? 'selected' : ''}>${esc(o.label)}"</option>`).join('')}</select>`
    : `<input type="number" step="0.25" data-sd-line-field="${esc(line.id)}" data-field="sizeNps" data-type="number" value="${esc(line.sizeNps)}" />`;

  return `<div class="sd-line-editor">
    <label>NPS${npsSelect}</label>
    <label>Schedule<select data-sd-line-field="${esc(line.id)}" data-field="schedule" ${scheduleIssue?`aria-invalid="true" aria-describedby="sd-schedule-issue-${esc(line.id)}"`:''}>${availabilityOptions(['',...schs],line.schedule,line.physicalRoute?()=>null:scheduleProblem,s=>s||'Select schedule')}</select>${fieldIssue(`sd-schedule-issue-${line.id}`,scheduleIssue)}</label>
    <label>Service<select data-sd-line-field="${esc(line.id)}" data-field="service">${SERVICE_OPTIONS.map((s) => `<option value="${esc(s)}" ${s === line.service ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    <label class="sd-chk"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="tierLocked" data-type="bool" ${line.tierLocked ? 'checked' : ''}>Keep current tier</label>
    <label>Material<input list="${esc(materialListId)}" data-sd-line-field="${esc(line.id)}" data-field="material" value="${esc(line.material)}" ${materialIssue?`aria-invalid="true" aria-describedby="sd-material-issue-${esc(line.id)}"`:''} /><datalist id="${esc(materialListId)}">${MATERIAL_OPTIONS.filter(m=>!materialProblem(m.value)).map(m => `<option value="${esc(m.value)}">${esc(m.label)}</option>`).join('')}</datalist>${fieldIssue(`sd-material-issue-${line.id}`,materialIssue)}</label>
    <label>E override (psi)<input type="number" min="0" placeholder="Material table" data-sd-line-field="${esc(line.id)}" data-field="modulusPsi" data-type="nullable-number" value="${esc(line.modulusPsi ?? '')}" /></label>
    <label>Expansion override (in/100 ft)<input type="number" step="0.01" placeholder="Differential expansion" data-sd-line-field="${esc(line.id)}" data-field="expansionInPer100ft" data-type="nullable-number" value="${esc(line.expansionInPer100ft ?? '')}" /></label>
    <label>Outside table range<select data-sd-line-field="${esc(line.id)}" data-field="materialRangePolicy"><option value="endpoint" ${line.materialRangePolicy !== 'unavailable' ? 'selected' : ''}>Endpoint estimate + warning</option><option value="unavailable" ${line.materialRangePolicy === 'unavailable' ? 'selected' : ''}>Use explicit data only</option></select></label>
    <label>T<sub>op</sub> (${esc(tempUnit)})<input type="number" data-sd-line-field="${esc(line.id)}" data-field="tOperate" data-type="unit-temp" value="${esc(line.tOperate==null?'':displayNumber(unit, 'temp', line.tOperate, 1))}" /></label>
    <label>T<sub>inst</sub> (${esc(tempUnit)})<input type="number" data-sd-line-field="${esc(line.id)}" data-field="tInstall" data-type="unit-temp" value="${esc(line.tInstall==null?'':displayNumber(unit, 'temp', line.tInstall, 1))}" /></label>
    ${line.is3DLoop&&!line.physicalRoute?`<label>Loop vertical rise (${esc(lengthUnit)})<input type="number" min="0" step="any" data-sd-line-field="${esc(line.id)}" data-field="loopRiseFt" data-type="unit-length" value="${esc(displayNumber(unit,'length',line.loopRiseFt,3))}" placeholder="Enter a positive rise"></label>`:''}
    <label title="Enter 0 for bare pipe.">Insulation (mm)<input type="number" min="0" step="any" data-sd-line-field="${esc(line.id)}" data-field="insulationThk" data-type="number" value="${esc(line.insulationThk ?? '')}" /></label>
    <label>Flange<select data-sd-line-field="${esc(line.id)}" data-field="flange">${[...new Set(['',...FLANGE_CLASS_OPTIONS,...(line.flange?[line.flange]:[])])].map((c) => `<option value="${esc(c)}" ${c === (line.flange??'') ? 'selected' : ''}>${esc(c||'Select / unknown')}</option>`).join('')}</select></label>
    <label>Flange subtype<input data-sd-line-field="${esc(line.id)}" data-field="flangeSubtype" placeholder="Exact catalog subtype / blank" value="${esc(line.flangeSubtype??'')}" /></label>
    <label>Flg OD (mm)<input type="number" min="0" placeholder="DB" data-sd-line-field="${esc(line.id)}" data-field="flangeOdMm" data-type="nullable-number" value="${esc(line.flangeOdMm)}" /></label>
    <label class="sd-chk"><input type="checkbox" data-sd-line-field="${esc(line.id)}" data-field="hasFlange" data-type="bool" ${line.hasFlange !== false ? 'checked' : ''} />Include Flange</label>
    <label>Color<input type="color" data-sd-line-field="${esc(line.id)}" data-field="color" value="${esc(line.color || '#38bdf8')}" /></label>
    ${renderLineCantilever(line, supports)}
    ${line.physicalRoute ? '' : `<label title="${cantileverSide(line.rackSupportZone) ? 'Required for cantilever bearing.' : 'Blank uses automatic placement.'}">Transverse Y (mm)<input type="number" step="any" data-sd-line-field="${esc(line.id)}" data-field="spacing_override" data-type="number" placeholder="${esc(placed?.x_mm?.toFixed(1))}" value="${esc(line.spacing_override)}" ${cantileverSide(line.rackSupportZone) ? 'required' : ''}></label>`}
    <div class="sd-line-editor-actions">
      ${line.physicalRoute || cantileverSide(line.rackSupportZone) ? '' : `<button type="button" class="detail-icon-btn" data-sd-clear-pos="${esc(line.id)}" title="Restore automatic transverse position">Auto Y</button>`}
      <button type="button" class="detail-icon-btn sd-btn-danger" data-sd-remove-line="${esc(line.id)}">Remove</button>
    </div>
  </div>`;
}
function renderTierConfig(struct, numTiers) {
  const elevRows = Array.from({ length: numTiers }, (_, idx) => {
    const t = idx + 1;
    const val = tierElevationMm(struct, t);
    return `<div class="sd-kv-row"><label>Tier ${t} top of steel (mm)<input type="number" step="100" class="sd-in-sm" data-sd-tier-elev="${t}" value="${val}" /></label></div>
      <div class="sd-kv-row"><label>Tier ${t} reserve when empty (mm)<input type="number" min="0" step="any" class="sd-in-sm" data-sd-struct="emptyTierReserveMm" data-tier-reserve="${t}" value="${esc(struct.emptyTierReserveMm?.[t])}" /></label></div>`;
  }).join('');
  return `<div class="sd-kv-list">
    <div class="sd-kv-row"><span>No. of Tiers</span><input type="number" min="1" max="5" class="sd-in-sm" data-sd-struct="numTiers" value="${numTiers}" /></div>
    <div class="sd-kv-row"><span>Tier Diff (mm)</span><input type="number" step="100" class="sd-in-sm" data-sd-struct="tierDiff_mm" value="${esc(struct.tierDiff_mm ?? 3000)}" /></div>
    ${elevRows}
  </div>`;
}

function renderMiscConfig(state, struct) {
  return `<div class="sd-kv-list">
    <div class="sd-kv-row"><span>Future Space (%)</span><input type="number" min="0" max="80" class="sd-in-sm" data-sd-struct="futureSpacePct" value="${esc(struct.futureSpacePct ?? 20)}" /></div>
    <div class="sd-kv-row"><span>Gusset Gap (mm)</span><input type="number" min="0" class="sd-in-sm" data-sd-struct="gussetGap_mm" value="${esc(struct.gussetGap_mm ?? 100)}" /></div>
    <label>Rack support preset <select data-sd-global="supportPreset" data-type="string">${['VERTICAL','GUIDE_X','GUIDE_Y','GUIDE_Z','PIN','ANCHOR','FREE'].map(k=>`<option ${k===(state.globalSettings.supportPreset??'VERTICAL')?'selected':''}>${k}</option>`).join('')}</select></label>
    <label class="sd-chk"><input type="checkbox" data-sd-global="useCatalogPipeWeight" data-type="bool" ${state.globalSettings.useCatalogPipeWeight ? 'checked' : ''} />Use exact catalog dry pipe weight (kg/m) in 3D static analysis</label>
    <label class="sd-chk"><input type="checkbox" data-sd-global="allowFlangeRatioEstimate" data-type="bool" ${state.globalSettings.allowFlangeRatioEstimate ? 'checked' : ''} />Use B16.5 ratio est. if DB missing</label>
    <details ${struct.loopBay ? 'open' : ''}><summary>Loop bay clearance</summary>${[['startFt','Left support station (ft)'],['endFt','Right support station (ft)'],['widthMm','Bay width (mm)'],['topElevationMm','Bay top elevation (mm)']].map(([key,label])=>`<div class="sd-kv-row"><label>${label} <input type="number" step="any" class="sd-in-sm" data-sd-struct="loopBay" data-loop-bay-field="${key}" value="${esc(struct.loopBay?.[key])}"></label></div>`).join('')}</details>
  </div>`;
}
