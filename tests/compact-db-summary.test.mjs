import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSpecDockHtml} from '../pipetools/js/valveCanvasPolicy.js';
const valve={componentType:'VALVE',nps:10,dn:250,classRating:1500,facing:'RF',endType:'FLANGED',subtype:'BALL',valveType:'BALL',dimensions:{faceToFaceRfMm:991,faceToFaceRtjMm:1001,buttWeldLengthMm:991},weights:{rfRtjKg:784,buttWeldKg:545}};
test('owner compact DB summary: two lines, no search or filters, active dimensions only',()=>{const h=renderSpecDockHtml(valve);assert.equal((h.match(/class="compact-db-line"/g)||[]).length,2);assert.match(h,/NPS 10/);assert.match(h,/Class 1500/);assert.match(h,/991 mm/);assert.match(h,/784 kg/);assert.doesNotMatch(h,/1001 mm|545 kg|<select|<input|data-spec-browser/);});
test('alternate facing changes selected primary fact without borrowing RF',()=>{const h=renderSpecDockHtml({...valve,facing:'RTJ'});assert.match(h,/1001 mm/);assert.doesNotMatch(h,/991 mm/);});
test('empty source does not invent dimensions or weights',()=>{assert.match(renderSpecDockHtml({componentType:'SUPPORT'}),/No source-backed specs/);assert.equal(renderSpecDockHtml(null),'');});
