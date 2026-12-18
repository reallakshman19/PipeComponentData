/** Mobile-first & desktop Playwright E2E review for 3D Iso Draw workbench. */

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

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
    page.on('pageerror', (e) => errors.push(`${width}/${theme}: ${e.message}`));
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

      const selectAddMode = async () => {
        const collapsed = page.locator('[data-iso-range-bar] .iso-range-collapsed [data-iso-toggle-draw]');
        if (await collapsed.isVisible()) await collapsed.click();
        const addMode = page.locator('[data-iso-range-mode="add"][aria-pressed="false"]');
        if (await addMode.isVisible()) await addMode.click();
      };

      // 0. Single-row ribbon + Fail-Closed View Mode check -> unlock dedicated Edit Mode
      assert.equal(await page.locator('[data-iso-strip] .iso-strip-row').count(), 1, 'Expected merged 1-row top strip');
      if (width === 1440) {
        const eb = await bbox(page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]'));
        const cb = await bbox(page.locator('[data-iso-action="clear"]'));
        assert.ok(Math.abs(eb.y - cb.y) < 6, `Desktop top strip must fit on single row (editY=${eb.y}, clearY=${cb.y})`);
      }
      assert.equal(await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('[data-iso-add-leg]').isDisabled(), true, 'Add button must lock in View Mode');
      assert.equal(await page.locator('[data-iso-action="clear"]').isDisabled(), true, 'Clear must lock in View Mode');
      await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').click();
      assert.equal(await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-iso-add-leg]').isDisabled(), false);

      // 1a. Negative 3D range-input validation (0 / negative length must not mutate model)
      await page.locator('[data-iso-range-len]').fill('0');
      await page.locator('[data-iso-add-leg]').click();
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 0);
      assert.match(await page.locator('.iso-banner').textContent(), /Positive|length/i);

      // 1b. Route 3D legs using Range Bar (+X 3000, +Z 2000, +Y 2500) -> auto-carves two 1.5D Elbows (5 segments total)
      for (const [axis, len] of [['+X', '3000'], ['+Z', '2000'], ['+Y', '2500']]) {
        await selectAddMode();
        await page.locator(`[data-iso-axis-lock="${axis}"]`).click();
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
      await page.locator('.iso-canvas-hud [data-iso-zoom="out"]').dblclick();
      assert.equal(await page.locator('[data-iso-support-sheet]').count(), 0);
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 5);
      await page.locator('.iso-canvas-hud [data-iso-action="fit"]').click();

      // 2. Drag the actual active node on touch Chromium, then undo the one edit.
      if (width === 390) {
        await selectAddMode();
        await page.locator('[data-iso-axis-lock="AUTO"]').click();
        await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
        const active = page.locator('#iso3d-svg .iso-node circle[fill="#38bdf8"]');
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
        await page.locator('[data-iso-action="undo"]').click();
        assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), 5);
        await page.locator('.iso-canvas-hud [data-iso-action="fit"]').click();
      }

      // 3. Tap (Mobile) / Left-Click (Desktop) segment S1 -> PipeSpec DB drawer (5-row dial + wheel scroll) -> cascade OD & wall!
      const s1Line = page.locator('#iso3d-svg [data-seg-id="S1"] line').first();
      const s1Box = await bbox(s1Line);
      await page.mouse.click(s1Box.x + s1Box.width / 2, s1Box.y + s1Box.height / 2);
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
      const dialHeights = await page.evaluate(() => ({
        h: document.querySelector('[data-iso-dial="h"]')?.getBoundingClientRect().height || 0,
        e: document.querySelector('[data-iso-dial="left"]')?.getBoundingClientRect().height || 0,
        leftTicks: document.querySelectorAll('[data-iso-dial="left"] .dial-arc-tick').length,
      }));
      assert.ok(dialHeights.h >= 54 && dialHeights.e >= 118, `Expected unclipped dial hosts at ${width}px, got ${JSON.stringify(dialHeights)}`);
      if (width >= 1024) {
        const beforeVal = await page.locator('[data-iso-dial="left"]').getAttribute('data-active-value');
        await page.locator('[data-iso-dial="left"]').dispatchEvent('wheel', { deltaY: 120, deltaX: 0 });
        await page.waitForTimeout(140);
        const afterWheelVal = await page.locator('[data-iso-dial="left"]').getAttribute('data-active-value');
        assert.notEqual(afterWheelVal, beforeVal, 'Wheel scroll over dial should change Schedule/SubType');
        await page.locator('[data-iso-dial="left"]').dispatchEvent('wheel', { deltaY: -120, deltaX: 0 });
        await page.waitForTimeout(140);
      }
      await page.locator('[data-iso-pick-row]').first().waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('[data-iso-pick-row]').first().click();
      const infoAfterSpec = await page.locator('.iso-banner').textContent();
      assert.match(infoAfterSpec, /S1,.*S4/, `Downstream cascade expected across S1..S4+elbows, got: ${ESC(infoAfterSpec)}`);

      // 4. Long-Press (>=450ms Mobile) vs Desktop Right-Click (contextmenu) on S1 -> Process Sheet!
      await page.locator('[data-iso3d-workbench]').scrollIntoViewIfNeeded();
      await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
      const s1HoldBox = await bbox(s1Line);
      if (width >= 1024) {
        await page.mouse.click(s1HoldBox.x + s1HoldBox.width / 2, s1HoldBox.y + s1HoldBox.height / 2, { button: 'right' });
      } else {
        await page.mouse.move(s1HoldBox.x + s1HoldBox.width / 2, s1HoldBox.y + s1HoldBox.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(550);
        await page.mouse.up();
      }
      await page.locator('[data-iso-process-sheet="S1"]').waitFor({ state: 'visible' });
      await page.locator('[data-proc="tOperate"]').fill('350');
      await page.locator('[data-proc="tInstall"]').fill('70');
      await page.locator('[data-proc="internalMPa"]').fill('1.5');
      await page.locator('[data-proc="allowableMPa"]').fill('137.9');
      await page.locator('[data-iso-apply-process]').click();
      const infoAfterProc = await page.locator('.iso-banner').textContent();
      assert.match(infoAfterProc, /S1,.*S4/);

      // 5. Support assignment: Right-Click Node N1 (Desktop) vs Double-Tap N1 (Mobile) -> ANCHOR + Double-Tap/DblClick S4 -> Split + GUIDE
      await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
      const n1Loc = page.locator('#iso3d-svg [data-node-id="N1"] circle');
      const n1Box = await bbox(n1Loc);
      if (width >= 1024) {
        await page.mouse.click(n1Box.x + n1Box.width / 2, n1Box.y + n1Box.height / 2, { button: 'right' });
      } else {
        await page.mouse.dblclick(n1Box.x + n1Box.width / 2, n1Box.y + n1Box.height / 2);
      }
      await page.locator('[data-iso-support-sheet="N1"]').waitFor({ state: 'visible' });
      await page.locator('[data-iso-support-preset="ANCHOR"]').click();
      assert.equal(await page.locator('#iso3d-svg [data-node-support="N1"]').count(), 1);

      await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
      const s4Loc = page.locator('#iso3d-svg [data-seg-id="S4"] line').first();
      const s4Box = await bbox(s4Loc);
      await page.mouse.dblclick(s4Box.x + s4Box.width / 2, s4Box.y + s4Box.height / 2);
      await page.locator('[data-iso-support-sheet]').waitFor({ state: 'visible' });
      assert.match(await page.locator('[data-iso-support-preset="VERTICAL"]').textContent(), /REST/);
      await page.locator('[data-iso-support-preset="GUIDE"]').click();
      assert.equal(await page.locator('#iso3d-svg .iso-support-glyph').count(), 2);

      // 5b. Preserve active right tab (Supports) when clicking geometry S1 on canvas
      const s1CheckBox = await bbox(s1Line);
      await page.mouse.click(s1CheckBox.x + s1CheckBox.width / 2, s1CheckBox.y + s1CheckBox.height / 2);
      assert.equal(await page.locator('[data-iso-support-sheet]').isVisible(), true, 'Clicking canvas geometry must keep active Supports tab open');
      assert.match(await page.locator('[data-iso-open="spec"]').textContent(), /\(S1\)/);

      // 6. Solve isolated -> verify SVG-in-SVG overlay (Hermite path, Legend, Peak callouts, React arrows, Flex scrub, Row-pick) & Desktop Hover/Wheel/Keyboard
      await page.locator('[data-iso-open="solver"]').click();
      assert.equal(await page.locator('[data-iso-solver-select] option[value="simplified-2d"]').isDisabled(), true);
      assert.equal(await page.locator('[data-iso-solver-select] option[value="equipment-loads"]').isDisabled(), true);
      await page.locator('[data-iso-run-solve]').click();
      await page.locator('.iso-result-summary').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('.iso-result-summary', { hasText: 'Modes (Hz):' }).waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('.iso-result-summary', { hasText: 'Wall Check' }).waitFor({ state: 'visible', timeout: 10000 });
      assert.ok((await page.locator('#iso3d-svg svg.iso-svg-world-overlay').count()) === 1);
      assert.ok((await page.locator('#iso3d-svg svg.iso-svg-hud-overlay').count()) === 1);
      const hermiteCount = await page.locator('#iso3d-svg .iso-displaced path.iso-hermite-curve').count();
      assert.ok(hermiteCount >= 4, `Expected >=4 Hermite curved paths, got ${hermiteCount}`);
      const firstPathPts = await page.locator('#iso3d-svg path.iso-hermite-curve').first().getAttribute('d');
      assert.ok((firstPathPts?.match(/L/g) || []).length >= 4, `Expected multi-station Hermite curve, got ${firstPathPts}`);

      await page.locator('[data-iso-overlay="reactions"]').click();
      assert.ok((await page.locator('#iso3d-svg .iso-reaction-vectors line').count()) >= 1);
      await page.locator('[data-iso-cycle-scale]').click();
      assert.match(await page.locator('#iso3d-svg svg.iso-svg-hud-overlay').textContent(), /×5/);
      await page.locator('[data-iso-flex-slider]').fill('50');
      await page.locator('[data-iso-flex-slider]').dispatchEvent('input');
      assert.equal(await page.locator('[data-iso-flex-pct]').textContent(), '50%');

      await page.locator('.iso-warns-details summary', { hasText: 'Segment Stresses' }).click();
      await page.locator('[data-iso-pick-seg="S1"]').click();
      assert.ok((await page.locator('#iso3d-svg .iso-seg.is-selected').count()) === 1);

      // 6b. Heatmap input review modes (Temp, Press, OD, Matl, Wall%, Type, Disp, Stress) & Custom Selection Color
      for (const hm of ['temp', 'pressure', 'od', 'material', 'wall', 'type', 'disp', 'stress']) {
        await page.locator('[data-iso-color-mode]').selectOption(hm);
        assert.equal(await page.locator(`#iso3d-svg [data-iso-legend="${hm}"]`).count(), 1, `Legend missing for heatmap=${hm}`);
      }
      await page.locator('[data-iso-sel-color]').fill('#22d3ee');
      await page.locator('[data-iso-sel-color]').dispatchEvent('input');
      await page.waitForFunction(() => Boolean(document.querySelector('#iso3d-svg .iso-seg.is-selected [stroke="#22d3ee"]')));
      await page.locator('[data-iso-sel-color]').fill('#facc15');
      await page.locator('[data-iso-sel-color]').dispatchEvent('input');

      const exportedSvg = await page.evaluate(() => document.querySelector('#iso3d-svg')?.outerHTML || '');
      assert.match(exportedSvg, /iso-svg-world-overlay/);
      assert.match(exportedSvg, /iso-svg-hud-overlay/);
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
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('[data-iso-solver-panel]').count(), 0);
        await page.locator('[data-iso-open="solver"]').click();
      }
      await page.locator('[data-iso-solver-select]').selectOption('spatial-frame-3d');
      await page.locator('[data-iso-run-solve]').click();
      await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]'));
      assert.doesNotMatch(await page.locator('.iso-kpi-row').textContent(), /Ratio\s*—/);
      await page.locator('[data-iso-solver-select]').selectOption('piping-stress-project');
      await page.locator('[data-iso-run-solve]').click();
      await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]'));
      assert.doesNotMatch(await page.locator('.iso-kpi-row').textContent(), /Ratio\s*—/);

      // 7. Tier 1 Adopted Edit Drawer: resize, preview + commit 5-leg expansion jog, topology audit & XYZ route + undo
      const resizePipe = await bbox(s1Line);
      await page.mouse.click(resizePipe.x+resizePipe.width/2,resizePipe.y+resizePipe.height/2);
      await page.locator('[data-iso-open="edit"]').click();
      await page.locator('[data-iso-edit-drawer]').waitFor({ state: 'visible' });
      const segBefore = await page.locator('#iso3d-svg [data-seg-id]').count();
      await page.locator('[data-iso-resize-len]').fill('3500');
      await page.locator('[data-iso-apply-resize]').click();
      assert.match(await page.locator('.iso-banner').textContent(), /Resized/);
      await page.locator('[data-iso-preview-jog]').click();
      await page.locator('#iso3d-svg .iso-reroute-preview polyline').waitFor({ state: 'attached' });
      await page.locator('[data-iso-commit-jog]').click();
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), segBefore + 4);
      if (width < 960) {
        // Verify Auto-Collapse hid axis/XYZ console on narrow viewports while Edit drawer opened, then re-expand cleanly!
        assert.equal(await page.locator('[data-iso-toggle-draw]').count(), 1);
        await page.locator('[data-iso-toggle-draw]').click();
      } else {
        // Desktop side-by-side keeps Draw Console visible and ANCHOR support glyph clear of bottom canvas edge
        assert.equal(await page.locator('[data-iso-range-len]').isVisible(), true);
        await selectAddMode();
        assert.equal(await page.locator('[data-iso-input-mode="XYZ"]').isVisible(), true);
        const anchorBounds = await page.evaluate(() => {
          const h = document.getElementById('iso3d-canvas-host')?.getBoundingClientRect();
          const a = document.querySelector('#iso3d-svg [data-node-support="N1"]')?.getBoundingClientRect();
          return h && a ? { bottomGap: h.bottom - a.bottom } : null;
        });
        assert.ok(anchorBounds && anchorBounds.bottomGap >= 4, `ANCHOR support clipped at desktop bottom: ${JSON.stringify(anchorBounds)}`);
      }
      await selectAddMode();
      await page.locator('[data-iso-input-mode="XYZ"]').click();
      await page.locator('[data-iso-xyz-input]').fill('3000, 3500, 2000');
      await page.locator('[data-iso-add-xyz]').click();
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), segBefore + 5);
      if (width >= 1024) {
        await page.locator('#iso3d-canvas-host').focus();
        await page.keyboard.press('Control+z');
      } else {
        await page.locator('[data-iso-action="undo"]').click();
      }
      assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(), segBefore + 4);

      await page.screenshot({ path: path.join(out, `iso3d-${width}-${theme}.png`), fullPage: true });
      if (width === 1440) {
        // Verify split -> Valve tool -> Spec stays PIPE-synced without Family mismatch, and Splice Valve switches cleanly
        await page.locator('[data-iso-open="support"]').click();
        await page.locator('[data-iso-apply-split]').click();
        await page.locator('[data-iso-comp="VALVE"]').click();
        await page.locator('[data-iso-open="spec"]').click();
        assert.match(await page.locator('.iso-match-count').textContent(), /PIPE matches/);
        await page.locator('[data-iso-convert-seg="inline"]').click();
        await page.locator('.iso-catalog-chip').first().waitFor({ state: 'visible', timeout: 8000 });
        assert.match(await page.locator('.iso-match-count').textContent(), /VALVE matches/);
        const rightDialTexts = await page.locator('.iso-dial-deck [data-iso-dial="right"] .dial-arc-tick').allTextContents();
        assert.equal(rightDialTexts.some((t) => /[x×]/.test(t)), false, `Expected paired relief sizes merged out of VALVE ALL dial, got ${JSON.stringify(rightDialTexts)}`);
        await page.locator('[data-iso-pick-row]').first().click();
        assert.equal(await page.locator('.iso-banner.is-err').count(), 0);
      }
      if (width === 390) {
        // 8. Full 10-element mobile thumb-only walkthrough (Detents + D-Pad + Stepper + NTS + Node Rail + Grouped Process)
        await page.locator('[data-iso-action="clear"]').click();
        assert.ok(await page.locator('[data-iso-overlay-btn="nts"].is-on').count() === 1, 'Expected NTS ON by default on 390px mobile');
        // S1: +X 2500mm PIPE + Spec 8" + Process P&T & Code Wall
        await page.locator('[data-iso-detent="2500"]').click();
        await page.locator('[data-iso-axis-lock="+X"]').click();
        await page.locator('[data-iso-add-leg]').click();
        await page.locator('[data-iso-quick-open="spec"]').click();
        await page.locator('[data-iso-spec-od]').fill('219.08');
        await page.locator('[data-iso-spec-wt]').fill('8.18');
        await page.locator('[data-iso-spec-sch]').fill('40');
        await page.locator('[data-iso-apply-manual-spec]').click();
        await page.locator('[data-iso-quick-open="process"]').click();
        await page.locator('[data-proc="tOperate"]').fill('350');
        await page.locator('[data-proc="internalMPa"]').fill('1.5');
        await page.locator('[data-proc="allowableMPa"]').fill('137.9');
        await page.locator('[data-iso-proc-sec="wall"]').click();
        await page.locator('[data-proc="corrosionMm"]').fill('1.5');
        await page.locator('[data-proc="millTolerance"]').fill('12.5');
        await page.locator('[data-proc="qualityFactor"]').fill('1');
        await page.locator('[data-proc="weldStrengthFactor"]').fill('1');
        await page.locator('[data-proc="coefficientY"]').fill('0.4');
        await page.locator('[data-iso-apply-process]').click();
        await page.locator('[data-iso-toggle-draw]').click();
        // S2: VALVE +X 400mm (0.4m detent) -> Spec opens pre-filtered to 8"!
        await page.locator('[data-iso-comp="VALVE"]').click();
        await selectAddMode();
        await page.locator('[data-iso-detent="400"]').click();
        await page.locator('[data-iso-add-leg]').click();
        await page.locator('[data-iso-quick-open="spec"]').click();
        await page.locator('[data-iso-pick-row]').first().waitFor({ state: 'visible', timeout: 8000 });
        assert.match(await page.locator('[data-iso-pick-row]').first().textContent(), /8"/);
        await page.locator('[data-iso-pick-row]').first().click();
        await page.locator('[data-iso-toggle-draw]').click();
        // S3 +X 2000, S4 +X 2500, S5 +Z 2000, S6 +Y 2500 (PIPE)
        await page.locator('[data-iso-comp="PIPE"]').click();
        for (const [ax, mm] of [['+X', '2000'], ['+X', '2500'], ['+Z', '2000'], ['+Y', '2500']]) {
          await selectAddMode();
          await page.locator(`[data-iso-axis-lock="${ax}"]`).click();
          await page.locator(`[data-iso-detent="${mm}"]`).click();
          await page.locator('[data-iso-add-leg]').click();
        }
        // Jump via Stepper to Node N4 & branch S7 (+Y 1500), S8 (+Y 400 REDUCER), S9 (+Y 2000 PIPE), S10 (+Z 1500 PIPE)
        await page.locator('[data-iso-step-mode]').click();
        for (let guard = 0; guard < 15; guard++) {
          if ((await page.locator('.iso-stepper-pill').textContent()).includes('N4')) break;
          await page.locator('[data-iso-step-dir="1"]').click();
        }
        await page.locator('[data-iso-branch-node="N4"]').click();
        await selectAddMode();
        await page.locator('[data-iso-axis-lock="+Y"]').click();
        await page.locator('[data-iso-detent="1500"]').click();
        await page.locator('[data-iso-add-leg]').click();
        await page.locator('[data-iso-comp="REDUCER"]').click();
        await selectAddMode();
        await page.locator('[data-iso-detent="400"]').click();
        await page.locator('[data-iso-add-leg]').click();
        await page.locator('[data-iso-quick-open="spec"]').click();
        await page.locator('[data-iso-pick-row]').first().waitFor({ state: 'visible', timeout: 8000 });
        await page.locator('[data-iso-pick-row]', { hasText: '8×4' }).first().click();
        await page.locator('[data-iso-toggle-draw]').click();
        await page.locator('[data-iso-comp="PIPE"]').click();
        await selectAddMode();
        await page.locator('[data-iso-detent="2000"]').click();
        await page.locator('[data-iso-add-leg]').click();
        // Verify S9 opens Spec pre-filtered to 4" after 8x4 Reducer, pick 4" Sch 40, then add S10
        await page.locator('[data-iso-quick-open="spec"]').click();
        await page.locator('[data-iso-pick-row]', { hasText: 'Sch 40' }).filter({ hasText: '4"' }).first().click();
        await page.locator('[data-iso-toggle-draw]').click();
        await selectAddMode();
        await page.locator('[data-iso-axis-lock="+Z"]').click();
        await page.locator('[data-iso-detent="1500"]').click();
        await page.locator('[data-iso-add-leg]').click();
        assert.ok(await page.locator('#iso3d-svg [data-seg-id]').count() >= 12);
        assert.ok(await page.locator('#iso3d-svg .iso-cad-valve').count() >= 1);
        assert.ok(await page.locator('#iso3d-svg .iso-cad-tee, #iso3d-svg .iso-cad-olet').count() >= 1);
        // Verify NTS expanded 400mm Valve S2 to generous touch target (>= 20px rendered length)
        const s2Px = await page.evaluate(() => {
          const l = document.querySelector('#iso3d-svg [data-seg-id="S2"] line');
          return Math.hypot(l.x2.baseVal.value - l.x1.baseVal.value, l.y2.baseVal.value - l.y1.baseVal.value);
        });
        assert.ok(s2Px >= 20, `Expected NTS to keep 400mm Valve S2 >= 20px on 390px phone, got ${s2Px}`);
        // Assign all 5 supports via Node Rail inside Supports drawer
        await page.locator('[data-iso-quick-open="support"]').click();
        const farSupId = await page.locator('[data-iso-sup-node]').last().getAttribute('data-iso-sup-node');
        for (const [nid, pre] of [['N1', 'ANCHOR'], ['N3', 'VERTICAL'], ['N5', 'GUIDE'], ['N7', 'ANCHOR'], [farSupId, 'ANCHOR']]) {
          await page.locator(`[data-iso-sup-node="${nid}"]`).click();
          await page.locator(`[data-iso-support-preset="${pre}"]`).click();
        }
        await page.locator('[data-iso-open="solver"]').click();
        await page.locator('[data-iso-run-solve]').click();
        await page.locator('.iso-result-summary', { hasText: 'Wall Check' }).waitFor({ state: 'visible', timeout: 10000 });
        assert.match(await page.locator('.iso-result-summary').textContent(), /PASSED/);
        await page.screenshot({ path: path.join(out, 'iso3d-390-10seg-thumb.png'), fullPage: true });
      }
      receipts.push({ width, height, theme, kpiText: kpiText.replace(/\s+/g, ' ').trim() });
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
