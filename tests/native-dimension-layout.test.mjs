import test from 'node:test';
import assert from 'node:assert/strict';
import {permitsGrowth,overlapArea,outsideArea} from '../pipetools/js/svg/nativeDimensionLayout.js';
const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
const host=box(0,0,100,100),base=box(20,20,35,26),neighbor=box(45,20,65,35);
test('growth accepts measured free space without moving the source label',()=>assert.equal(permitsGrowth(base,box(20,17,40,30),[neighbor],host),true));
test('growth rejects a new overlap',()=>assert.equal(permitsGrowth(base,box(20,15,50,32),[neighbor],host),false));
test('growth rejects clipping and shrinking',()=>{assert.equal(permitsGrowth(base,box(-2,18,40,30),[],host),false);assert.equal(permitsGrowth(base,box(20,20,30,25),[],host),false);});
test('overlap and outside area use measured rectangles',()=>{assert.equal(overlapArea(box(0,0,10,10),box(5,5,15,15)),25);assert.equal(outsideArea(box(-2,0,8,10),host),20);});
