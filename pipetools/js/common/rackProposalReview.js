import { escapeSvgText as esc } from '../svg/safe.js';
import { rackCandidate } from '../bundle/rackDesignStudy.js';
import { rackUndoRecord } from './designProposals.js';

const display = v => v==null||v===''?'Blank':typeof v==='number'
  ? v.toLocaleString('en-US',{maximumFractionDigits:4})
  : typeof v==='object'?JSON.stringify(v):String(v);
const fieldLabels={H_ft:'Loop leg (Y)',W_ft:'Loop width (X)',guideLeftFt:'Left guide',guideRightFt:'Right guide',spacing_override:'Transverse position',
  bayCenterFractions:'Bay centers',rackCouplingJson:'Stiffness matrix',physicalRoute:'Physical route'};

export function rackProposalChanges(source,entry) {
  if (entry.reviewChanges?.length) return entry.reviewChanges;
  const after=rackCandidate(source,entry.patch);
  return rackUndoRecord(source,after,entry.patch).fields.map(f=>({
    lineId:f.id,bayId:f.bay,field:fieldLabels[f.key]??f.key,
    unit:f.key.endsWith('_ft')||f.key.endsWith('Ft')?'ft':f.key==='spacing_override'?'mm':'',
    before:f.old.value,after:f.applied.value,
  }));
}

export function renderRackProposalChanges(changes) {
  if (!changes?.length) return '';
  const value=(v,unit)=>esc(display(v)+(unit&&v!=null&&v!==''?' '+unit:''));
  return `<div class="bundle-table-scroll"><table class="bundle-table" aria-label="Before and after"><thead><tr>
    <th scope="col">Line / bay</th><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>${changes.map(c=>`<tr>
    <td>${esc([c.lineId,c.bayId].filter(Boolean).join(' / ')||'Project')}</td><th scope="row">${esc(c.field)}</th>
    <td>${value(c.before,c.unit)}</td><td>${value(c.after,c.unit)}</td></tr>`).join('')}</tbody></table></div>`;
}
