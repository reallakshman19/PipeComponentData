import test from 'node:test';
import assert from 'node:assert/strict';
import {specificationRows,overlayPlacement} from '../pipetools/js/svg/specificationOverlay.js';
const m={"shown":[{"path":"a","label":"Mass","value":"0 kg"},{"path":"b","label":"F2F","value":"991 mm","applicability":"ALTERNATIVE"}],"missingActive":[{"path":"c","label":"Height"}],"missing":["endpoint missing"],"warnings":["reference only"],"alternateSourceReview":{"fields":[{"header":"raw","raw":"12","column":1}]}};
test('all facts including zero, alternates, missing and warnings survive',()=>{const r=specificationRows(m);assert.equal(r[0].value,'0 kg');assert.equal(r[1].kind,'alternative');assert.equal(r[2].value,'Unavailable');assert.equal(r.length,6);assert.equal(r.at(-1).kind,'alternative');});
test('right and bottom placement remain outside source sheet',()=>{assert.deepEqual(overlayPlacement([-5,-7,100,50],[60,80],true,4),{x:99,y:-7,viewBox:[-5,-7,164,80]});assert.deepEqual(overlayPlacement([-5,-7,100,50],[120,80],false,4),{x:-5,y:47,viewBox:[-5,-7,120,134]});});
