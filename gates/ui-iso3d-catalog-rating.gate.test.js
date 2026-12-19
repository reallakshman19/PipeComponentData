import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { filterPipeSpecRows } from '../pipetools/js/pipespecFilters.js';
import { bindIsoCatalogFilters, renderIsoCatalogFilters } from '../pipetools/js/iso3d/isoCatalogFilters.js';

const read = family => normalizeRows(JSON.parse(readFileSync(
  new URL(`../data/normalized/${family}.json`,import.meta.url),'utf8',
)).rows);

test('Iso Draw exposes rating alongside size, subtype, schedule and branch when rated rows exist', () => {
  const rows = [
    { id:'scheduled', componentType:'FITTING', subtype:'TEE_REDUCING', nps:'2x1', schedule:'40' },
    { id:'forged', componentType:'FITTING', subtype:'TEE_REDUCING', nps:'2x1', schedule:'3000' },
    { id:'other-size', componentType:'FITTING', subtype:'TEE_REDUCING', nps:'3x2', pressureRating:'3000' },
  ];
  const filters = { component:'FITTING', subtype:'TEE_REDUCING', nps:'2x1', schedule:'40' };
  const markup = renderIsoCatalogFilters(rows,filters);
  for (const key of ['nps','subtype','schedule','npsBranch','pressureRating']) {
    assert.match(markup,new RegExp(`data-iso-catalog-filter="${key}"`));
  }
  assert.match(markup,/>3000<\/option>/);
  assert.doesNotMatch(markup,/SCH 3000/);

  const doc = Object.freeze({ segments:[] });
  const state = { iso3d:{ doc,catalog:{ filters } } };
  let change;
  const select = { value:'3000',dataset:{ isoCatalogFilter:'pressureRating' },addEventListener:(_,listen) => { change=listen; } };
  bindIsoCatalogFilters({ querySelectorAll:() => [select] },state,rows,'TEE',() => {});
  change();
  assert.equal(state.iso3d.doc,doc);
  assert.equal(state.iso3d.catalog.filters.nps,'2x1');
  assert.equal(state.iso3d.catalog.filters.schedule,null);
  assert.deepEqual(filterPipeSpecRows(rows,state.iso3d.catalog.filters).map(r => r.id),['forged']);
});

test('Iso Draw distinguishes source-backed flange class from reducers with no catalogue rating', () => {
  const flanges = renderIsoCatalogFilters(read('flanges'),{ component:'FLANGE', nps:'16', classRating:'150' });
  assert.match(flanges,/<label>Class<select data-iso-catalog-filter="classRating"/);
  assert.match(flanges,/<option value="150" selected>CL 150/);
  assert.doesNotMatch(flanges,/data-iso-catalog-filter="pressureRating"/);

  const reducers = renderIsoCatalogFilters(read('reducers'),{ component:'REDUCER', nps:'16' });
  assert.match(reducers,/data-iso-catalog-filter="schedule"/);
  assert.match(reducers,/data-iso-catalog-filter="npsBranch"/);
  assert.match(reducers,/<label>Rating<select disabled><option>Not listed/);
  assert.doesNotMatch(reducers,/data-iso-catalog-filter="(?:classRating|pressureRating)"/);
});
