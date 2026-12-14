import test from 'node:test';
import assert from 'node:assert/strict';
import {permitsGrowth,overlapArea,outsideArea,measuredFontGrowth} from '../pipetools/js/svg/nativeDimensionLayout.js';
const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
const host=box(0,0,100,100),base=box(20,20,35,26),neighbor=box(45,20,65,35);
test('growth accepts measured free space without moving the source label',()=>assert.equal(permitsGrowth(base,box(20,17,40,30),[neighbor],host),true));
test('growth rejects a new overlap',()=>assert.equal(permitsGrowth(base,box(20,15,50,32),[neighbor],host),false));
test('growth rejects clipping and shrinking',()=>{assert.equal(permitsGrowth(base,box(-2,18,40,30),[],host),false);assert.equal(permitsGrowth(base,box(20,20,30,25),[],host),false);});
test('overlap and outside area use measured rectangles',()=>{assert.equal(overlapArea(box(0,0,10,10),box(5,5,15,15)),25);assert.equal(outsideArea(box(-2,0,8,10),host),20);});

// Rasterized heights from a prior real mobile matrix included 11/12 px against a 13 px target.
// This deterministic numerical regression isolates the quantization behavior from browser scheduling.
test('measured font search crosses a one-pixel plateau without discarding safe growth',()=>{
 const original=box(20,20,35,31);
 const measure=font=>box(20,20,20+font*1.36,20+Math.floor(font*.92));
 const result=measuredFontGrowth(12,original,13,[],host,measure);
 assert.ok(result>12);assert.ok(measure(result).height>=13);
});
test('measured font search preserves best safe size when target is obstructed',()=>{
 const original=box(20,20,35,31),obstacle=box(38,20,60,40);
 const measure=font=>box(20,20,20+font*1.25,20+Math.floor(font*.92));
 const result=measuredFontGrowth(12,original,20,[obstacle],host,measure);
 assert.equal(overlapArea(measure(result),obstacle),0);
 assert.ok(measure(result).height>=original.height);
});

import {sharedFontSearch} from '../pipetools/js/svg/sharedDimensionTypography.js';
test('shared font uses requested size when all labels fit',()=>assert.equal(sharedFontSearch(16,()=>true),16));
test('shared font reduces all labels to one feasible size, not independent optima',()=>{const v=sharedFontSearch(20,n=>n<=12);assert.ok(v<=12&&v>11.9);});
test('shared font search reports unavailable instead of inventing a safe fit',()=>assert.equal(sharedFontSearch(16,()=>false),null));
