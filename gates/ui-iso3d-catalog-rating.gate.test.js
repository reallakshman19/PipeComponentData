import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { filterPipeSpecRows } from '../pipetools/js/pipespecFilters.js';
import { bindIsoCatalogFilters, renderIsoCatalogFilters } from '../pipetools/js/iso3d/isoCatalogFilters.js';
import { defaultIsoCatalogFilters, isoCatalogContext } from '../pipetools/js/iso3d/isoCatalogContext.js';
import { bindIsoGestureSettings, renderIsoGestureSettings } from '../pipetools/js/iso3d/isoGestureSettings.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';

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

test('the drawing default pipe rating persists and leaves the model and solver inputs untouched', () => {
  const iso = createInitialIso3dState();
  const state = { iso3d:iso };
  let change;
  const select = { addEventListener:(_,listener) => { change=listener; },focus() {} };
  bindIsoGestureSettings({ querySelector:key=>key==='[data-iso-default-pipe-class]'?select:null },state,()=>{});
  change({ target:{ value:'600' } });
  assert.equal(state.iso3d.doc,iso.doc);
  assert.equal(state.iso3d.solverConfig,iso.solverConfig);
  const saved = JSON.parse(JSON.stringify(serializeIso3dSession(state.iso3d)));
  assert.equal(restoreIso3dSession(saved).defaultPipeClass,'600');
  assert.match(renderIsoGestureSettings(state.iso3d),/<option value="600" selected>Class 600/);
  assert.equal(restoreIso3dSession({ ...saved,defaultPipeClass:'Sch 80' }).defaultPipeClass,'');
  assert.equal(restoreIso3dSession({ ...saved,defaultPipeClass:undefined }).defaultPipeClass,'');
  const flange = { id:'S1',type:'FLANGE',diameter:273.05 };
  assert.notEqual(isoCatalogContext(iso,flange).key,isoCatalogContext(state.iso3d,flange).key);
});

test('flange and valve picks inherit the drawing Class without falling through to a different rating', () => {
  const sizeSource = { diameter:273.05 };
  const pipeRows = [{ odMm:273.05,nps:'10' }];
  const preferences = { FLANGE:{ classRating:'300' },VALVE:{ classRating:'150' } };
  const rows = { FLANGE:read('flanges'),VALVE:read('valves') };
  for (const family of ['FLANGE','VALVE']) {
    const context = { type:family,sizeSource,defaultPipeClass:'600' };
    const select = ctx => defaultIsoCatalogFilters(ctx,preferences,family,rows[family],pipeRows);
    const filters = select(context);
    assert.deepEqual(filters,{ component:family,nps:'10',classRating:'600' });
    const matches = filterPipeSpecRows(rows[family],filters);
    assert.ok(matches.length);
    assert.ok(matches.every(row=>row.classRating==='600'));
    assert.equal(select({ ...context,sizeSource:{ ...sizeSource,meta:{ rating:'Class 300' } } }).classRating,'300');
    assert.equal(select({ ...context,valveFace:{ rating:'900' } }).classRating,'900');
  }
  const noMatch = defaultIsoCatalogFilters({ type:'VALVE',sizeSource,defaultPipeClass:'400' },preferences,'VALVE',rows.VALVE,pipeRows);
  assert.equal(noMatch.classRating,'400');
  assert.deepEqual(filterPipeSpecRows(rows.VALVE,noMatch),[]);
  assert.match(renderIsoCatalogFilters(rows.VALVE,noMatch),/<option value="400" selected>CL 400/);
  const pipe = defaultIsoCatalogFilters({ type:'PIPE',sizeSource,defaultPipeClass:'600' },preferences,'PIPE',[],pipeRows);
  assert.deepEqual(pipe,{ component:'PIPE',nps:'10' });
});
