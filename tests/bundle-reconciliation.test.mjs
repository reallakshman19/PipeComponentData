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

import {solveSimplified} from '../pipetools/js/bundle/bundleMath.js';
import {standaloneEngineeringRecord} from '../pipetools/js/bundle/standaloneEngineeringRecord.js';
import {renderEngineeringOutput} from '../pipetools/js/network3d/engineeringOutput.js';
import {signedReactionCsv} from '../src/engine/frame/staticResults.js';
const standaloneFixture=(start='ANCHOR',end='ANCHOR')=>{const state=createInitialBundleState({bundleUnits:'Imperial'});return {...state,units:'Imperial',simpHeader:{...state.simpHeader,nps:'4',sch:'40',temp:300,installTemp:70,sa:30000,mat:'Carbon Steel',startRestraint:start,endRestraint:end,sectionRef:{id:'explicit-fixture',nps:4,schedule:'40',odMm:114.3,wallMm:6.02},materialProps:{E_psi:200000/.006894757293168,expansionInPer100ft:1.44,warnings:[]}},simpSegments:[{id:'S',axis:'X',len:6.561679790026247}]};};
test('IR D3 C1 standalone exact frame geometry and signed pipe-on-support loads',()=>{const state=standaloneFixture(),solved=solveSimplified(state);assert.ok(solved.valid,solved.error);const record=standaloneEngineeringRecord(state,solved),A=Math.PI/4*(114.3**2-102.26**2),F=200000*A*.0012;assert.equal(record.details.result,solved.frame);assert.equal(record.details.geometry,solved.geometry);near(record.details.geometry.nodes[1].x,2000);const rows=record.output.reactions;assert.equal(rows.length,2);near(rows.find(r=>r.nodeId==='N0').forceN[0],-F);near(rows.find(r=>r.nodeId==='N1').forceN[0],F);assert.match(renderEngineeringOutput(record.output),/data-engineering-export="json"/);assert.match(signedReactionCsv(rows),/"THERMAL","N0"/);});
test('IR D3 C2 standalone free expansion datum is not exported as a physical support',()=>{const state=standaloneFixture('FREE','FREE'),solved=solveSimplified(state);assert.ok(solved.valid,solved.error);const record=standaloneEngineeringRecord(state,solved);assert.ok(record.details.inputs.datumIds.length);assert.equal(record.output.reactions.length,0);});
