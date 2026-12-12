import { staticMethodOptions } from '../common/analysisMethodView.js';
import { sortedNpsList } from './bundleMath.js';
import { esc, fieldset, metrics, num, opts } from './bundleForm.js';
import { bundleMaterialChoices, bundleScheduleChoices, fieldIssue } from './bundlePropertyOptions.js';

export function renderRackEditors(state, solved, units) {
  const length = units.lenLg;
  const short = units.lenSm;
  const npsList = sortedNpsList(state.pipeCatalogRows);
  return state.rackRows.map((row, index) => {
    const out = solved.rows[index] ?? {};
    const line = `Line ${index + 1}`;
    const issueId = `rack-spacing-${row.id}`;
    const number = (key, name, attrs = '') => `<label>${esc(name)}<input type="number" step="any" data-rack-field="${key}" value="${esc(row[key])}" ${attrs}></label>`;
    const select = (key, name, options, issue='') => {
      const id=`rack-${key}-issue-${row.id}`;
      return `<label>${esc(name)}<select data-rack-field="${key}" ${issue?`aria-invalid="true" aria-describedby="${id}"`:''}>${options}</select>${fieldIssue(id,issue)}</label>`;
    };
    const material=bundleMaterialChoices(state,row),schedule=bundleScheduleChoices(row,state.pipeCatalogRows);
    const pipe = [
      select('nps', 'Nominal pipe size', opts(npsList, row.nps)),
      select('sch', 'Schedule', schedule.html,schedule.issue),
      select('mat', 'Material', material.options,material.issues.find(issue=>issue.field==='mat')?.message),
      number('temp', `Operating temperature (${units.temp})`),
      number('sg', 'Fluid specific gravity', 'min="0" placeholder="Unknown if blank"'),
      number('insul', `Insulation thickness (${short})`, 'min="0"'),
    ];
    const geometry = [
      number('startAnch', `Start station (${length})`),
      number('endAnch', `End station (${length})`),
      number('spacing', `Support spacing (${length})`, out.stationIssue ? `aria-invalid="true" aria-describedby="${issueId}"` : ''),
      number('loopWidth', `Loop width (X), ${length}`),
      number('loopDepth', `Loop leg (Y), ${length}`),
    ];
    const allowances = [
      number('installTemp', `Installation temperature (${units.temp})`),
      number('corrosion', `Corrosion allowance (${short})`),
      number('millTolerance', 'Mill tolerance (%)'),
      number('leftRun', `Left run to corner (${length})`),
      number('elbowRadius', `Elbow centerline radius (${short})`),
      number('guideLeft', `Left guide offset (${length})`),
      number('guideRight', `Right guide offset (${length})`),
      select('bendFactorMethod', 'Elbow factors', opts(['NOMINAL', 'B31J2017_UNFLANGED_90'], row.bendFactorMethod ?? 'NOMINAL', value => value === 'NOMINAL' ? 'Nominal section' : 'B31J-2017 unflanged 90°')),
      select('staticAnalysisMethod', 'Static method', staticMethodOptions(row.staticAnalysisMethod ?? state.globals.staticAnalysisMethod,state.advancedMethods)),
      select('endRestraint', 'End restraint', opts(['ANCHOR', 'FREE'], row.endRestraint ?? 'ANCHOR', value => value === 'FREE' ? 'Free expansion' : 'Both ends anchored')),
      `<label>Line allowable (psi)<input type="number" step="any" data-rack-field="allowablePsi" value="${esc(Object.hasOwn(row, 'allowablePsi') ? row.allowablePsi : state.globals.rackAllowableStressPsi)}" placeholder="Unassessed if blank"></label>`,
      select('loadCaseMode', 'Load cases', opts(['SEPARATE', 'COMBINED'], row.loadCaseMode ?? 'SEPARATE', value => value === 'COMBINED' ? 'Combined' : 'Separate')),
      number('pressureMPa', 'Internal pressure (MPa)', 'min="0" placeholder="Unknown if blank"'),
      select('pressureAxialBasis', 'Pressure axial basis', opts(['UNSPECIFIED', 'MEMBRANE_ONLY', 'CLOSED_END_EXTENSION', 'OPEN_END', 'AXIAL_INCLUDED_IN_FRAME'], row.pressureAxialBasis ?? 'UNSPECIFIED', value => value.toLowerCase().replaceAll('_', ' '))),
      `<label>Legacy drawing guide (${esc(length)})<input type="number" readonly data-rack-legacy-g value="${esc(row.guideDist)}"></label>`,
    ];
    return `<details class="solver-editor" data-rack-row-id="${row.id}" data-n3-section="rack-line-${row.id}" ${index === 0 || index === state.rackRows.length - 1 ? 'open' : ''}>
      <summary><strong>${line}</strong><span>NPS ${esc(row.nps || '—')} · Sch ${esc(row.sch || '—')}${row.linkedLineId ? ` · Copy of ${esc(row.linkedLineId)}` : ''}</span></summary>
      ${fieldset('Pipe and contents', pipe.join(''))}
      ${fieldset('Run and support spacing', geometry.join(''))}
      ${out.stationIssue ? `<p class="warn" id="${issueId}">${esc(out.stationIssue)}</p>` : ''}
      <details class="solver-disclosure" data-n3-section="rack-advanced-${row.id}"><summary>Restraints, allowable and load cases</summary><div class="bundle-form-grid">${allowances.join('')}</div></details>
      ${metrics([['Pipe OD', `${num(out.od, 1)} ${short}`], ['Wall', `${num(out.thk)} ${short}`], ['Pipe weight', `${num(out.pipeWt, 1)} ${units.weight}`], ['Support stations', out.noBents ?? '—']])}
      <div class="solver-actions"><button class="detail-icon-btn" type="button" data-rack-del="${row.id}">Remove ${line.toLowerCase()}</button></div>
    </details>`;
  }).join('');
}
