import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {catalogFacet,filterPipeSpecRows,rowMatchesFilters,rowSizeValue,reconcileCatalogSelection} from '../pipetools/js/pipespecFilters.js';
import {catalogEnd,catalogRating,catalogSchedule,catalogSubtype} from '../pipetools/js/catalogIdentity.js';
import {createInitialPipeSpecState,reducePipeSpecState} from '../pipetools/js/pipespecState.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const index=read('pipetools/data/db-index.json');
const search=expandSearchIndexEntries(read('pipetools/data/search-index.json').entries);
const bySearchId=new Map(search.map(r=>[r.id,r]));
const catalogs=new Map();
const sourceCache=new Map();
// Independent read of original CSV, not the generated OD lookup or projection.
function assertSourceDimension(row,original,key,value){
 const actual=row.dimensions?.[key];
 if(original.componentType!=='REDUCER'||key!=='largeEndOdMm'||value?.value!=null||actual?.value==null){
  assert.deepEqual(actual,value,row.id+' source dimension '+key);return;
 }
 const path=original.source;
 assert.match(path,/^docs\/Pipedata\/Database\/Ftbw\/Reducers[^/]+\.csv$/);
 if(!sourceCache.has(path))sourceCache.set(path,readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>l.split(',').map(c=>c.trim())));
 const rows=sourceCache.get(path),header=rows[1],c=rows[original.sourceRowNumber-1];
 const right=header.findIndex((v,i)=>i>2&&v==='od'&&header[i-2]==='Size'&&header[i-1]==='nb');
 assert.ok(right>2,row.id+' right OD column');assert.ok(c,row.id+' source row');
 assert.equal(c[0],original.largeNps);assert.equal(c[right-2],original.largeNps);
 assert.ok(c[1]);assert.equal(c[1],c[right-1]);
 assert.ok(!/^\d+(?:\.\d+)?$/.test(c[2])||Number(c[2])<=0,row.id+' original OD unavailable');
 assert.match(c[right],/^\d+(?:\.\d+)?$/);assert.ok(Number(c[right])>0);
 assert.deepEqual(actual,{value:Number(c[right]),unit:'mm',basis:'SOURCE_VALUE',sourceColumn:'od [row='+original.largeNps+',right-half]',sourceRowNumber:original.sourceRowNumber,sourceCell:c[right],leftSourceCell:c[2]},row.id+' recovered exact source dimension');
}
for(const family of index.families){
  const raw=[...new Map(family.repositoryPaths.flatMap(p=>read(p).rows).map(r=>[r.id,r])).values()];
  const rows=raw.map(normalizePipeSpecRow);
  catalogs.set(family.family,rows);
  test('all source IDs, subtype and size reachability: '+family.family,()=>{
    assert.equal(rows.length,family.rowCount);
    assert.deepEqual(rows.map(r=>r.id),raw.map(r=>r.id));
    const filters={component:family.family};
    const types=catalogFacet(rows,filters,'subtype');
    for(const type of family.subtypes)assert.ok(types.some(t=>t.value===type),type);
    for(const {value,count} of types){
      assert.ok(count>0);
      assert.equal(filterPipeSpecRows(rows,{...filters,subtype:value}).length,count);
    }
    for(let i=0;i<rows.length;i++){
      const row=rows[i], original=raw[i], compact=bySearchId.get(row.id);
      assert.ok(compact,row.id);
      for(const [key,value] of Object.entries(original.dimensions??{}))assertSourceDimension(row,original,key,value);
      assert.deepEqual(row.weights,original.weights,row.id+' source weights');
      assert.equal(catalogSubtype(compact),catalogSubtype(row),row.id+' subtype parity');
      assert.equal(catalogEnd(compact),catalogEnd(row),row.id+' end parity');
      assert.equal(catalogRating(compact),catalogRating(row),row.id+' rating parity');
      assert.equal(rowSizeValue(compact),rowSizeValue(row),row.id+' size parity');
      const size=rowSizeValue(row);
      if(size && /^\d/.test(size) && !/[^\d+/.x×\s-]/i.test(size)){
        assert.ok(rowMatchesFilters(row,{nps:size}),row.id+' size');
        assert.ok(rowMatchesFilters(compact,{nps:size}),row.id+' compact size');
      }
    }
  });
}
const fittings=catalogs.get('FITTING');
test('CF01 actual BW records and search are reachable; forged ends remain distinct',()=>{
  const filters={component:'FITTING',endType:'BUTTWELD'};
  assert.equal(filterPipeSpecRows(fittings,filters).length,4991);
  assert.equal(filterPipeSpecRows(search,filters).length,4991);
  assert.equal(applySearchToRows('FITTING BW',search).rows.length,4991);
  assert.equal(filterPipeSpecRows(fittings,{endType:'SW'}).length,252);
  assert.equal(filterPipeSpecRows(fittings,{endType:'THREADED'}).length,354);
  assert.equal(catalogFacet(fittings,{},'endType').reduce((n,x)=>n+x.count,0),5597);
  assert.equal(fittings.filter(r=>catalogEnd(r)==null).length,568);
  // Do not infer BW for unrelated standards or override explicit connections.
  assert.equal(catalogEnd({componentType:'FITTING',standard:'ASME B16.11'}),null);
  assert.equal(catalogEnd({componentType:'VALVE',standard:'ASME B16.9'}),null);
  assert.equal(catalogEnd({componentType:'FITTING',standard:'ASME B16.9',endType:'THREADED'}),'THREADED');
});
test('CF02 every reducing tee is selectable by the exact pair and run size',()=>{
  const tees=fittings.filter(r=>r.subtype==='TEE_REDUCING');
  assert.equal(tees.length,2050);
  for(const row of tees){
    const size=rowSizeValue(row);
    assert.ok(rowMatchesFilters(row,{nps:size}),row.id);
    assert.ok(rowMatchesFilters(row,{nps:row.largeNps}),row.id);
    assert.equal(rowMatchesFilters(row,{nps:[row.smallNps,row.largeNps].join('x')}),row.largeNps===row.smallNps);
  }
});
test('CF03 pipe type and unknown reducer records are reachable',()=>{
  const pipes=catalogs.get('PIPE');
  assert.equal(filterPipeSpecRows(pipes,{subtype:'PIPE',materialFamily:'CS'}).length,489);
  assert.equal(filterPipeSpecRows(pipes,{subtype:'PIPE'}).length,1129);
  for(const [materialFamily,count] of [['SS',320],['DSS',160],['SDSS',160]]){
    const filters={component:'PIPE',materialFamily};
    assert.equal(filterPipeSpecRows(pipes,filters).length,count);
    assert.equal(filterPipeSpecRows(search,filters).length,count);
  }
  assert.equal(filterPipeSpecRows(catalogs.get('REDUCER'),{subtype:'UNKNOWN'}).length,6);
});
test('GF01 RF lug remains selectable and incompatible filters reconcile by latest intent',()=>{
  const valves=catalogs.get('VALVE');
  const state=createInitialPipeSpecState({filters:{component:'VALVE',endType:'LUG',facing:'RF'},rows:valves});
  assert.equal(state.filters.facing,'RF');
  assert.equal(filterPipeSpecRows(valves,state.filters).length,35);
  assert.equal(applySearchToRows('BUTTERFLY LUG RF',search).rows.length,35);
  assert.equal(applySearchToRows('BUTTERFLY LUG RTJ',search).rows.length,0);
  const patch=reconcileCatalogSelection(valves,{component:'VALVE',subtype:'GATE',endType:'FLANGED',facing:'RF'},'subtype','BUTTERFLY_LUG');
  assert.equal(patch.subtype,'BUTTERFLY_LUG');
  assert.equal(filterPipeSpecRows(valves,patch).length,35);
  assert.equal(reducePipeSpecState(state,{type:'SET_CATALOG_FILTER',value:patch,rows:valves}).filters.subtype,'BUTTERFLY_LUG');
});
test('GF02 wall schedule and forged pressure rating have disjoint facets',()=>{
  const rated=fittings.filter(r=>catalogRating(r));
  assert.equal(rated.length,606);
  assert.ok(rated.every(r=>catalogSchedule(r)==null));
  assert.equal(catalogFacet(fittings,{},'pressureRating').reduce((n,x)=>n+x.count,0),606);
  assert.equal(catalogFacet(fittings,{},'schedule').reduce((n,x)=>n+x.count,0),5559);
  for(const {value,count} of catalogFacet(fittings,{},'pressureRating'))assert.equal(filterPipeSpecRows(fittings,{pressureRating:value}).length,count);
});
