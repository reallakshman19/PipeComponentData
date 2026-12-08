import assert from 'node:assert/strict';
import test from 'node:test';
import {bundlePipeSection,sortedNpsList,scheduleListForNps,convertInp,convertOut,resolveBundleMaterial} from '../pipetools/js/bundle/bundleMath.js';
import {createInitialBundleState,toggleBundleUnits} from '../pipetools/js/bundle/bundleState.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9*Math.max(1,Math.abs(b)),a+' != '+b);
test('Normalized catalog identity and explicit zero weight survive Bundle selection',()=>{
 const rows=[{id:'PIPE-EXACT',nps:14,schedule:'XTEST',odMm:355.6,wallMm:9.5,weightKgPerM:0}],row={nps:'14',sch:'XTEST'},before=JSON.stringify(rows);
 const a=bundlePipeSection(row,rows);assert.equal(a.sourceId,'PIPE-EXACT');near(a.odMm,355.6);near(a.wallMm,9.5);assert.equal(a.weightKgPerM,0);
 assert.ok(scheduleListForNps('14',rows).includes('XTEST'));assert.ok(sortedNpsList([...rows,{nps:42,schedule:'40'}]).some(k=>Number(k)===42));
 const sel=bundlePipeSection({...row,sectionRef:{nps:14,schedule:'XTEST',id:'SOURCE',odMm:360,wallMm:10}},rows);assert.equal(sel.sourceId,'SOURCE');near(sel.odMm,360);
 assert.equal(bundlePipeSection(row,[...rows,{...rows[0],id:'CONFLICT',wallMm:8}]).odMm,null);assert.equal(JSON.stringify(rows),before);
});
test('SI engineering conversions preserve absent values, zero and physical units',()=>{
 near(convertOut(1,'weight',true),1.48816394357);near(convertOut(convertInp(10,'lenLg',true),'lenLg',true),10);near(convertOut(convertInp(100,'stress',true),'stress',true),100);
 assert.equal(convertInp(null,'temp',true),null);assert.equal(convertOut(null,'force',true),null);assert.equal(convertOut(0,'force',true),0);
});
test('Differential thermal expansion and install temperatures survive unit toggles',()=>{
 near(resolveBundleMaterial({mat:'36% Ni steel (Invar)'},200,70).exp,.1);near(resolveBundleMaterial({mat:'36% Ni steel (Invar)'},200,200).exp,0);
 const initial=createInitialBundleState({bundleUnits:'SI'}),modified={...initial,loop:{...initial.loop,installTemp:35},simpHeader:{...initial.simpHeader,installTemp:30},rackRows:[{...initial.rackRows[0],installTemp:40}]},round=toggleBundleUnits(toggleBundleUnits(modified,'Imperial'),'SI');
 near(round.loop.installTemp,35);near(round.simpHeader.installTemp,30);near(round.rackRows[0].installTemp,40);
 assert.equal(initial.globals.rackAllowableStressPsi,20000);assert.equal(initial.globals.rackMinFrequencyHz,4);
});
