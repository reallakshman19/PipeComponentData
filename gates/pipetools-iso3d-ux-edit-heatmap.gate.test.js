import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  ISO_GESTURE_MATRIX,
  assertIsoEditMode,
  canDragDrawNode,
  nextDrawerAfterSelection,
  resolveIsoModeKey,
  resolveSelectionColor,
} from '../src/iso3d/isoEditGuard.js';
import {
  ISO_COLOR_MODES,
  buildIsoOverlayLegend,
  resolveSegmentOverlayInfo,
} from '../src/iso3d/isoOverlayModes.js';
import { stepStandardOd, stepStandardSchedule } from '../pipetools/js/iso3d/isoInputDials.js';
import { createInitialIso3dState, buildSampleZLoopDoc, serializeIso3dSession, restoreIso3dSession } from '../pipetools/js/iso3d/state.js';
import { renderIso3dStripHtml } from '../pipetools/js/iso3d/renderControls.js';
import { isSwipeIgnoredTarget } from '../pipetools/js/mobileStageSwipe.js';

test('Gate: all ISO3D and PipeSpec dial modules obey strict < 200 line budget & core zero-DOM isolation', () => {
  for (const dir of ['src/iso3d', 'pipetools/js/iso3d']) {
    for (const file of readdirSync(new URL('../' + dir, import.meta.url))) {
      if (!file.endsWith('.js')) continue;
      const src = readFileSync(new URL(`../${dir}/${file}`, import.meta.url), 'utf8');
      const lines = src.trimEnd().split(/\r?\n/).length;
      assert.ok(lines < 200, `${dir}/${file} has ${lines} lines (>= 200 limit)`);
      if (dir === 'src/iso3d') {
        assert.ok(!/\b(window\.|document\.|localStorage\b|THREE\.|zustand\b|from\s+['"]three)/.test(src), `${dir}/${file} leaked forbidden browser/DOM/Three global`);
      }
    }
  }
});

test('Gate: dedicated Edit Mode fail-closed guards & Tool x Gesture matrix (positive + negative)', () => {
  const locked = assertIsoEditMode({ editMode: false }, 'resize segment');
  assert.equal(locked.ok, false);
  assert.equal(locked.code, 'EDIT_MODE_REQUIRED');
  assert.equal(assertIsoEditMode({ editMode: true }, 'resize segment').ok, true);

  const hitNode = { kind: 'node', node: { id: 'N4' } };
  const baseDoc = { activeNodeId: 'N4' };
  const handle = { ...hitNode,kind:'extend' };
  assert.equal(canDragDrawNode({ editMode:false, extendNodeId:'N4', doc:baseDoc },handle), false);
  assert.equal(canDragDrawNode({ editMode:true, extendNodeId:'N4', doc:baseDoc },hitNode), false);
  assert.equal(canDragDrawNode({ editMode:true, extendNodeId:'N1', doc:baseDoc },handle), false);
  assert.equal(canDragDrawNode({ editMode:true, extendNodeId:'N4', doc:baseDoc },handle), true);

  assert.equal(resolveIsoModeKey({ editMode: false, toolMode: 'DRAW' }), 'VIEW');
  assert.equal(ISO_GESTURE_MATRIX.VIEW.doubleTapSegment, 'INSPECT_SEGMENT');
  assert.equal(ISO_GESTURE_MATRIX.EDIT_DRAW.dragActiveNode, 'MOVE_NODE');
  assert.equal(ISO_GESTURE_MATRIX.EDIT_DRAW.dragExtendHandle, 'EXTRUDE_AXIS_LEG');
});

test('Gate: right drawer tab preservation & yellow customizable selection highlight', () => {
  assert.equal(nextDrawerAfterSelection({ activeDrawer: 'support', lastDrawerTab: 'spec' }), 'support');
  assert.equal(nextDrawerAfterSelection({ activeDrawer: 'process', lastDrawerTab: 'spec' }), 'process');
  assert.equal(nextDrawerAfterSelection({ activeDrawer: 'edit', lastDrawerTab: 'spec' }), 'edit');
  assert.equal(nextDrawerAfterSelection({ activeDrawer: null, lastDrawerTab: 'solver' }), 'solver');

  assert.equal(resolveSelectionColor({}), '#facc15');
  assert.equal(resolveSelectionColor({ selectionColor: '#22d3ee' }), '#22d3ee');
  // Negative fixture: malformed/injected color falls back to yellow #facc15
  assert.equal(resolveSelectionColor({ selectionColor: 'bad" onerror="x' }), '#facc15');

  const st = createInitialIso3dState();
  st.editMode = true;
  st.selectionColor = '#fb923c';
  st.overlay.colorMode = 'temp';
  const restored = restoreIso3dSession(serializeIso3dSession(st));
  assert.equal(restored.editMode, true);
  assert.equal(restored.selectionColor, '#fb923c');
  assert.equal(restored.overlay.colorMode, 'temp');
});

test('Gate: visible mode, fitting and sketch groups, length and heatmap modes, OD/Sch steppers & PipeSpec swipe block', () => {
  const iso = createInitialIso3dState();
  assert.match(renderIso3dStripHtml(iso), /data-iso-mode="DRAW"[^>]*disabled/, 'Drawing stays locked in View');
  assert.match(renderIso3dStripHtml(iso), /data-iso-comp="VALVE"[^>]*disabled/, 'Fittings stay locked in View');
  iso.editMode=true;
  const stripHtml = renderIso3dStripHtml({...iso,doc:buildSampleZLoopDoc().doc});
  assert.deepEqual(ISO_COLOR_MODES.map(([key])=>key), ['stress','disp','temp','temp2','pressure','material','wall']);
  assert.equal((stripHtml.match(/class="iso-strip-row/g) ?? []).length, 1);
  assert.ok(stripHtml.includes('data-iso-toggle-edit-mode'));
  assert.ok(stripHtml.includes('data-iso-mode="DRAW"'));
  assert.ok(stripHtml.includes('data-iso-mode="SUPPORT"'));
  assert.ok(stripHtml.includes('data-iso-tool-group="sketch"'));
  assert.ok(stripHtml.includes('data-iso-tool-group="fittings"'));
  assert.doesNotMatch(stripHtml, /<details/);
  assert.ok(stripHtml.includes('data-iso-action="clear"'));

  const sample = buildSampleZLoopDoc();
  const unassigned = { id: 'S99', type: 'PIPE', startNodeId: 'N1', endNodeId: 'N2', diameter: 0, thickness: 0, meta: {} };
  for (const [mode] of ISO_COLOR_MODES) {
    const leg = buildIsoOverlayLegend(sample.doc, null, mode, 'Preview');
    if (mode==='temp2') {
      assert.deepEqual(leg.items, []);
      assert.equal(leg.missing, sample.doc.segments.length);
    } else assert.ok(leg.title.length > 0 && leg.items.length > 0, `${mode} legend populated`);
    const info = resolveSegmentOverlayInfo(sample.doc.segments[0], sample.doc, null, mode);
    assert.ok(info.color && info.readout, `${mode} segment info populated`);
  }
  // Negative fixture: unassigned segment flagged grey + missing count incremented
  assert.equal(resolveSegmentOverlayInfo(unassigned, { segments: [unassigned] }, null, 'temp').color, '#64748b');
  assert.equal(resolveSegmentOverlayInfo(unassigned, { segments: [unassigned] }, null, 'wall').assigned, false);
  assert.equal(buildIsoOverlayLegend({ segments: [unassigned] }, null, 'pressure').missing, 1);

  assert.deepEqual(stepStandardOd(219.08, 1), ['10', 273.05]);
  assert.deepEqual(stepStandardOd(219.08, -1), ['6', 168.28]);
  assert.equal(stepStandardSchedule('40', 1), 'XS');
  assert.equal(stepStandardSchedule('40', -1), 'STD');
  assert.equal(isSwipeIgnoredTarget({ closest: (s) => s.includes('#source-svg-panel') }), true);
});
