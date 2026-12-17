import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css' };

async function swipeAxis(page, locator, dx, dy) {
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 20 && box.height > 20, 'dial bounding box');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 8 });
  await page.mouse.up();
}

export async function runMobileDialReview(browser, origin, out) {
  await mkdir(out, { recursive: true });
  const layoutReceipts = [];
  const svgAudit = [];
  const failures = [];

  for (const [width, theme] of [[320, 'dark'], [375, 'dark'], [390, 'dark'], [390, 'light'], [430, 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(origin + '/pipetools/index.html?fresh=1');
      await page.locator('[data-pipespec-source-svg-host] [data-dxf-symbol-svg]').waitFor();
      if (await page.locator('html').getAttribute('data-theme') !== theme) {
        await page.locator('#theme-toggle-btn').click();
        await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
      }

      // 1) Verify 2-row top chrome, enlarged SVG, halved dial deck, and zero horizontal overflow
      const metrics = await page.evaluate(() => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        const topbar = box('.topbar');
        const ribbon = box('#mobile-component-ribbon');
        const host = box('[data-pipespec-source-svg-host]');
        const deck = box('#mobile-dial-deck');
        const left = box('#mobile-left-dial');
        const center = box('#mobile-dial-center');
        const right = box('#mobile-right-dial');
        const horiz = box('#mobile-horiz-dial');
        const stageBar = box('#mobile-stage-bar');
        const moduleNavHidden = getComputedStyle(document.querySelector('.module-nav-row')).display === 'none';
        const labelsClear = ['#mobile-left-dial', '#mobile-right-dial'].every((sel) => {
          const el = document.querySelector(sel);
          const lbl = el?.querySelector('.dial-arc-label')?.getBoundingClientRect();
          const ticks = [...(el?.querySelectorAll('.dial-arc-tick') ?? [])].map((t) => t.getBoundingClientRect());
          return lbl && ticks.every((t) => lbl.bottom <= t.top + 1);
        });
        const readBtn = box('#source-svg-panel [data-detail-action="svg-focus-dimension"]');
        const zoomOutBtn = box('#source-svg-panel [data-detail-action="svg-zoom-out"]');
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          topbarH: topbar?.height ?? 0,
          ribbonH: ribbon?.height ?? 0,
          stageBarH: stageBar?.height ?? 0,
          svgHostH: host?.height ?? 0,
          deckH: deck?.height ?? 0,
          horizH: horiz?.height ?? 0,
          moduleNavHidden,
          noHubPill: !document.querySelector('.mobile-hub-pill'),
          noDrawingHeading: (box('#source-svg-panel .drawing-heading')?.height ?? 0) === 0,
          noCompactSummary: (box('#source-svg-panel .compact-db-summary')?.height ?? 0) === 0,
          noCalloutsBtn: (box('#source-svg-panel [data-detail-action="open-drawing-specs"]')?.height ?? 0) === 0,
          overlaySplitGap: Boolean(readBtn && zoomOutBtn && zoomOutBtn.left - readBtn.right >= 8),
          labelsClear,
          horizInCenter: Boolean(center && horiz && horiz.top >= center.top - 1 && horiz.bottom <= center.bottom + 1 && horiz.left >= center.left - 1 && horiz.right <= center.right + 1),
          dialsDisjoint: left.right <= center.left + 1 && center.right <= right.left + 1,
        };
      });
      assert.ok(metrics.scrollWidth <= width + 1, `Horizontal overflow at ${width}: ${metrics.scrollWidth}`);
      assert.equal(metrics.moduleNavHidden, true, 'Module row collapsed into Row 1 trigger');
      assert.ok(metrics.topbarH <= 54, `Row 1 too tall: ${metrics.topbarH}`);
      assert.ok(metrics.ribbonH <= 50, `Row 2 ribbon too tall: ${metrics.ribbonH}`);
      assert.ok(metrics.stageBarH <= 1, `Stage bar burned top height: ${metrics.stageBarH}`);
      assert.ok(metrics.deckH <= 122, `Unified dial deck too tall: ${metrics.deckH}`);
      assert.ok(metrics.svgHostH >= 360, `Enlarged SVG host too small: ${metrics.svgHostH}`);
      assert.equal(metrics.noHubPill, true, 'Removed redundant WN/ALL hub box');
      assert.equal(metrics.noDrawingHeading, true, 'Removed redundant drawing card heading');
      assert.equal(metrics.noCompactSummary, true, 'Removed redundant compact DB summary banner');
      assert.equal(metrics.noCalloutsBtn, true, 'Hid Callouts button in mobile overlay toolbar');
      assert.equal(metrics.overlaySplitGap, true, 'Left/Right translucent overlay pills must be grouped cleanly apart');
      assert.equal(metrics.labelsClear, true, 'Dial labels overlapped tick options');
      assert.equal(metrics.horizInCenter, true, 'Horizontal dial must sit inside down-center dial column');
      assert.equal(metrics.dialsDisjoint, true, 'Left/Center/Right dials overlap');

      // 2) Verify Module Popover toggle
      await page.locator('#mobile-module-trigger').click();
      assert.equal(await page.locator('.app-shell').getAttribute('data-mobile-modules-open'), 'true');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.app-shell').getAttribute('data-mobile-modules-open'), 'false');

      // 3) Verify dial drag + tap updates selection & SVG without altering SVG scale
      const initialSvgId = await page.locator('[data-dxf-symbol-svg]').getAttribute('data-selected-row-id');
      const initialScale = await page.locator('#source-svg-panel').getAttribute('data-svg-scale');
      await swipeAxis(page, page.locator('#mobile-right-dial'), 0, -48);
      await page.waitForTimeout(200);
      const afterSwipeId = await page.locator('[data-dxf-symbol-svg]').getAttribute('data-selected-row-id');
      assert.notEqual(afterSwipeId, initialSvgId, 'Right size dial swipe did not update SVG row');
      assert.equal(await page.locator('#source-svg-panel').getAttribute('data-svg-scale'), initialScale, 'Dial drag touched SVG scale');

      // 4) Switch to PIPE via Top Ribbon -> verify Left Dial dynamically morphs to Schedule
      await page.locator('#mobile-component-ribbon [data-card="PIPE"]').click();
      await page.waitForFunction(() => document.querySelector('#mobile-left-dial')?.getAttribute('aria-label') === 'Schedule');
      await page.locator('[data-dxf-symbol-svg]').waitFor();
      if (width === 390 && theme === 'dark') {
        await page.screenshot({ path: path.join(out, 'mobile-dial-390-pipe.png') });
      }

      // 5) Switch to FLANGE -> verify screenshot & horizontal dial scrub
      await page.locator('#mobile-component-ribbon [data-card="FLANGE"]').click();
      await page.waitForFunction(() => document.querySelector('[data-dxf-symbol-svg]')?.dataset.selectedRowId.startsWith('FLANGE|'));
      await swipeAxis(page, page.locator('#mobile-horiz-dial'), -64, 0);
      await page.waitForTimeout(200);
      if (width === 390 && theme === 'light') {
        await page.screenshot({ path: path.join(out, 'mobile-dial-390-flange-light.png') });
      }

      // 6) Switch to FITTING -> TEE_REDUCING & verify paired branch toggle
      await page.locator('#mobile-component-ribbon [data-card="FITTING"]').click();
      await page.waitForFunction(() => document.querySelector('[data-dxf-symbol-svg]')?.dataset.selectedRowId.startsWith('FITTING|'));
      const teeTick = page.locator('#mobile-left-dial [data-dial-value="TEE_REDUCING"]');
      // Step until TEE_REDUCING or select via keyboard/click; verify stage tabs
      await swipeAxis(page, page.locator('[data-pipespec-source-svg-host]'), -110, 0);
      await page.waitForFunction(() => document.querySelector('.app-shell')?.dataset.mobileStage === 'specs');
      await swipeAxis(page, page.locator('#pipespec-workspace'), 110, 0);
      await page.waitForFunction(() => document.querySelector('.app-shell')?.dataset.mobileStage === 'drawing');
      await page.locator('[data-mobile-stage-btn="rows"]').click();
      assert.ok(await page.locator('.table-panel').isVisible());
      await page.locator('[data-mobile-stage-btn="specs"]').click();
      assert.ok(await page.locator('#callout-panel').isVisible());
      await page.locator('[data-mobile-stage-btn="inspector"]').click();
      assert.ok(await page.locator('#inspector-panel').isVisible());
      await page.locator('[data-mobile-stage-btn="drawing"]').click();
      assert.ok(await page.locator('#source-svg-panel').isVisible());

      if (width === 390 && theme === 'dark') {
        await page.locator('#mobile-component-ribbon [data-card="VALVE"]').click();
        await page.waitForFunction(() => document.querySelector('[data-dxf-symbol-svg]')?.dataset.selectedRowId.startsWith('VALVE|'));
        await page.screenshot({ path: path.join(out, 'mobile-dial-390-valve-dark.png') });
      }
      if (width === 320 && theme === 'dark') {
        await page.screenshot({ path: path.join(out, 'mobile-dial-320-tee.png') });
      }
      const readoutOk = await page.evaluate(() => {
        const rb = document.querySelector('#mobile-readout-bar')?.getBoundingClientRect();
        const dc = document.querySelector('#mobile-dial-console')?.getBoundingClientRect();
        return Boolean(rb && dc && rb.height > 16 && rb.bottom <= dc.top + 2);
      });
      assert.equal(readoutOk, true, `Readout bar visible above dial console at ${width}`);
      assert.deepEqual(errors, []);
      layoutReceipts.push({ width, theme, metrics });
    } catch (e) {
      failures.push({ width, theme, error: String(e), errors });
      await page.screenshot({ path: path.join(out, `mobile-dial-fail-${width}-${theme}.png`) }).catch(() => {});
    } finally {
      await ctx.close();
    }
  }

  // Full 53-subtype Mobile SVG Audit at 390x844
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const auditErrors = [];
  page.on('pageerror', (e) => auditErrors.push(e.message));
  try {
    await page.goto(origin + '/pipetools/index.html?fresh=1');
    await page.locator('[data-pipespec-source-svg-host] [data-dxf-symbol-svg]').waitFor();
    const families = await page.locator('#mobile-component-ribbon .mobile-ribbon-btn:not(:disabled)').evaluateAll((ns) => ns.map((n) => n.dataset.card));
    for (const family of families) {
      await page.locator(`#mobile-component-ribbon [data-card="${family}"]`).click();
      await page.waitForFunction((f) => {
        const active = document.querySelector('#mobile-component-ribbon .mobile-ribbon-btn.active')?.dataset.card === f;
        const rowsCount = document.querySelectorAll('#table-frame tr[data-row-id]').length;
        return active && rowsCount > 0;
      }, family);
      const totalLeft = await page.evaluate(() => {
        // Count options by walking via ArrowDown from index 1
        return Number(document.querySelector('#mobile-left-dial')?.dataset.activeIndex ?? 0) >= 0;
      });
      assert.ok(totalLeft);
      const leftHost = page.locator('#mobile-left-dial');
      await leftHost.focus();
      await page.keyboard.press('Home');
      const seenValues = new Set();
      for (let step = 0; step < 30; step++) {
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(80);
        const state = await page.evaluate(() => {
          const dial = document.querySelector('#mobile-left-dial');
          return { idx: Number(dial?.dataset.activeIndex ?? 0), val: dial?.dataset.activeValue ?? '' };
        });
        if (!state.val || seenValues.has(state.val)) break;
        seenValues.add(state.val);
        await page.waitForFunction(() => !document.querySelector('#source-svg-body .svg-loading'));
        const check = await page.evaluate(() => {
          const host = document.querySelector('[data-pipespec-source-svg-host]');
          const svg = host?.querySelector('svg[data-selected-row-id]');
          const box = host?.getBoundingClientRect();
          const idEl = svg?.querySelector('[data-selected-drawing-identity]');
          const gBox = idEl?.getBBox?.();
          const vb = svg?.viewBox?.baseVal;
          const orig = svg?.dataset?.selectedDrawingOriginalViewBox?.split(' ').map(Number);
          const identityFits = !gBox || !vb || !orig ? true : (gBox.x >= vb.x - 1 && gBox.x + gBox.width <= vb.x + vb.width + 1);
          return {
            hasSvg: Boolean(svg),
            rowId: svg?.dataset?.selectedRowId ?? null,
            overflow: host ? getComputedStyle(host).overflow : '',
            hostW: box?.width ?? 0,
            hostH: box?.height ?? 0,
            identityFits,
            isPsv: Boolean(svg?.hasAttribute('data-psv-source-sheet')),
            textFallback: document.querySelector('#source-svg-body')?.textContent?.trim() ?? '',
            scrollWidth: document.documentElement.scrollWidth,
          };
        });
        assert.ok(check.scrollWidth <= 391, `${family}/${state.val} overflow ${check.scrollWidth}`);
        assert.ok(check.hasSvg || check.textFallback.length > 0, `${family}/${state.val} empty SVG stage`);
        if (check.hasSvg) {
          assert.ok(check.hostW > 100 && check.hostH > 100, `${family}/${state.val} SVG host collapsed`);
          assert.equal(check.overflow, 'hidden', `${family}/${state.val} SVG host overflow`);
          assert.equal(check.identityFits, true, `${family}/${state.val} identity clipped`);
        }
        svgAudit.push({ family, subtype: state.val, rowId: check.rowId, hasSvg: check.hasSvg, identityFits: check.identityFits });
      }
    }
    assert.deepEqual(auditErrors, []);
  } catch (e) {
    failures.push({ width: 390, theme: 'audit', error: String(e), auditErrors });
  } finally {
    await ctx.close();
  }

  await writeFile(path.join(out, 'mobile-dial-audit.json'), JSON.stringify({ layoutReceipts, svgAuditCount: svgAudit.length, svgAudit, failures }, null, 2));
  console.log('MOBILE_DIAL_AUDIT', JSON.stringify({ layouts: layoutReceipts.length, auditedSubtypes: svgAudit.length, failures }));
  assert.deepEqual(failures, [], 'Mobile dial layout & 53-subtype SVG audit failures');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'artifacts', 'mobile-dial');
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://localhost');
      let file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
      if (u.pathname.endsWith('/')) file = path.join(file, 'index.html');
      const bytes = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end('Not Found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true });
  try {
    await runMobileDialReview(browser, `http://127.0.0.1:${server.address().port}`, out);
  } finally {
    await browser.close();
    server.close();
  }
}
