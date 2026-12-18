import { applyNodeSupport, resolveNodeDominantAxis, SUPPORT_PRESET_TYPES } from '../../../src/iso3d/isoSupportModel.js';
import { defaultSupportClearances } from '../../../src/iso3d/isoSupportClearances.js';
import { isoSupportPresentation } from '../../../src/iso3d/isoSupportPresentation.js';
import { isoVerticalSupport } from '../../../src/iso3d/isoVerticalSupport.js';
import { bindIsoGapControls, readIsoGapRows, renderIsoGapControls } from './isoGapControls.js';
import { drawingAxis } from '../../../src/iso3d/isoDrawingAxes.js';

const names = { ANCHOR:'Anchor', FREE:'No support', REST:'Rest', VERTICAL:'Hold down', GUIDE:'Guide', STOP:'Line stop', PIN:'Pin', SPRING:'Spring', FRICTION_SHOE:'Friction shoe' };
const baseTypes = Object.keys(names).filter(kind => kind !== 'FREE');
const name = kind => names[kind] ?? (kind==='GUIDE_STOP'?'Guide + Line stop':isoVerticalSupport(kind)?.label ?? kind);

function parts(kind) {
  const vert = isoVerticalSupport(kind);
  if (vert) return [vert.liftOff ? 'REST' : 'VERTICAL', ...(vert.guide ? ['GUIDE'] : []), ...(vert.stop ? ['STOP'] : [])];
  if (kind === 'GUIDE_STOP') return ['GUIDE','STOP'];
  return kind === 'FREE' ? [] : [kind];
}

function presetFor(list) {
  if (list.length < 2) return list[0] ?? 'FREE';
  if (list.some(kind => !['REST','VERTICAL','GUIDE','STOP'].includes(kind))) return null;
  const vertical = list.includes('REST') ? 'REST' : list.includes('VERTICAL') ? 'HOLD_DOWN' : '';
  return [vertical, list.includes('GUIDE') && 'GUIDE', list.includes('STOP') && 'STOP'].filter(Boolean).join('_');
}

export function isoSupportGesturePlan(iso, draft) {
  const node = iso.doc.nodes.find(n => n.id === draft.id);
  if (!node) return null;
  const tangent = resolveNodeDominantAxis(iso.doc,node.id);
  const existing = isoSupportPresentation(node,iso.drawingUpAxis,tangent);
  const list = parts(existing.kind);
  const role = { REST:'rest', VERTICAL:'rest', GUIDE:'guide', STOP:'stop' };
  const remove = draft.kind === 'removeSupport';
  const add = draft.kind === 'addSupport';
  const choices = remove ? list : add ? baseTypes : [...new Set([existing.kind,...SUPPORT_PRESET_TYPES])].filter(k => k !== 'FREE');
  const choice = draft.choice ?? (remove ? list.find(k => role[k] === draft.role) ?? list[0] : add ? list.length ? (list.includes('GUIDE') ? 'STOP' : 'GUIDE') : 'REST' : existing.kind);
  const combination = remove ? list.filter(k => k !== choice) : [...list,choice];
  const duplicate = add && (list.includes(choice) || list.some(k => role[choice] && role[k] === role[choice]));
  const kind = add || remove ? presetFor(combination) : choice;
  const axis = draft.axis ?? (existing.kind === 'FREE' ? tangent : existing.axis);
  const preserve = row => (!add || row.role !== role[choice]) && (!remove || row.role !== role[choice]);
  const rows = defaultSupportClearances(kind,axis,kind === existing.kind && existing.rows.some(r=>r.role==='guide'&&r.axis==='Z')).map(row => {
    const old = existing.rows.find(r => r.role === row.role && r.axis === row.axis);
    return old && preserve(row) ? old : row;
  });
  const unconfirmedGaps = existing.unconfirmedGaps.filter(g => rows.some(row => row.role === g.role && preserve(row)));
  const overlap = add && kind && role[choice] && !rows.some(r=>r.role === role[choice]);
  const error = duplicate ? `${name(choice)} already exists on ${node.id}. Open Edit restraint to change it.`
    : !kind || overlap ? `These restraints cannot share ${node.id} with the selected axes.` : null;
  return { node, existing, choices, choice, kind, axis, rows, unconfirmedGaps, error, name:name(choice), remove };
}

