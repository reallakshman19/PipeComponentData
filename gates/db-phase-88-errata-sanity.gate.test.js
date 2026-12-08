import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { parseControlValveTable } from '../src/db/controlValveCatalog.js';
import { sanitizeOletNumericValue } from '../src/db/sourceErrata.js';

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('DB Phase 88: zero control valve >2500mm unit double-conversion outliers & <=3 decimal precision', () => {
  for (const file of ['data/normalized/valves-control-expanded.json', 'data/normalized/valves.json']) {
    const data = readJson(file);
    const control = data.rows.filter((r) => r.valveType === 'CONTROL');
    assert.equal(control.length, 90);
    for (const r of control) {
      for (const [k, d] of Object.entries(r.dimensions || {})) {
        if (d?.value != null) {
          const minVal = k.startsWith('sideHandwheel') ? 0 : 1e-6;
          assert.ok(d.value >= minVal && d.value <= 2500, `${r.id} ${k}=${d.value} out of physical bounds`);
          const dec = String(d.value).split('.')[1] || '';
          assert.ok(dec.length <= 3, `${r.id} ${k}=${d.value} has >3 decimal places`);
        }
      }
    }
    const cl600Half = control.find((r) => r.nps === '0+1/2' && r.classRating === '600');
    assert.ok(cl600Half);
    assert.equal(cl600Half.dimensions.faceToFaceRfMm.value, 203.2);
    assert.equal(cl600Half.dimensions.faceToFaceRtjMm.value, 201.613);
    const cl600 = control.find((r) => r.nps === '0+3/4' && r.classRating === '600');
    assert.ok(cl600);
    assert.equal(cl600.dimensions.faceToFaceRfMm.value, 206.375);
    const cl300 = control.find((r) => r.nps === '1' && r.classRating === '300');
    assert.equal(cl300.dimensions.faceToFaceRfMm.value, 193.675);
  }
});

test('DB Phase 88: pipe geometry, thredolet TOL3000, globe negative RTJ & 45Elbow5 errata clean', () => {
  for (const pf of ['data/normalized/pipes.json', 'data/normalized/pipes-expanded.json']) {
    const pipes = readJson(pf);
    for (const r of pipes.rows) {
      if (r.odMm && r.wallMm && r.idMm && r.id !== 'PIPE|NPS22|SCH80S') {
        assert.ok(Math.abs((r.odMm - 2 * r.wallMm) - r.idMm) <= 0.25, `${r.id} OD-2WT!=ID`);
      }
      if (typeof r.momentOfInertiaSource === 'number') {
        assert.ok(r.momentOfInertiaSource >= 0, `${r.id} negative MofI`);
      }
    }
    const p18 = pipes.rows.find((r) => r.id === 'PIPE|NPS0+1/8|SCHSTD');
    assert.equal(p18.wallMm, 1.73);
    assert.equal(p18.idMm, 6.84);
  }

  const thredo = readJson('data/normalized/olets-thredolet.json');
  const tol3 = thredo.rows.find((r) => r.id === 'OLET|THREDOLET|NPS3|3000');
  assert.equal(tol3.dimensions.socketOdMm.value, 104.78);

  const globe = readJson('data/normalized/valves-globe-expanded.json');
  const gHalf = globe.rows.find((r) => r.id === 'VALVE|GLOBE|FLANGED|NPS0+1/2|CL600|RF');
  assert.equal(gHalf.dimensions.rtjAddLengthMm.value, null);
  assert.equal(gHalf.dimensions.rtjAddLengthMm.basis, 'UNAVAILABLE');

  const fittings = readJson('data/normalized/fittings.json');
  const elbow14 = fittings.rows.find((r) => r.id === 'FITTING|ELBOW_45|NPS14|SCH5|METRIC');
  assert.equal(elbow14.dimensions.odMm.value, 356);
  const elbowHalf = fittings.rows.find((r) => r.id === 'FITTING|ELBOW_45|NPS0+1/2|SCH5|METRIC');
  assert.equal(elbowHalf.dimensions.developedLengthMm.value, 12.57);

  const flanges = readJson('data/normalized/flanges.json');
  assert.ok(flanges.rows.every((r) => typeof r.facing === 'string' && r.facing.length >= 2));
});

test('DB Phase 88: negative falsifiers reject double-scaled metric CSV & raw 10478 typo', () => {
  const metricCl600Csv = '2,Control\nControl Valve NB inches,Control Valve NB mm,RF Face to Face,RTJ Face to Face,Height,Diaphram Diameter,Side HW Standout,Side HW Diameter,weight RF/RTJ,weight BW\n1,25,209.55,209.55,584.2,279.4,280.19,170.66,30,25';
  const [autoRow] = parseControlValveTable(metricCl600Csv, { classRating: '600' });
  assert.equal(autoRow.dimensions.faceToFaceRfMm.value, 209.55);
  assert.notEqual(autoRow.dimensions.faceToFaceRfMm.value, 5322.57);

  const [forcedImperialRow] = parseControlValveTable(metricCl600Csv, { classRating: '600', unitSystem: 'IMPERIAL' });
  assert.ok(forcedImperialRow.dimensions.faceToFaceRfMm.value > 5000, 'Negative falsifier confirms explicit IMPERIAL scaling produces >5000mm');

  assert.equal(sanitizeOletNumericValue('THREDOLET', '3', '3000', 'OD 2', 10478), 104.78);
});
