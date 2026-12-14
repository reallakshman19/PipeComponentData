import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {focusScale,locateDelta,minimumReadableHeight} from '../pipetools/js/svg/dimensionFocus.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const canvas={left:0,right:800,top:0,bottom:500};
test('CF1 visible selection never pans',()=>assert.deepEqual(locateDelta({left:200,right:260,top:400,bottom:420},canvas),{x:0,y:0}));
test('CF2 clipped top left gets minimal pan',()=>assert.deepEqual(locateDelta({left:-15,right:50,top:-8,bottom:10},canvas),{x:15,y:8}));
test('CF3 clipped bottom right gets minimal pan',()=>assert.deepEqual(locateDelta({left:780,right:830,top:490,bottom:510},canvas),{x:-30,y:-10}));
test('CF4 selection and copying do not call reading zoom',()=>{const s=read('pipetools/js/drawingFactSelection.js');assert.match(s,/if\(event.target.closest\('\[data-copy-value\]'\)\)return/);assert.doesNotMatch(s,/focus\(index\)/);});
test('CF5 Locate preserves scale and does not write saved view',()=>{const s=read('pipetools/js/pipespecDetailActions.js'),block=s.slice(s.indexOf('function locateDimension'),s.indexOf('function focusDimension'));assert.doesNotMatch(block,/persistActiveSvgView/);assert.match(read('pipetools/js/svg/dimensionFocus.js'),/return \{label:native,scale:view.scale/);});
test('GF1 Read still zooms and observes scale limit',()=>{assert.equal(focusScale(1,8,16,5),2);assert.equal(focusScale(4,2,16,5),5);});
test('GF2 visible presentation gets a color-only selection',()=>{assert.match(read('pipetools/js/drawingFactSelection.js'),/visibleDrawingLabel\(svg,n,index\).dataset.selectedSpec/);assert.match(read('pipetools/drawingWorkspace.css'),/\[data-selected-spec="true"\]\{fill:#0369a1!important\}/);});

test('whole drawing read uses smallest measured glyph, not largest or average',()=>{assert.equal(minimumReadableHeight([5,8,6,0,NaN]),5);assert.equal(minimumReadableHeight([]),null);assert.equal(focusScale(1,minimumReadableHeight([5,8,6]),12,5),2.4);assert.equal(focusScale(1,4,20,5),5);});