export function renderIsoSupportGesture(iso, draft, escape) {
  const plan = isoSupportGesturePlan(iso, draft);
  if (!plan?.choices.length) return '<p>No restraint at this node.</p>';
  const { node, existing, choices, choice, axis, rows, unconfirmedGaps, kind, error, remove } = plan;
  const normal = node.meta?.contacts?.find(c => c.normalStiffnessNPerMm)?.normalStiffnessNPerMm ?? '';
  const k = node.meta?.springs?.z ?? '';
  return `<small>Existing on ${escape(node.id)} · ${escape(existing.label)}</small>
    <div class="iso-form-grid"><label>${remove ? 'Restraint to remove' : 'Restraint type'}<select data-iso-gesture-support-choice>${choices.map(key=>`<option value="${key}" ${choice===key?'selected':''}>${escape(name(key))}</option>`).join('')}</select></label>
    ${remove || !rows.some(row=>row.role!=='rest') ? '' : `<label>Pipe axis<select data-iso-gesture-support-axis ${draft.kind==='addSupport' && existing.kind!=='FREE' && existing.rows.some(r=>r.role!=='rest') ? 'disabled' : ''}>${['X','Y','Z'].map(a=>`<option value="${a}" ${axis===a?'selected':''}>${drawingAxis(a,iso.drawingUpAxis)}</option>`).join('')}</select></label>`}</div>
    ${error ? `<p role="alert">${escape(error)}</p>` : ''}
    ${!remove && !error ? renderIsoGapControls(iso,node,{ kind,rows,unconfirmedGaps },false) : ''}
    ${!remove && !error && (rows.length || kind==='SPRING' || kind==='FRICTION_SHOE') ? `<div class="iso-form-grid">
      ${kind==='SPRING'?`<label>Spring rate (N/mm)<input type="number" inputmode="decimal" data-iso-gesture-spring value="${k}"></label>`:''}
      ${kind==='FRICTION_SHOE'?`<label>Friction μ<input type="number" inputmode="decimal" data-iso-gesture-friction value="${node.meta?.contacts?.[0]?.frictionCoefficient ?? .3}"></label><label>Gap (mm)<input type="number" inputmode="decimal" data-iso-gesture-shoe value="${node.meta?.contacts?.[0]?.gapMm ?? 0}"></label>`:''}
      ${kind!=='SPRING'?`<label>Normal stiffness (N/mm)<input type="number" inputmode="decimal" data-iso-gesture-normal value="${normal}"></label>`:''}</div>`:''}
    ${!error && (remove || !rows.length) ? `<button class="iso-apply-btn" type="submit">${remove ? 'Remove restraint' : 'Apply restraint'}</button>` : ''}`;
}

export function bindIsoSupportGesture(form, state, commit, rerender) {
  const read = key => form.querySelector(`[data-iso-gesture-${key}]`)?.value;
  form.querySelectorAll('[data-iso-gesture-support-choice],[data-iso-gesture-support-axis]').forEach(select=>select.addEventListener('change',()=>{
    const axis = read('support-axis') || state.iso3d.gestureDraft.axis;
    state.iso3d = { ...state.iso3d, supportGapDraft:null, gestureDraft:{ ...state.iso3d.gestureDraft, choice:read('support-choice'), axis } };
    rerender();
  }));
  const apply = () => {
    const iso = state.iso3d, draft = iso.gestureDraft;
    if (!draft || !iso.editMode || draft.nodes !== iso.doc.nodes || draft.segments !== iso.doc.segments) return;
    const plan = isoSupportGesturePlan(iso,draft);
    if (!plan || plan.error) return;
    const rows = plan.remove ? plan.rows : readIsoGapRows(form);
    const original = plan.node.meta?.isoSupport;
    const contact = plan.node.meta?.contacts?.find(c=>c.normalStiffnessNPerMm);
    const result = applyNodeSupport(iso.doc, plan.node.id, { preset:plan.kind, tangentAxis:plan.axis,
      clearances:rows.length ? rows : undefined, unconfirmedGaps:plan.unconfirmedGaps.filter(g=>!rows.some(r=>r.role===g.role&&r.neg!==null&&r.pos!==null)),
      stiffnessNPerMm:read('spring'), gapMm:read('shoe'), frictionCoefficient:read('friction'), normalStiffnessNPerMm:read('normal') ?? contact?.normalStiffnessNPerMm,
      supportCatalogId:original?.supportCatalogId, supportLabel:original?.supportLabel });
    if (!result.ok) { form.querySelector('[data-iso-gesture-error]').textContent = result.error; return; }
    commit(result.doc, `${plan.remove ? 'Removed' : 'Applied'} ${plan.name} at ${plan.node.id}`);
  };
  bindIsoGapControls(form,state,apply);
  form.addEventListener('submit',event=>{ event.preventDefault(); apply(); });
}
