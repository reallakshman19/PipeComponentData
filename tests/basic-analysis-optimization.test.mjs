import test from 'node:test';
import assert from 'node:assert/strict';
import {advancedVisible,visibleModule,visibleBundleTab,visibleSectionTab,reconcileVisibleNavigation} from '../pipetools/js/settings/analysisVisibility.js';
import {sanitizeSettings} from '../pipetools/js/settings/settingsStore.js';
import {createInitialBundleState} from '../pipetools/js/bundle/bundleState.js';
import {evaluateLoopGeometry} from '../src/engine/rack/loopGeometry.js';
test('visibility is reversible and retains engineering inputs',()=>{
 const settings=sanitizeSettings({});assert.equal(advancedVisible(settings),false);
 const network3d={solverId:'contact-history',contacts:[{id:'x'}]},loop={h:2},sectionDesigner={lines:[{id:'1'}],ui:{centerTab:'structural3d'}};
 const state={settings,activeModule:'3D Stress & Network',network3d,bundleState:{activeSubTab:'project',loop,sharedProjectViews:{simp:true}},sectionDesigner};
 reconcileVisibleNavigation(state);assert.equal(state.activeModule,'2D Bundle Calc');assert.equal(state.bundleState.activeSubTab,'simp');assert.equal(state.sectionDesigner.ui.centerTab,'section');assert.equal(state.network3d,network3d);assert.equal(state.bundleState.loop,loop);assert.equal(state.sectionDesigner.lines,sectionDesigner.lines);assert.equal(state.bundleState.sharedProjectViews.simp,true);
 state.settings=sanitizeSettings({showAdvanced3d:true});assert.equal(visibleModule('3D Stress & Network',state.settings),true);assert.equal(visibleBundleTab('project',state.settings),true);assert.equal(visibleSectionTab('sharedProject',state.settings),true);
});
test('new bundle calculations use configurable static preference',()=>{for(const method of ['auto','physical-flexibility-cases','piping-load-cases']){const b=createInitialBundleState(sanitizeSettings({defaultStaticMethod:method}));assert.equal(b.loop.staticAnalysisMethod,method);assert.equal(b.simpHeader.staticAnalysisMethod,method);assert.equal(b.screening2d.staticAnalysisMethod,method);}});
test('explicit physical and reference loop methods yield matched nominal screening',()=>{const input={anchorFt:100,widthFt:12,heightFt:15,odIn:8.625,wallIn:.322,modulusPsi:28e6,expansionInPer100ft:1.5,allowablePsi:20000};const a=evaluateLoopGeometry({...input,staticAnalysisMethod:'physical-flexibility-cases'}),b=evaluateLoopGeometry({...input,staticAnalysisMethod:'piping-load-cases'});assert.ok(Number.isFinite(a.stressPsi));assert.ok(Number.isFinite(b.stressPsi));assert.ok(Math.abs(a.stressPsi-b.stressPsi)/Math.max(a.stressPsi,b.stressPsi)<.01);});
