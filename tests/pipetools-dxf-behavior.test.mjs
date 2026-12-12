import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dimensionFacts, weightFacts, activeFaceToFaceFact, primaryWeightFact, formatFact } from '../pipetools/js/dimensionDisplay.js';
import { componentPropertyFacts } from '../pipetools/js/componentSpecFacts.js';
import { readPropertyPath, unwrapProperty, propertyTitle } from '../pipetools/js/engineeringProperty.js';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { tablePropertyFact } from '../pipetools/js/pipespecTableView.js';
import { renderPipeSpecInspector } from '../pipetools/js/pipespecInspector.js';
import { buildDimensionCalloutDiagnosticModel } from '../pipetools/js/svg/dimensionCalloutDiagnostics.js';
import { factList, factForSlot } from '../pipetools/js/svg/svgSlotMatcher.js';
import { selectedRowForId } from '../pipetools/js/pipespecState.js';

await import('./pipetools-pipe1-native-cleanup.test.mjs');

const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const manifestPath = path.join(repoRoot, 'pipetools/symbols/dxf/dxf-symbol-manifest.json');
const dxfRoot = path.join(repoRoot, 'pipetools/symbols/dxf');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const symbols = manifest.symbols || [];

test('DXF manifest references real SVG files without executable payloads', async () => {
  assert.equal(manifest.schema, 'pipecomponentdata-dxf-symbol-manifest/v1');
  assert.ok(symbols.length >= 20, 'expected committed DXF-derived symbol set');
  const seen = new Set();
  for (const symbol of symbols) {
    assert.ok(symbol.sourceCode, `missing sourceCode for ${symbol.id}`);
    assert.ok(!seen.has(symbol.sourceCode), `duplicate sourceCode ${symbol.sourceCode}`);
    seen.add(symbol.sourceCode);
    assert.match(symbol.svg, /^symbols\//, `${symbol.sourceCode} must stay under symbols/`);
    const svgPath = path.join(dxfRoot, symbol.svg);
    assert.ok(existsSync(svgPath), `${symbol.sourceCode} SVG missing at ${symbol.svg}`);
    const svgText = await readFile(svgPath, 'utf8');
    assert.match(svgText, /<svg[\s>]/i, `${symbol.sourceCode} is not an SVG payload`);
    assert.doesNotMatch(svgText, /<script[\s>]/i, `${symbol.sourceCode} must not contain scripts`);
  }
});

test('DXF behavior modules no longer import manual anchor infrastructure', async () => {
  const productFiles = [
    'pipetools/js/svg/dimensionCallouts.js',
    'pipetools/js/svg/dxfSymbolEngine.js',
    'pipetools/js/svg/svgSlotBindingStore.js',
    'pipetools/js/svg/svgSlotPopulator.js',
  ];
  for (const relativePath of productFiles) {
    const text = await readFile(path.join(repoRoot, relativePath), 'utf8');
    assert.doesNotMatch(text, /symbolAnchorStore|manual-anchor|PipeToolsSymbolAnchor/, `${relativePath} must not retain manual anchor overlay references`);
  }
  assert.equal(existsSync(path.join(repoRoot, 'pipetools/symbols/dxf/anchors')), false);
});

test('selected row id resolves to the visible row object for SVG preview', () => {
  const rows = [
    { id: 'PIPE_STD_001', nps: '1/2', componentType: 'PIPE' },
    { id: 'PIPE_STD_002', nps: '3/4', componentType: 'PIPE' },
  ];
  assert.equal(selectedRowForId(rows, 'PIPE_STD_002'), rows[1]);
  assert.equal(selectedRowForId(rows, 'MISSING'), null);
  assert.equal(selectedRowForId(rows, null), null);
});

test('Pipe1 ID dimension geometry is tied to the inner circumference', async () => {
  const alignerText = await readFile(path.join(repoRoot, 'pipetools/js/svg/pipe1IdGeometry.js'), 'utf8');
  const engineText = await readFile(path.join(repoRoot, 'pipetools/js/svg/dxfSymbolEngine.js'), 'utf8');
  const slotText = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots/Pipe1.json'), 'utf8');
  assert.match(alignerText, /const CENTER_X = 7295/);
  assert.match(alignerText, /const INNER_RADIUS = 515/);
  assert.match(alignerText, /const LEFT_ID_X = CENTER_X - INNER_RADIUS/);
  assert.match(alignerText, /const RIGHT_ID_X = CENTER_X \+ INNER_RADIUS/);
  assert.match(alignerText, /setLine\(leftExtension, LEFT_ID_X, CENTER_Y, LEFT_ID_X, ID_DIMENSION_Y\)/);
  assert.match(alignerText, /setLine\(rightExtension, RIGHT_ID_X, CENTER_Y, RIGHT_ID_X, ID_DIMENSION_Y\)/);
  assert.match(engineText, /renderSectionDrawing\(row, result\.sourceCode\)/);
  assert.match(slotText, /left inner-circumference arrow corner/);
});

test('R02: all normalized packs retain exact source values, units and unavailable facts', async () => {
  const db=JSON.parse(await readFile(path.join(repoRoot,'pipetools/data/db-index.json'),'utf8'));
  const catalog=[];
  for(const family of db.families){
    const unique=new Map();
    for(const rel of family.repositoryPaths){
      const pack=JSON.parse(await readFile(path.join(repoRoot,rel),'utf8'));
      for(const row of pack.rows)if(!unique.has(row.id))unique.set(row.id,row);
    }
    assert.equal(unique.size,family.rowCount);
    catalog.push(...normalizeRows([...unique.values()]));
  }
  assert.equal(catalog.length,db.families.reduce((sum,family)=>sum+family.rowCount,0));
  assert.ok(catalog.length>=13022,'Previously verified catalog coverage must not shrink');
  let total=0,unavailable=0;
  for(const row of catalog){
    const facts=componentPropertyFacts(row);
    const paths=new Set();
    for(const fact of facts){
      total++;
      assert.ok(!paths.has(fact.path),row.id+' duplicate '+fact.path);
      paths.add(fact.path);
      const raw=readPropertyPath(row,fact.path),value=unwrapProperty(raw);
      if(value==null||value===''){
        unavailable++;assert.equal(fact.available,false);assert.equal(fact.rawValue,null);assert.equal(formatFact(fact),'—');
      }else {
        assert.equal(fact.rawValue,value,row.id+' '+fact.path);
        assert.equal(fact.available,true);
        if(raw?.unit)assert.equal(fact.unit,raw.unit);
      }
      if(/KgPerM$/.test(fact.path))assert.equal(fact.unit,'kg/m',row.id);
      if(/Kg$/.test(fact.path))assert.equal(fact.unit,'kg',row.id);
      if(raw&&typeof raw==='object'&&Object.hasOwn(raw,'sourceRowNumber'))assert.equal(fact.sourceRowNumber,raw.sourceRowNumber);
    }
    for(const fact of [...dimensionFacts(row),...weightFacts(row)])assert.ok(paths.has(fact.path)&&fact.available,row.id+' mapped fact');
    for(const field of ['f2f','weight','od','outerDia','innerDia','flangeOd','height','thickness']){
      const fact=tablePropertyFact(row,field);
      if(fact){assert.equal(fact.rawValue,unwrapProperty(readPropertyPath(row,fact.path)));assert.notEqual(fact.applicability,'ALTERNATIVE');}
    }
  }
  assert.ok(total>50000&&unavailable>0);
  console.log('R02_PROPERTY_RECONCILIATION',JSON.stringify({rows:catalog.length,total,unavailable}));
  const byId=id=>{const row=catalog.find(r=>r.id===id);assert.ok(row,id);return row;};
  const gate=byId('VALVE|GATE|FLANGED|NPS0+1/2|CL300|RF');
  assert.equal(activeFaceToFaceFact(gate).rawValue,140);
  assert.equal(primaryWeightFact(gate).rawValue,6);
  const alternatives=componentPropertyFacts(gate).filter(f=>f.applicability==='ALTERNATIVE');
  assert.deepEqual(alternatives.map(f=>f.rawValue),[151,140,11,5]);
  const gateSlot=JSON.parse(await readFile(path.join(dxfRoot,'slots/Vlfl1.json'),'utf8')).slots['Face to Face'];
  assert.equal(factForSlot(factList(gate),'Face to Face',gateSlot,gate).path,'dimensions.faceToFaceRfMm');
  // Actual flanged row with missing RF and present alternative BW: no borrowing.
  const absent=catalog.find(r=>r.componentType==='VALVE'&&r.endType==='FLANGED'&&r.facing==='RF'&&r.dimensions?.faceToFaceRfMm?.value==null&&(r.dimensions?.buttWeldLengthMm?.value!=null||r.dimensions?.faceToFaceRtjMm?.value!=null));
  assert.ok(absent,'real unavailable-active valve witness');
  assert.equal(activeFaceToFaceFact(absent),null);
  assert.equal(tablePropertyFact(absent,'f2f'),null);
  assert.equal(factForSlot(factList(absent),'Face to Face',gateSlot,absent),null);
  const wafer=byId('VALVE|WAFER_CHECK|WAFER|NPS1+1/2|CL150|NA');
  const waferFacts=componentPropertyFacts(wafer);
  assert.equal(activeFaceToFaceFact(wafer).label,'F2F');
  assert.equal(primaryWeightFact(wafer).rawValue,2);
  for(const [leaf,value] of [['boltLengthMm',127],['boltDiaMm',14],['boltDiaUnc','0+1/2']]){
    const fact=waferFacts.find(f=>f.path==='dimensions.'+leaf);
    assert.equal(fact.rawValue,value);
    assert.ok(renderPipeSpecInspector(wafer).includes('data-fact-path="dimensions.'+leaf+'"'));
  }
  const id=waferFacts.find(f=>f.path==='dimensions.innerDiaMm');
  assert.equal(id.rawValue,48.41875);
  assert.ok(renderPipeSpecInspector(wafer).includes('data-copy-raw="48.41875"'));
  assert.equal(formatFact(waferFacts.find(f=>f.path==='dimensions.boltDiaUnc')),'1/2 in');
  const pipe=byId('PIPE|NPS6|SCH40');
  assert.equal(formatFact(tablePropertyFact(pipe,'weight')),'28.26 kg/m');
  assert.equal(componentPropertyFacts(pipe).find(f=>f.path==='momentOfInertiaSource').unit,'');
  assert.equal(primaryWeightFact(pipe).sourceRowNumber,16);
  const rtj=byId('GASKET|RTJ|NPSR-11|CLRTJ|RTJ');
  assert.equal(tablePropertyFact(rtj,'outerDia'),null);
  assert.equal(componentPropertyFacts(rtj).find(f=>f.path==='dimensions.pitchDiaMm').rawValue,34.14);
  const reducer=catalog.find(r=>r.componentType==='REDUCER'&&r.dimensions?.smallEndOdMm?.value!=null);
  const small=componentPropertyFacts(reducer).find(f=>f.path==='dimensions.smallEndOdMm');
  assert.equal(small.sourceRowNumber,reducer.dimensions.smallEndOdMm.sourceRowNumber);
  assert.ok(propertyTitle(small).includes('CSV row '+small.sourceRowNumber));
  const model=buildDimensionCalloutDiagnosticModel(reducer,{sourceCode:'Ftbw9',family:'REDUCER'},[]);
  assert.equal(model.shown.find(f=>f.path===small.path).rawValue,small.rawValue);
});

test('Pipe1 native cleanup regression suite is committed', async () => {
  assert.ok(existsSync(path.join(repoRoot, 'tests/pipetools-pipe1-native-cleanup.test.mjs')));
});

test('template fallback and slot validators required by CI are committed', async () => {
  const templateText = await readFile(path.join(repoRoot, 'pipetools/js/svg/dimensionCalloutTemplates.js'), 'utf8');
  assert.match(templateText, /const TEMPLATE_FIELDS/);
  assert.match(templateText, /FLANGE/);
  assert.match(templateText, /PIPE/);
  assert.ok(existsSync(path.join(dxfRoot, 'validate-dxf-symbols.mjs')));
  assert.ok(existsSync(path.join(dxfRoot, 'validate-dxf-offsets.mjs')));
  assert.ok(existsSync(path.join(dxfRoot, 'validate-svg-slots.mjs')));
  assert.ok(existsSync(path.join(dxfRoot, 'audit-svg-slot-coverage.mjs')));
  assert.ok(existsSync(path.join(dxfRoot, 'audit-dxf-callout-coverage.mjs')));
});
