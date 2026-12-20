import { isoBulkTopologyItems } from '../../../src/iso3d/isoBulkTopology.js';
import { ISO_ELBOW_REPAIR_TOLERANCE_MM } from '../../../src/iso3d/isoSourceElbowRepair.js';
import { isoSupportLinkEsc as esc } from './isoSupportFocus.js';

const option = (value,label,selected)=>`<option value="${value}" ${value===selected?'selected':''}>${label}</option>`;
const measure = (key,label,value)=>`<label>${label}<input type="number" name="${key}" data-iso-bulk-field="${key}" value="${esc(value)}"
  min="0" max="500" step="any" inputmode="decimal"></label>`;
const focus = nodeId=>nodeId?`<button type="button" class="iso-mini-btn" data-iso-bulk-focus="${esc(nodeId)}">Show ${esc(nodeId)}</button>`:'';
const choice = (name,message,checked,nodeId)=>`<li><label class="iso-bulk-check">
  <input type="checkbox" name="${esc(name)}" ${checked?'checked':''}><span>${esc(message)}</span></label>${focus(nodeId)}</li>`;

export function renderIsoBulkTopologyFields(iso,data) {
  const audit=isoBulkTopologyItems(iso.doc);
  const values={elbows:ISO_ELBOW_REPAIR_TOLERANCE_MM,...iso.doc.topologyTolerances};
  const sourceRows=audit.sourceRows.map(row=>choice('source:'+row.id,row.message,data['source:'+row.id]??true,row.nodeId));
  const corners=audit.corners.map(row=>choice('corner:'+row.nodeId,row.message,data['corner:'+row.nodeId]??false,row.nodeId));
  const notes=[...audit.warnings,...audit.other.map(issue=>issue.message)];
  return `<div class="iso-form-grid">
    <label>Operation<select name="operation">${option('elbows','Repair selected elbows',data.operation??'elbows')}
      ${option('ends','Connect nearby free ends',data.operation)}</select></label>
    ${measure('elbows','Elbow tolerance (mm)',data.elbows??values.elbows)}
    ${measure('ends','Connection tolerance (mm)',data.ends??values.ends)}
    <label>Radius for proposed elbows<select name="ratioD">${option('1.5','1.5D long radius',data.ratioD??'1.5')}
      ${option('1','1D short radius',data.ratioD)}</select></label>
    </div>
    ${sourceRows.length?`<details class="iso-bulk-group" open data-iso-bulk-detail="source"><summary>Imported elbow warnings (${sourceRows.length})</summary><ul>${sourceRows.join('')}</ul></details>`:''}
    ${corners.length?`<details class="iso-bulk-group" open data-iso-bulk-detail="corners"><summary>Missing elbows (${corners.length})</summary>
      <small>Include corners where a new elbow is intended. The preview lists proposed radii and any conflicts.</small><ul>${corners.join('')}</ul></details>`:''}
    ${!sourceRows.length && !corners.length?'<small>No elbow warnings remain.</small>':''}
    ${notes.length?`<details class="iso-bulk-group" data-iso-bulk-detail="notices"><summary>Other sketch notices (${notes.length})</summary>
      <ul>${notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul>
      ${iso.doc.exchangeRestraintIssues?.length?'<button class="iso-mini-btn" type="button" data-iso-bulk-tab="restraints">Review restraint mappings</button>':''}
      </details>`:''}`;
}
