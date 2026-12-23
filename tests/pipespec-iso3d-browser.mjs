/** Mobile-first & desktop Playwright E2E review for 3D Iso Draw workbench. */

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';
import { confirmIsoRelocation } from './iso-draw-browser-journeys.mjs';

const ESC = (v) => String(v);

async function openIso3dTab(page, origin, width) {
  await page.goto(`${origin}/pipetools/index.html?fresh=1`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-module="3D Iso Draw"]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.querySelectorAll('#table-frame tr[data-row-id]').length > 0);
  const tab = page.locator('[data-module="3D Iso Draw"]');
  if (width < 768 && !(await tab.isVisible()) && (await page.locator('#mobile-module-trigger').isVisible())) {
    await page.locator('#mobile-module-trigger').click();
  }
  await tab.click();
  await page.locator('[data-iso3d-workbench]').waitFor({ state: 'visible' });
  await page.locator('#iso3d-svg').waitFor({ state: 'visible' });
}

export async function runIso3dBrowserReview(browser, origin, out) {
  const errors = [];
  const receipts = [];

  for (const [width, height, theme] of [[390, 844, 'dark'], [320, 844, 'light'], [1440, 900, 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 768 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${width}/${theme}: ${e.stack ?? e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${width}/${theme} console: ${m.text()}`); });

    try {
      await openIso3dTab(page, origin, width);
      if ((await page.locator('html').getAttribute('data-theme')) !== theme) {
        await page.locator('#theme-toggle-btn').click();
        await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
      }

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      assert.equal(overflow, false, `Horizontal overflow at ${width}px (${theme})`);
      const modOrder = await page.locator('#module-tabs .tab-btn').evaluateAll((els) => els.map((e) => e.dataset.module));
      assert.deepEqual(modOrder.slice(0, 5), width <= 768
        ? ['PipeSpec DB', '3D Iso Draw', 'Pipe Span', 'Section Designer', '2D Bundle Calc']
        : ['PipeSpec DB', 'Pipe Span', 'Section Designer', '2D Bundle Calc', '3D Iso Draw']);

      const bbox = async (loc) => {
        for (let i = 0; i < 6; i++) {
          try { await loc.waitFor({ state: 'attached', timeout: 2000 }); const b = await loc.boundingBox(); if (b && b.width + b.height > 0) return b; } catch {}
          await page.waitForTimeout(40);
        }
        return loc.boundingBox();
      };

      const pipeBodyPoint = async id => {
        await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
        const line = page.locator(`#iso3d-svg [data-seg-id="${id}"] line`).first();
        const point = await line.evaluate((el,segmentId)=>{
          for (const fraction of [.5,.45,.55,.4,.6,.35,.65,.25,.75]) {
            const {x,y} = el.getPointAtLength(el.getTotalLength()*fraction).matrixTransform(el.getScreenCTM());
            const hit = document.elementFromPoint(x,y)?.closest('[data-iso-hit]');
            if (hit?.dataset.isoHit==='segment' && hit.dataset.isoHitId===segmentId) return {x,y};
          }
          return null;
        },id);
        assert.ok(point,`${id} has a visible pipe-body hit target at ${width}px`);
        return point;
      };

      const clickPipeBody = async id => {
        const point = await pipeBodyPoint(id);
        await page.mouse.click(point.x,point.y);
      };

      const press = selector=>pressIsoControl(page,selector,width<768);
      const selectAddMode = async () => {
        if (!await page.locator('[data-iso-bottom-hud][data-iso-hud-state="route"]').count()) await press('[data-iso-mode="DRAW"]');
      };
      const more = async () => {
        const toggle=page.locator('[data-iso-hud-more]');
        if (await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
        await page.locator('#iso-hud-more-panel').waitFor();
      };
      const direction = axis => page.locator('[data-iso-route-direction]').selectOption(axis);
      const detent = async mm => { await more(); await page.locator(`[data-iso-detent="${mm}"]`).click(); };

      // 0. Single-row ribbon + Fail-Closed View Mode check -> unlock dedicated Edit Mode
      assert.equal(await page.locator('[data-iso-strip] .iso-strip-row').count(), 1, 'Expected merged 1-row top strip');
      if (width === 1440) {
        const eb = await bbox(page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]'));
        const cb = await bbox(page.locator('[data-iso-action="sample"]'));
        assert.ok(Math.abs(eb.y - cb.y) < 6, `Desktop top strip must fit on single row (editY=${eb.y}, clearY=${cb.y})`);
      }
      assert.equal(await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('[data-iso-add-leg]').count(), 0, 'View Mode offers inspection actions');
      assert.equal(await page.locator('[data-iso-action="clear"]').isDisabled(), true, 'Clear must lock in View Mode');
      await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').click();
      assert.equal(await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-iso-add-leg]').isDisabled(), false);

      // 1a. Negative 3D range-input validation (0 / negative length must not mutate model)
      await page.locator('[data-iso-range-len]').fill('0');
      assert.equal(await page.locator('[data-iso-add-leg]').isDisabled(), true);
      await page.locator('[data-iso-range-len]').press('Enter');
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 0);

      // 1b. Route 3D legs using Range Bar (+X 3000, +Z 2000, +Y 2500) -> auto-carves two 1.5D Elbows (5 segments total)
      for (const [axis, len] of [['+X', '3000'], ['+Z', '2000'], ['+Y', '2500']]) {
        await selectAddMode();
        await direction(axis);
        await page.locator('[data-iso-range-len]').fill(len);
        await page.locator('[data-iso-add-leg]').click();
      }
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 5);
      assert.equal(await page.locator('#iso3d-svg path.iso-elbow-arc').count(), 2);

      // 1b. Readability + HUD isolation negative fixture: SVG viewBox 1:1 -> text >= 11.5px, HUD clicks/dblclicks do not mutate model or open support sheets
      const readStats = await page.evaluate(() => {
        const svg = document.querySelector('#iso3d-svg');
        const r = svg.getBoundingClientRect();
        const vb = svg.viewBox.baseVal;
        const scale = r.width / (vb.width || 1);
        const mins = [...svg.querySelectorAll('text')].map((t) => {
          const fs = parseFloat(getComputedStyle(t).fontSize) || 12;
          return fs * scale;
        });
        return { scale, minActualPx: Math.min(...mins), count: mins.length };
      });
      assert.ok(readStats.count >= 4 && readStats.scale > 0.9, `Expected 1:1 SVG scaling at ${width}px, got ${JSON.stringify(readStats)}`);
      assert.ok(readStats.minActualPx >= 11.5, `SVG label actual px too small at ${width}px: ${readStats.minActualPx}`);
      await page.locator('.iso-view-controls [data-iso-zoom="out"]').dblclick();
      assert.equal(await page.locator('[data-iso-support-sheet]').count(), 0);
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 5);
      await page.locator('.iso-view-controls [data-iso-action="fit"]').click();

      // 2. Drag the explicit extension handle on touch Chromium, then undo the one edit.
      if (width === 390) {
        await selectAddMode();
        await direction('AUTO');
        await more();
        const handleToggle=page.locator('[data-iso-toggle-tool]');
        if (await handleToggle.getAttribute('aria-pressed')!=='true') await handleToggle.click();
        await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
        const active = page.locator('[data-iso-bubble="pipe"]');
        const nodeBox = await bbox(active);
        assert.ok(nodeBox, 'Active node visible on canvas');
        const x = nodeBox.x + nodeBox.width / 2, y = nodeBox.y + nodeBox.height / 2;
        const session = await page.context().newCDPSession(page);
        try {
          await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
          for (let i=1;i<=6;i++) {
            await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+12*i,y:y-7*i}]});
          }
          await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        } finally {
          await session.detach();
        }
        assert.ok(await page.locator('#iso3d-svg [data-seg-id]').count() >= 6);
        await press('[data-iso-action="undo"]');
        assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 5);
        await page.locator('.iso-view-controls [data-iso-action="fit"]').click();
      }

      // 3. Tap (Mobile) / Left-Click (Desktop) segment S1 -> PipeSpec DB drawer (5-row dial + wheel scroll) -> cascade OD & wall!
      await clickPipeBody('S1');
      await page.locator('[data-iso-bubble="length"]').or(page.locator('[data-iso-gesture-editor="length"]')).first().waitFor();
      await more();
      await page.locator('[data-iso-canvas-command="spec"]').click();
      await page.locator('[data-iso-spec-drawer]').waitFor({ state: 'visible' });
      assert.ok((await page.locator('#iso3d-svg .iso-seg.is-selected line[stroke="#facc15"], #iso3d-svg .iso-seg.is-selected path[stroke="#facc15"]').count()) >= 1, 'Selected segment must highlight yellow (#facc15)');
      if (width <= 768) {
        assert.equal(await page.locator('[data-iso-quick-od-dial]').isVisible(), true);
        assert.equal(await page.locator('[data-iso-quick-sch-dial]').isVisible(), true);
        await page.locator('[data-iso-quick-od-dial] [data-dial-value="10"]').click();
        assert.equal(await page.locator('[data-iso-spec-od]').inputValue(), '273.05');
        await page.locator('[data-iso-quick-sch-dial] [data-dial-value="80"]').click();
        assert.equal(await page.locator('[data-iso-spec-sch]').inputValue(), '80');
      } else if (width >= 1024) {
        await page.locator('[data-iso-spec-od]').fill('219.08');
        await page.locator('[data-iso-spec-od]').dispatchEvent('wheel', { deltaY: -120 });
        assert.equal(await page.locator('[data-iso-spec-od]').inputValue(), '273.05');
        await page.locator('[data-iso-spec-sch]').fill('40');
        await page.locator('[data-iso-spec-sch]').dispatchEvent('wheel', { deltaY: -120 });
        assert.equal(await page.locator('[data-iso-spec-sch]').inputValue(), 'XS');
      }
      const sizes = page.locator('[data-iso-catalog-filter="nps"]');
      const schedule = page.locator('[data-iso-catalog-filter="schedule"]');
      assert.equal(await sizes.isVisible(),true);
      assert.ok(await schedule.locator('option').count() > 3,'Pipe schedules remain discoverable');
      await schedule.selectOption('80');
      assert.equal(await schedule.inputValue(),'80');
      await schedule.selectOption('');
      await page.locator('[data-iso-pick-row]').first().waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('[data-iso-pick-row]').first().click();
      const infoAfterSpec = await page.locator('.iso-banner').textContent();
      assert.match(infoAfterSpec, /S1,.*S4/, `Downstream cascade expected across S1..S4+elbows, got: ${ESC(infoAfterSpec)}`);

      // 4. A hold or right-click opens the same context actions for Process.
      await press('[data-iso-mode="PICK"]');
      const s1Point = await pipeBodyPoint('S1');
      if (width >= 1024) {
        await page.mouse.click(s1Point.x, s1Point.y, { button: 'right' });
      } else {
        const touch = await ctx.newCDPSession(page);
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[s1Point]});
        await page.waitForTimeout(550);
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await touch.detach();
      }
      await page.locator('[aria-label="Context actions"] [data-iso-canvas-command="process"]').click();
      await page.locator('[data-iso-process-sheet="S1"]').waitFor({ state: 'visible' });
      await page.locator('[data-iso-proc-sec="pt"]').click();
      await page.locator('[data-proc="tOperate"]').fill('350');
      await page.locator('[data-proc="tInstall"]').fill('70');
      await page.locator('[data-proc="internalMPa"]').fill('1.5');
      await page.locator('[data-proc="coldAllowableMPa"]').fill('137.9');
      await page.locator('[data-proc="hotAllowableMPa"]').fill('137.9');
      await page.locator('[data-proc="caseAllowableSource"]').fill('Browser test fixture');
      await page.locator('[data-iso-proc-sec="wall"]').click();
      await page.locator('[data-proc="allowableMPa"]').fill('137.9');
      await page.locator('[data-iso-apply-process]').click();
      const infoAfterProc = await page.locator('.iso-banner').textContent();
      assert.match(infoAfterProc, /S1,.*S4/);

      // 5. Assign Anchor at N1, then split S4 and attach a Guide to the new node.
      await press('[data-iso-mode="PICK"]');
      await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
      const n1Loc = page.locator('#iso3d-svg [data-node-id="N1"] [data-iso-hit="node"]');
      const n1Box = await bbox(n1Loc);
      if (width >= 1024) {
        await page.mouse.click(n1Box.x + n1Box.width / 2, n1Box.y + n1Box.height / 2, { button: 'right' });
        await page.locator('[aria-label="Context actions"] [data-iso-canvas-command="addSupport"]').click();
      } else {
        for (let i=0;i<2;i++) await page.touchscreen.tap(n1Box.x+n1Box.width/2,n1Box.y+n1Box.height/2);
      }
      const compactSupportDetails = '.iso-compact-support [data-iso-compact-details]';
      if (await page.locator(compactSupportDetails).isVisible()) await press(compactSupportDetails);
      await page.locator('[data-iso-gesture-support-choice]').selectOption('ANCHOR');
      await page.locator('[data-iso-gesture-editor] button[type="submit"]').click();
      assert.equal(await page.locator('#iso3d-svg [data-node-support="N1"]').count(), 1);

      await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
      const s4Loc = page.locator('#iso3d-svg [data-seg-id="S4"] line').first();
      const s4Box = await bbox(s4Loc);
      await page.mouse.dblclick(s4Box.x + s4Box.width / 2, s4Box.y + s4Box.height / 2);
      await page.locator('[data-iso-gesture-editor="split"] [data-iso-gesture-apply]').click();
      await page.locator('[data-iso-open="support"]').click();
      const restPreset = page.getByRole('button', { name: 'Rest', exact: true });
      assert.equal(await restPreset.locator('svg').count(), 1);
      await page.locator('[data-iso-support-preset="GUIDE"]').click();
      assert.equal(await page.locator('#iso3d-svg .iso-support-glyph').count(), 2);

      // 5b. Preserve active right tab (Supports) when clicking geometry S1 on canvas
      await clickPipeBody('S1');
      await page.locator('[data-iso-bubble="length"]').or(page.locator('[data-iso-gesture-editor="length"]')).first().waitFor();
      assert.equal(await page.locator('#iso-inspector-panel [data-iso-support-sheet]').isVisible(), true, 'Clicking canvas geometry must keep active Supports tab open');
      assert.match(await page.locator('[data-iso-open="spec"]').textContent(), /\(S1\)/);

      const color = page.locator('[data-iso-color-mode]');
      const modes = ['stress', 'disp', 'temp', 'temp2', 'pressure', 'material', 'wall'];
      assert.deepEqual(await color.locator('option').evaluateAll(options => options.map(option=>option.value)), modes);
      await color.selectOption('temp');
      await page.locator('[data-iso-legend="temp"]').waitFor();
      if (width < 768) await press('#iso-inspector-panel [data-iso-support-sheet] [data-iso-close-drawer]');
      await press('.iso-view-controls [data-iso-action="fit"]');
      const labelMenu = page.locator('[data-iso-label-menu]');
      assert.deepEqual(await labelMenu.locator('input').evaluateAll(inputs => inputs.map(input=>input.dataset.isoLabelField)),
        ['node','nodeName','section','support','length']);
      await press('[data-iso-label-menu] summary');
      await press('[data-iso-label-field="section"]');
      await press('[data-iso-label-field="support"]');
      assert.equal(await labelMenu.locator('[data-iso-label-field="section"]').isChecked(), true);
      assert.equal(await labelMenu.locator('[data-iso-label-field="support"]').isChecked(), true);
      assert.equal(await labelMenu.locator('[data-iso-label-field="length"]').isChecked(), true);
      await page.locator('#iso3d-svg [data-iso-label-for="S1"]').filter({hasText:/Ø.*wall/}).waitFor({state:'attached'});
      await page.locator('#iso3d-svg [data-iso-label-for^="N"]').filter({hasText:/Anchor|Guide/i}).first().waitFor({state:'attached'});
      assert.equal(await color.inputValue(),'temp');
      await press('[data-iso-label-field="section"]');
      await press('[data-iso-label-field="support"]');
      await press('[data-iso-label-menu] summary');

      // 6. Solve isolated -> verify SVG-in-SVG overlay (Hermite path, Legend, Peak callouts, React arrows, Flex scrub, Row-pick) & Desktop Hover/Wheel/Keyboard
      await color.selectOption('stress');
      await page.locator('[data-iso-open="solver"]').click();
      const modeValues = await page.locator('[data-iso-solver-select] option').evaluateAll(options => options.map(option => option.value));
      assert.deepEqual(modeValues, ['AUTO','ISO_CASES','spatial-frame-3d','gc3d-cantilever']);
      await page.locator('[data-iso-run-solve]').click();
      await page.locator('.iso-result-summary').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('.iso-result-summary', { hasText: 'Modes (Hz):' }).waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('.iso-result-summary', { hasText: /wall check/i }).waitFor({ state: 'visible', timeout: 10000 });
      const editToggle = '[data-iso-strip] [data-iso-toggle-edit-mode]';
      assert.equal(await page.locator(editToggle).getAttribute('aria-pressed'), 'false', 'Solving locks the canvas for editing');
      assert.ok((await page.locator('#iso3d-svg svg.iso-svg-world-overlay').count()) === 1);
      assert.equal(await page.locator('[data-iso-legend="stress"]').count(),1);
      assert.equal(await page.locator('#iso3d-svg .iso-peak-callouts, #iso3d-svg [data-iso-legend]').count(),0);
      const hermiteCount = await page.locator('#iso3d-svg .iso-displaced path.iso-hermite-curve').count();
      assert.ok(hermiteCount >= 4, `Expected >=4 Hermite curved paths, got ${hermiteCount}`);
      const firstPathPts = await page.locator('#iso3d-svg path.iso-hermite-curve').first().getAttribute('d');
      assert.ok((firstPathPts?.match(/L/g) || []).length >= 4, `Expected multi-station Hermite curve, got ${firstPathPts}`);

      const supportVectors=page.locator('#iso3d-svg .iso-reaction-vectors line');
      assert.ok((await supportVectors.count()) >= 1, 'Support-on-steel vectors are visible by default');
      assert.ok((await page.locator('#iso3d-svg [data-iso-result-mode="supportLoad"]').count()) >= 1);
      assert.equal(await page.locator('#iso3d-svg [data-iso-result-mode="reaction"]').count(),0);
      await page.locator('[data-iso-overlay="reactions"]').click();
      assert.equal(await supportVectors.count(),0);
      await page.locator('[data-iso-overlay="reactions"]').click();
      assert.ok((await supportVectors.count()) >= 1);
      await page.locator('[data-iso-cycle-scale]').click();
      assert.match(await page.locator('[data-iso-deflection-scale]').textContent(), /×5/);
      await page.locator('[data-iso-flex-slider]').fill('50');
      await page.locator('[data-iso-flex-slider]').dispatchEvent('input');
      assert.equal(await page.locator('[data-iso-flex-pct]').textContent(), '50%');

      await page.locator('.iso-warns-details summary', { hasText: 'Segment Stresses' }).click();
      await page.locator('[data-iso-pick-seg="S1"]').click();
      assert.ok((await page.locator('#iso3d-svg .iso-seg.is-selected').count()) === 1);

      // 6b. Heatmaps are independent of the labels enabled on the canvas.
      for (const mode of [...modes.slice(1), modes[0]]) {
        await color.selectOption(mode);
        const legend = page.locator(`[data-iso-legend="${mode}"]`);
        await legend.waitFor();
        assert.equal(await legend.count(), 1, `Legend missing for ${mode}`);
        if (mode === 'temp') {
          assert.deepEqual(await legend.locator('span:has(i)').allTextContents(), ['350 °F']);
        }
        if (mode === 'temp2') {
          assert.equal(await legend.locator('span:has(i)').count(), 0, 'Missing OPE2 has no invented temperature band');
          assert.match(await legend.textContent(), /unset/);
        }
      }
      await revealIsoControl(page.locator('[data-iso-sel-color]'),width<768);
      await page.locator('[data-iso-sel-color]').fill('#22d3ee');
      await page.locator('[data-iso-sel-color]').dispatchEvent('input');
      await page.waitForFunction(() => Boolean(document.querySelector('#iso3d-svg .iso-seg.is-selected [stroke="#22d3ee"]')));
      await page.locator('[data-iso-sel-color]').fill('#facc15');
      await page.locator('[data-iso-sel-color]').dispatchEvent('input');

      const exportedSvg = await page.evaluate(() => document.querySelector('#iso3d-svg')?.outerHTML || '');
      assert.match(exportedSvg, /iso-svg-world-overlay/);
      assert.doesNotMatch(exportedSvg, /iso-svg-hud-overlay|iso-peak-callouts/);
      assert.match(exportedSvg, /iso-hermite-curve/);

      const kpiText = await page.locator('.iso-kpi-row').textContent();
      assert.match(kpiText, /mm/);
      assert.match(kpiText, /MPa/);

      if (width >= 1024) {
        // Desktop Hover tooltip, Wheel zoom, Keyboard Ctrl+Z / Escape
        const s1SolvedBox = await bbox(page.locator('#iso3d-svg [data-seg-id="S1"] line').first());
        await page.mouse.move(s1SolvedBox.x + s1SolvedBox.width / 2, s1SolvedBox.y + s1SolvedBox.height / 2);
        await page.locator('[data-iso-hover-tip]').waitFor({ state: 'visible' });
        assert.match(await page.locator('[data-iso-hover-tip]').textContent(), /S1.*MPa/);
        await page.mouse.wheel(0, -180);
        await page.locator('#iso3d-canvas-host').focus();
        if (await page.locator('[data-iso-gesture-editor]').count()) {
          await page.keyboard.press('Escape');
          await page.locator('[data-iso-gesture-editor]').waitFor({state:'detached'});
        }
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#iso3d-svg .iso-seg.is-selected').count(), 0);
        assert.equal(await page.locator('[data-iso-solver-panel]').isVisible(), true);
        await page.getByRole('button', { name: 'Hide right panel' }).click();
        assert.equal(await page.locator('[data-iso-solver-panel]').count(), 0);
        await page.getByRole('button', { name: 'Show right panel' }).click();
        assert.equal(await page.locator('[data-iso-solver-panel]').isVisible(), true);
      }
      await page.locator('[data-iso-solver-select]').selectOption('spatial-frame-3d');
      await page.locator('[data-iso-run-solve]').click();
      await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]'));
      assert.doesNotMatch(await page.locator('.iso-kpi-row').textContent(), /Ratio\s*—/);
      await page.locator('[data-iso-solver-select]').selectOption('ISO_CASES');
      await page.locator('[data-iso-run-solve]').click();
      await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]'));
      await page.locator('[data-iso-result-case]').waitFor({ state:'visible' });
      assert.doesNotMatch(await page.locator('.iso-kpi-row').textContent(), /Ratio\s*—/);

      // 7. Tier 1 Adopted Edit Drawer: resize, preview + commit 5-leg expansion jog, topology audit & XYZ route + undo
      await press(editToggle);
      assert.equal(await page.locator(editToggle).getAttribute('aria-pressed'), 'true');
      const displaced = page.locator('[data-iso-overlay="displaced"].is-on');
      if (await displaced.count()) await displaced.click();
      if (width < 768) await press('[data-iso-solver-panel] [data-iso-close-drawer]');
      await press('.iso-view-controls [data-iso-action="fit"]');
      await clickPipeBody('S1');
      await page.locator('[data-iso-bubble="length"]').or(page.locator('[data-iso-gesture-editor="length"]')).first().waitFor();
      await page.locator('[data-iso-open="edit"]').click();
      await page.locator('[data-iso-edit-drawer]').waitFor({ state: 'visible' });
      const segBefore = await page.locator('#iso3d-svg [data-seg-id]').count();
      await press('[data-iso-open-length]');
      await page.locator('[data-iso-gesture-field="fixedEnd"]').selectOption('start');
      await page.locator('[data-iso-gesture-field="length"]').fill('3500');
      await confirmIsoRelocation(page);
      await press('[data-iso-gesture-apply]');
      assert.match(await page.locator('.iso-banner').textContent(), /Resized/);
      if (width >= 1024) {
        await press('[data-iso-open-jog]');
        await page.locator('#iso3d-svg [data-iso-jog-preview]').waitFor({ state: 'attached' });
        await press('[data-iso-gesture-editor="jog"] [data-iso-gesture-apply]');
      } else {
        await press('[data-iso-preview-jog]');
        await page.locator('#iso3d-svg .iso-reroute-preview polyline').waitFor({ state: 'attached' });
        await press('[data-iso-commit-jog]');
      }
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), segBefore + 4);
      assert.equal(await page.locator('[data-iso-add-leg]').count(), 0, 'Editing the route selects the changed element');
      if (width >= 960) {
        const anchorBounds = await page.evaluate(() => {
          const h = document.getElementById('iso3d-canvas-host')?.getBoundingClientRect();
          const a = document.querySelector('#iso3d-svg [data-node-support="N1"]')?.getBoundingClientRect();
          return h && a ? { bottomGap: h.bottom - a.bottom } : null;
        });
        assert.ok(anchorBounds && anchorBounds.bottomGap >= 4, `ANCHOR support clipped at desktop bottom: ${JSON.stringify(anchorBounds)}`);
      }
      await selectAddMode();
      await more();
      await page.locator('[data-iso-input-mode="XYZ"]').click();
      await page.locator('[data-iso-xyz-input]').fill('3000, 3500, 2000');
      await page.locator('[data-iso-add-xyz]').click();
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), segBefore + 5);
      if (width >= 1024) {
        await page.locator('#iso3d-canvas-host').focus();
        await page.keyboard.press('Control+z');
      } else {
        await press('[data-iso-action="undo"]');
      }
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), segBefore + 4);

      await page.screenshot({ path: path.join(out, `iso3d-${width}-${theme}.png`), fullPage: true });
      if (width === 1440) {
        // Pick the split pipe as the valve host and keep its PipeSpec data until placement starts.
        await page.locator('[data-iso-open="support"]').click();
        const split = page.locator('[data-iso-support-sheet] [data-iso-apply-split]');
        const splitDetails = split.locator('xpath=ancestor::details');
        const segmentCount = page.locator('#iso3d-svg [data-seg-id]');
        const beforeSplit = await segmentCount.count();
        for (let attempt = 0; attempt < 3; attempt++) {
          if ((await splitDetails.getAttribute('open'))===null) await splitDetails.locator('summary').click();
          try {
            await split.click({timeout:2000});
            break;
          } catch (error) {
            if (await segmentCount.count()===beforeSplit+1) break;
            if (attempt===2 || (await splitDetails.getAttribute('open'))!==null) throw error;
          }
        }
        assert.equal(await segmentCount.count(),beforeSplit+1);
        await more();
        await page.locator('[data-iso-step-mode]').click();
        assert.match(await page.locator('.iso-stepper-pill').textContent(),/^S6 · PIPE/);
        await press('[data-iso-comp="VALVE"]');
        await page.locator('[data-iso-open="spec"]').click();
        assert.match(await page.locator('.iso-match-count').textContent(), /\d+ matches/);
        // Give the selected split span a size with a catalogued valve. The tiny original pipe has no matching valve row.
        if ((await page.locator('[data-iso-toggle-cascade]').getAttribute('aria-pressed')) === 'true') await page.locator('[data-iso-toggle-cascade]').click();
        const sizeSet = page.locator('.iso-banner').filter({ hasText: 'Set OD 88.9 × 5.49 mm' });
        const setKnownSize = async () => {
          await page.locator('[data-iso-spec-od]').fill('88.9');
          await page.locator('[data-iso-spec-wt]').fill('5.49');
          await page.locator('[data-iso-apply-manual-spec]').click();
        };
        await setKnownSize();
        try { await sizeSet.waitFor({ timeout:2000 }); }
        catch { await setKnownSize(); await sizeSet.waitFor({ timeout:4000 }); }
        await press('[data-iso-comp="VALVE"]');
        await page.locator('[data-iso-bottom-place]').click();
        await page.locator('[data-iso-placement]').waitFor({ state:'visible' });
        await page.locator('.iso-catalog-chip').first().waitFor({ state: 'visible', timeout: 8000 });
        assert.match(await page.locator('.iso-match-count').textContent(), /\d+ matches/);
        const rightDialTexts = await page.locator('[data-iso-catalog-filter="nps"] option').allTextContents();
        assert.equal(rightDialTexts.some((t) => /[x×]/.test(t)), false, `Expected paired relief sizes merged out of VALVE ALL dial, got ${JSON.stringify(rightDialTexts)}`);
        const valveOption = page.locator('[data-iso-pick-row]').filter({ hasText: / · 3".*F2F[^:]*:\s*[\d.]+\s*mm/s }).first();
        await (await revealIsoControl(valveOption)).click();
        const apply = page.locator('[data-iso-placement-apply]');
        assert.equal(await apply.isEnabled(), true, await page.locator('[data-iso-placement-message]').textContent());
        await apply.click();
        assert.equal(await page.locator('.iso-banner.is-err').count(), 0);
      }
      if (width === 390) {
        // 8. Full 10-element mobile thumb-only walkthrough (Detents + D-Pad + Stepper + NTS + Node Rail + Grouped Process)
        const segments = page.locator('#iso3d-svg [data-seg-id]');
        const priorCount = await segments.count();
        assert.ok(priorCount > 0, 'Expected an existing sketch before Clear');
        for (const decision of ['dismiss', 'accept']) {
          await Promise.all([
            page.waitForEvent('dialog').then(async dialog => {
              const message = dialog.message();
              await dialog[decision]();
              assert.match(message, /Unsaved changes will be discarded/);
            }),
            press('[data-iso-action="clear"]'),
          ]);
          assert.equal(await segments.count(), decision === 'dismiss' ? priorCount : 0);
        }
        const savedDoc = () => page.evaluate(() => JSON.parse(localStorage.getItem('pipetools.session.v1'))?.engineering?.iso3d?.doc);
        assert.ok(await page.locator('[data-iso-overlay-btn="nts"].is-on').count() === 1, 'Expected NTS ON by default on 390px mobile');
        // S1: +X 2500mm PIPE + Spec 8" + Process P&T & Code Wall
        await selectAddMode();
        await more();
        if (await page.locator('[data-iso-input-mode="AXIS"][aria-pressed="false"]').count()) await page.locator('[data-iso-input-mode="AXIS"]').click();
        await detent(2500);
        await direction('+X');
        await page.locator('[data-iso-add-leg]').click();
        await more();
        await page.locator('[data-iso-quick-open="spec"]').click();
        await page.locator('[data-iso-spec-od]').fill('219.08');
        await page.locator('[data-iso-spec-wt]').fill('8.18');
        await page.locator('[data-iso-spec-sch]').fill('40');
        await page.locator('[data-iso-apply-manual-spec]').click();
        await page.locator('.iso-banner', { hasText: /Set OD 219\.08 × 8\.18 mm on S1\b/ }).waitFor();
        await more();
        await page.locator('[data-iso-quick-open="process"]').click();
        await page.locator('[data-iso-proc-sec="pt"]').click();
        await page.locator('[data-proc="tOperate"]').fill('350');
        await page.locator('[data-proc="internalMPa"]').fill('1.5');
        await page.locator('[data-iso-proc-sec="wall"]').click();
        await page.locator('[data-proc="allowableMPa"]').fill('137.9');
        await page.locator('[data-proc="corrosionMm"]').fill('1.5');
        await page.locator('[data-proc="millTolerance"]').fill('12.5');
        await page.locator('[data-proc="qualityFactor"]').fill('1');
        await page.locator('[data-proc="weldStrengthFactor"]').fill('1');
        await page.locator('[data-proc="coefficientY"]').fill('0.4');
        await page.locator('[data-proc="source"]').fill('Browser test fixture');
        await page.locator('[data-iso-apply-process]').click();
        // S2: catalogue valve at the +X endpoint with the inherited 8" size.
        await press('[data-iso-mode="DRAW"]');
        await press('[data-iso-comp="VALVE"]');
        await page.locator('[data-iso-bottom-place]').click();
        const valve = page.locator('[data-iso-pick-row*="|NPS8|"]').first();
        await (await revealIsoControl(valve,true)).tap();
        await page.locator('[data-iso-placement-apply]').click();
        // S3 +X 2000, S4 +X 2500, S5 +Z 2000, S6 +Y 2500 (PIPE)
        await press('[data-iso-mode="DRAW"]');
        for (const [ax, mm] of [['+X', '2000'], ['+X', '2500'], ['+Z', '2000'], ['+Y', '2500']]) {
          await selectAddMode();
          await direction(ax);
          await detent(mm);
          await page.locator('[data-iso-add-leg]').click();
        }
        // Jump via Stepper to Node N4 & branch S7 (+Y 1500), S8 (+Y 400 REDUCER), S9 (+Y 2000 PIPE), S10 (+Z 1500 PIPE)
        await more();
        await page.locator('[data-iso-step-mode]').click();
        for (let guard = 0; guard < 24; guard++) {
          const current = Number((await page.locator('.iso-stepper-pill').textContent()).match(/^N(\d+)\b/)?.[1]);
          assert.ok(Number.isFinite(current));
          if (current === 4) break;
          await page.locator(`[data-iso-step-dir="${current < 4 ? 1 : -1}"]`).click();
        }
        await page.locator('[data-iso-branch-node="N4"]').click();
        await selectAddMode();
        await direction('+Y');
        await detent(1500);
        await page.locator('[data-iso-add-leg]').click();
        await press('[data-iso-mode="DRAW"]');
        await press('[data-iso-comp="REDUCER"]');
        await page.locator('[data-iso-bottom-place]').click();
        const inlet = page.locator('[data-iso-catalog-filter="nps"]');
        await inlet.waitFor();
        assert.equal(await inlet.inputValue(), '8', 'Reducer defaults to the branch pipe inlet size');
        await page.locator('[data-iso-catalog-filter="npsBranch"]').selectOption('4');
        const reducerRowId = 'REDUCER|CONCENTRIC|NPS8|NPS4|SCH40';
        const reducer = page.locator(`[data-iso-pick-row="${reducerRowId}"]`, { hasText: '8×4' });
        await (await revealIsoControl(reducer,true)).tap();
        await press('[data-iso-placement-snap="end"]');
        await press('[data-iso-placement-apply]');
        const placed = (await savedDoc()).segments.find(piece => piece.type === 'REDUCER');
        assert.equal(placed?.meta.catalogRowId, reducerRowId);
        assert.equal(placed.diameter, 219, 'Reducer preserves the PipeSpec inlet OD');
        assert.equal(placed.meta.outletOdMm, 114, 'Reducer preserves the PipeSpec outlet OD');
        assert.equal(placed.meta.outletWallMm, 6.02, 'Reducer carries the NPS 4 Sch 40 outlet wall');
        await press('[data-iso-mode="DRAW"]');
        await selectAddMode();
        await direction('+Y');
        await detent(2000);
        await page.locator('[data-iso-add-leg]').click();
        const downstream = (await savedDoc()).segments.find(piece => piece.startNodeId === placed.endNodeId);
        assert.equal(downstream?.type, 'PIPE');
        assert.equal(downstream.diameter, placed.meta.outletOdMm);
        assert.equal(downstream.thickness, placed.meta.outletWallMm);
        // Verify Spec opens pre-filtered to 4" before assigning Sch 40 to the new pipe.
        await more();
        await page.locator('[data-iso-quick-open="spec"]').click();
        const outlet = page.locator('[data-iso-catalog-filter="nps"]');
        await outlet.waitFor();
        assert.equal(await outlet.inputValue(), '4');
        const pipe = page.locator('[data-iso-pick-row*="|NPS4|"]', { hasText: 'Sch 40' }).first();
        await (await revealIsoControl(pipe,true)).tap();
        await selectAddMode();
        await direction('+Z');
        await detent(1500);
        await page.locator('[data-iso-add-leg]').click();
        assert.ok(await page.locator('#iso3d-svg [data-seg-id]').count() >= 12);
        assert.ok(await page.locator('#iso3d-svg .iso-cad-valve').count() >= 1);
        assert.ok(await page.locator('#iso3d-svg .iso-cad-tee, #iso3d-svg .iso-cad-olet').count() >= 1);
        // Verify NTS expanded 400mm Valve S2 to generous touch target (>= 20px rendered length)
        const s2 = page.locator('#iso3d-svg [data-seg-id="S2"]');
        const s2Px = Number(await s2.locator('.iso-cad-valve > rect').getAttribute('width'));
        assert.equal(await s2.locator('line').count(),0,'Valve symbol never needs a pipe stroke');
        assert.ok(s2Px >= 20, `Expected NTS to keep 400mm Valve S2 >= 20px on 390px phone, got ${s2Px}`);
        // Assign all 5 supports via Node Rail inside Supports drawer
        await more();
        await page.locator('[data-iso-quick-open="support"]').click();
        const farSupId = await page.locator('[data-iso-sup-node] option').last().getAttribute('value');
        for (const [nid, pre] of [['N1', 'ANCHOR'], ['N3', 'VERTICAL'], ['N5', 'GUIDE'], ['N7', 'ANCHOR'], [farSupId, 'ANCHOR']]) {
          await page.locator('[data-iso-sup-node]').selectOption(nid);
          await page.locator(`[data-iso-support-preset="${pre}"]`).click();
        }
        await page.locator('[data-iso-open="solver"]').click();
        await page.locator('[data-iso-run-solve]').click();
        await page.locator('.iso-result-summary', { hasText: /wall check/i }).waitFor({ state: 'visible', timeout: 10000 });
        const pendingResult = page.waitForEvent('download');
        await page.locator('[data-iso-export-results]').click();
        const result = JSON.parse(await readFile(await (await pendingResult).path(), 'utf8'));
        const wall = result.raw.companionChecks.pressure.results;
        assert.equal(wall.members.find(member => member.segmentId === 'S1').status, 'PASSED');
        assert.equal(wall.coverage.applicable, wall.members.length);
        assert.equal(wall.coverage.applicable, wall.coverage.passed + wall.coverage.failed + wall.coverage.unassessed);
        assert.match(await page.locator('[data-iso-wall-coverage] summary').textContent(),new RegExp(`${wall.coverage.passed}/${wall.coverage.applicable} passed`));
        await page.screenshot({ path: path.join(out, 'iso3d-390-10seg-thumb.png'), fullPage: true });
      }
      receipts.push({ width, height, theme, kpiText: kpiText.replace(/\s+/g, ' ').trim() });
    } catch (error) {
      await page.screenshot({path:path.join(out,`iso3d-regression-failure-${width}.png`)}).catch(()=>{});
      throw error;
    } finally {
      if (errors.length) console.error('ISO3D_PAGE_ERRORS:', errors);
      await ctx.close();
    }
  }

  assert.deepEqual(errors, [], 'Unexpected browser/console errors: ' + errors.join('; '));
  await writeFile(path.join(out, 'iso3d-browser-review.json'), JSON.stringify({ receipts, errors }, null, 2));
  console.log('ISO3D_BROWSER_REVIEW', JSON.stringify(receipts));
  return receipts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const siteRoot = path.resolve(root, process.env.PIPESPEC_SITE_ROOT || '.');
  const mount = process.env.PIPESPEC_SITE_ROOT ? '/PipeComponentData' : '';
  const out = process.env.PIPESPEC_TEST_DIR || path.join(root, 'artifacts', 'pipespec-workspace');
  await mkdir(out, { recursive: true });
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css' };
  const fileCache = new Map();
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://localhost');
      let file = path.resolve(siteRoot, '.' + decodeURIComponent(u.pathname.slice(mount.length)));
      if (u.pathname.endsWith('/')) file = path.join(file, 'index.html');
      let bytes = fileCache.get(file);
      if (!bytes) { bytes = await readFile(file); fileCache.set(file, bytes); }
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' });
      res.end(bytes);
    } catch { res.writeHead(404); res.end('Not Found'); }
  });
  server.keepAliveTimeout = 200;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true });
  try {
    await runIso3dBrowserReview(browser, `http://127.0.0.1:${server.address().port}${mount}`, out);
  } finally {
    await browser.close();
    server.close();
  }
}
