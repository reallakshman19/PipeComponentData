import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { filterPipeSpecRows } from '../pipetools/js/pipespecFilters.js';
import { bindIsoCatalogFilters, renderIsoCatalogFilters } from '../pipetools/js/iso3d/isoCatalogFilters.js';
import { defaultIsoCatalogFilters, isoCatalogContext } from '../pipetools/js/iso3d/isoCatalogContext.js';
import { bindIsoGestureSettings, renderIsoGestureSettings } from '../pipetools/js/iso3d/isoGestureSettings.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { assignCatalogRowToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { isoBundleMaterialChoices, resolveMaterialProperties } from '../src/iso3d/solvers/engine/props/materialProps.js';
import { resolveCatalogPipe } from '../src/engine/props/catalogBridge.js';
import { resolveCatalogPipe as resolveIsoCatalogPipe } from '../src/iso3d/solvers/engine/props/catalogBridge.js';

const read = family => normalizeRows(JSON.parse(readFileSync(
  new URL(`../data/normalized/${family}.json`,import.meta.url),'utf8',
)).rows);

test('stainless pipe filters return grades with matching schedule geometry and no borrowed steel weight', () => {
  const pipes=read('pipes'), stainless=read('pipes-stainless'), rows=[...pipes,...stainless];
  const basis=new Map(pipes.map(row=>[row.id,row]));
  assert.equal(stainless.length,640);
  assert.equal(new Set(stainless.map(row=>row.id)).size,640);
  for (const row of stainless) {
    const source=basis.get(row.dimensionRowId);
    assert.ok(source && row.odMm>2*row.wallMm && row.wallMm>0);
    assert.deepEqual([row.nps,row.schedule,row.odMm,row.wallMm],[source.nps,source.schedule,source.odMm,source.wallMm]);
    assert.equal(row.weightKgPerM,null);
    assert.equal(row.dataStatus,'PARTIAL');
    assert.ok(isoBundleMaterialChoices().includes(row.material));
  }
  const filter={component:'PIPE',nps:'12',schedule:'80S'};
  const markup=renderIsoCatalogFilters(rows,filter);
  for (const family of ['CS','SS','DSS','SDSS']) assert.match(markup,new RegExp(`<option value="${family}"`));
  const candidates=filterPipeSpecRows(rows,{...filter,materialFamily:'DSS'});
  assert.deepEqual(candidates.map(row=>row.material),['A790 S31803','A790 S32205']);
  assert.deepEqual([candidates[1].odMm,candidates[1].wallMm],[323.8,12.7]);
  assert.deepEqual(filterPipeSpecRows(rows,{...filter,materialFamily:'DSS',schedule:'80'}),[]);
  assert.deepEqual(filterPipeSpecRows(rows,{...filter,materialFamily:'DSS',nps:'22'}),[]);
  assert.equal(resolveMaterialProperties('A790 S32205',100,70).E_MPa,null);
  assert.ok(resolveMaterialProperties('A312 TP316L',100,70).E_MPa>0);

  const native=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:900});
  const carbon=pipes.find(row=>row.nps==='12' && row.schedule==='STD');
  const base=assignCatalogRowToSegment(native,'S1',carbon).doc;
  assert.ok(base.segments[0].meta.massKgPerM>0);
  const result=assignCatalogRowToSegment(base,'S1',candidates[1]);
  assert.ok(result.ok,result.error);
  const changed=result.doc.segments[0];
  assert.deepEqual([changed.material,changed.diameter,changed.thickness,changed.meta.massKgPerM],['A790 S32205',323.8,12.7,undefined]);
  assert.deepEqual(undoIsoDoc(result.doc).segments,base.segments);
  assert.equal(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc)).segments[0].material,'A790 S32205');
});

test('grade aliases preserve the schedule source and retain independent engineering values', () => {
  const source=read('pipes').find(row=>row.id==='PIPE|NPS16|SCH40S');
  const grade=read('pipes-stainless').find(row=>row.dimensionRowId===source.id && row.material==='A790 S32205');
  for (const resolve of [resolveCatalogPipe,resolveIsoCatalogPipe]) {
    const shared=resolve(16,'40S',{pipeRows:[grade,source]});
    assert.deepEqual(shared.candidateIds,[source.id]);
    assert.deepEqual([shared.sourceId,shared.wallMm,shared.weightKgPerM],[source.id,9.53,source.weightKgPerM]);
    const selected=resolve(16,'40S',{pipeRows:[grade]});
    assert.deepEqual([selected.sourceId,selected.wallMm,selected.weightKgPerM],[grade.id,9.53,null]);
    const independent={...grade,weightKgPerM:100};
    assert.equal(resolve(16,'40S',{pipeRows:[source,independent]}).sourceId,null);
    const conflicting={...grade,wallMm:10.5};
    const rejected=resolve(16,'40S',{pipeRows:[source,conflicting]});
    assert.equal(rejected.dataSource,'AMBIGUOUS_SECTION');
    assert.deepEqual(rejected.candidateIds,[source.id,grade.id]);
  }
});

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
  bindIsoGestureSettings({ querySelector:key=>key==='[data-iso-default-pipe-class]'?select:null, querySelectorAll:()=>[] },state,()=>{});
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
