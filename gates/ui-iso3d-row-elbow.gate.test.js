import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewedCornerDoc, junctionDoc } from '../tests/iso-fitting-review-fixture.mjs';
import { isoFittingRows } from '../src/iso3d/isoFittingRows.js';
import { openIsoBulkFix } from '../pipetools/js/iso3d/isoBulkFixPanel.js';
import { renderFittingTableActions } from '../pipetools/js/iso3d/isoFittingTableView.js';

const corner=doc=>isoFittingRows(doc).find(r=>r.action==='corner');
function preview(doc) {
  const state={iso3d:{doc}};
  const before=JSON.stringify(doc);
  openIsoBulkFix(state,'topology',corner(doc),'elbows');
  assert.equal(JSON.stringify(state.iso3d.doc),before);
  return state.iso3d.bulkFixDraft;
}

test('corner action keeps Skip and binds the real node even in view mode',()=>{
  const row=corner(reviewedCornerDoc());
  assert.match(renderFittingTableActions(row,true),/>Skip</);
  assert.ok(renderFittingTableActions(row,false).includes('Fit elbow at '+row.id));
});
test('branch rows never advertise corner fitting',()=>{
  const branch=isoFittingRows(junctionDoc()).find(r=>r.type==='BRANCH');
  assert.doesNotMatch(renderFittingTableActions(branch,true),/data-iso-fit-corner/);
});
test('line change needs an explicit choice and leaves the model intact',()=>{
  const doc=reviewedCornerDoc(),draft=preview(doc);
  assert.equal(draft.forms.topology.focusId,corner(doc).id);
  assert.equal(draft.preview.plan.doc,undefined);
  assert.match(draft.preview.plan.skipped[0].detail,/Line No/);
});
test('one selected turn produces one proposed edit, short legs produce none',()=>{
  const doc=reviewedCornerDoc();
  doc.nodes[2].x=0;
  for(const s of doc.segments)s.meta={...s.meta,lineNo:'RUN-A'};
  const plan=preview(doc).preview.plan;
  assert.equal(plan.rows.length,1);
  assert.equal(plan.doc.history.past.length,1);
  assert.equal(corner(plan.doc),undefined);
  doc.nodes[2].y=30;
  const short=preview(doc).preview.plan;
  assert.equal(short.doc,undefined);
  assert.match(short.skipped[0].detail,/takeout/);
});
