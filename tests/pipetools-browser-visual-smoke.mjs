import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function findBrowserExecutable() {
  const candidates = [
    process.env.PIPETOOLS_BROWSER_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

function startStaticServer() {
  const failedRequests = [];
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (rel === 'favicon.ico') { res.writeHead(204); res.end(); return; }
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const target = path.resolve(repoRoot, rel);
      if (!target.startsWith(repoRoot) || !existsSync(target)) {
        failedRequests.push(`404 ${reqUrl.pathname}`);
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const data = await readFile(target);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
    } catch (err) {
      failedRequests.push(`500 ${req.url}: ${err.message}`);
      res.writeHead(500);
      res.end(err.message);
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, failedRequests })));
}

async function launchBrowserCdp(exe) {
  const userDir = await mkdtemp(path.join(os.tmpdir(), 'pipetools-cdp-'));
  const proc = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--window-size=1440,900',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Browser CDP timeout: ${stderr}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/i);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Browser exited (${code}): ${stderr}`)); });
  });

  const versionUrl = wsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*/, '/json/list');
  const targets = await (await fetch(versionUrl)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const pageWs = pageTarget?.webSocketDebuggerUrl;
  assert.ok(pageWs, 'Expected initial page WebSocket target');
  const ws = new WebSocket(pageWs);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let nextId = 1;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`PageException: ${msg.params?.exceptionDetails?.text || 'error'} ${msg.params?.exceptionDetails?.exception?.description || ''}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      errors.push(`ConsoleError: ${(msg.params.args || []).map((a) => a.value || a.description).join(' ')}`);
    }
  };

  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await cdp('Page.enable');
  await cdp('Runtime.enable');

  const close = async () => {
    try { ws.close(); } catch { /* ignore */ }
    try { proc.kill(); } catch { /* ignore */ }
    await rm(userDir, { recursive: true, force: true }).catch(() => {});
  };
  return { cdp, errors, close };
}

test('headless browser visual QA across all 28 DXF fixture cards and live PipeTools UI', async (t) => {
  const exe = findBrowserExecutable();
  if (!exe) { t.skip('No Edge/Chrome executable installed'); return; }

  const { server, port, failedRequests } = await startStaticServer();
  const { cdp, errors, close } = await launchBrowserCdp(exe);

  try {
    // 1. Visual QA of pipetools/svg-fixtures.html (all 28 symbols x 2 states = 56 cards)
    await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/pipetools/svg-fixtures.html` });
    let report = null;
    let lastDiag = null;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 150));
      const res = await cdp('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => {
          const cards = [...document.querySelectorAll('.fixture-card')];
          const diag = { url: location.href, readyState: document.readyState, total: cards.length, done: cards.filter((c) => Boolean(c.dataset.status)).length, summary: document.getElementById('fixture-summary')?.textContent };
          if (cards.length < 56 || cards.some((c) => !c.dataset.status)) return { ready: false, diag };
          const issues = [];
          for (const card of cards) {
            const code = card.dataset.sourceCode;
            const variant = card.dataset.variant;
            const svg = card.querySelector('[data-dxf-symbol-svg]');
            const rect = svg?.getBoundingClientRect();
            if (!svg || !rect || rect.width < 80 || rect.height < 80) {
              issues.push(code + ':' + variant + ' missing or tiny SVG bbox (' + Math.round(rect?.width || 0) + 'x' + Math.round(rect?.height || 0) + ' status=' + card.dataset.status + ' foot=' + (card.querySelector('.fixture-foot')?.textContent || '') + ')');
              continue;
            }
            const visibleBlues = [...svg.querySelectorAll('line')].filter((l) => {
              const s = (l.getAttribute('stroke') || '').replace(/\\s+/g, '');
              return s === 'rgb(0,0,255)' && getComputedStyle(l).display !== 'none' && l.getAttribute('display') !== 'none';
            });
            if (visibleBlues.length > 0) issues.push(code + ':' + variant + ' visible blue dashes=' + visibleBlues.length);

            const visTexts = [...svg.querySelectorAll('text')].filter((t) => {
              const st = getComputedStyle(t);
              return st.display !== 'none' && t.getAttribute('display') !== 'none' && (t.textContent || '').trim().length > 0;
            });
            const rects = visTexts.map((t) => ({ text: t.textContent.trim(), r: t.getBoundingClientRect() }));
            for (let a = 0; a < rects.length; a++) {
              for (let b = a + 1; b < rects.length; b++) {
                const A = rects[a].r, B = rects[b].r;
                if (A.width > 1 && B.width > 1 && A.left < B.right - 2 && A.right > B.left + 2 && A.top < B.bottom - 2 && A.bottom > B.top + 2) {
                  issues.push(code + ':' + variant + ' text overlap: ' + rects[a].text + ' vs ' + rects[b].text);
                }
              }
            }
            if (code.startsWith('Vlfl') && variant === 'populated' && visTexts.length !== 1) {
              issues.push(code + ':populated expected 1 F2F text, got ' + visTexts.length);
            }
            if (variant === 'missing' && (code.startsWith('Vlfl') || code.startsWith('G')) && visTexts.length !== 0) {
              issues.push(code + ':missing expected 0 fabricated text, got ' + visTexts.length);
            }
            if (variant === 'missing' && code.startsWith('Vlfl')) {
              const overlays = [...card.querySelectorAll('.dimension-callout-label')].map((n) => n.textContent);
              if (overlays.length > 0) issues.push(code + ':missing unexpected overlay ' + overlays.join(','));
            }
            const stretchedOverlay = card.querySelector('.dimension-callout-layer[preserveAspectRatio="none"]');
            if (stretchedOverlay) issues.push(code + ':' + variant + ' stretched preserveAspectRatio=none');
          }
          return { ready: true, cardCount: cards.length, summary: diag.summary, issues };
        })()`,
      });
      if (res.result?.value?.ready) { report = res.result.value; break; }
      lastDiag = res.result?.value?.diag || null;
    }
    assert.ok(report, `Timed out waiting for svg-fixtures.html: diag=${JSON.stringify(lastDiag)} failed=${JSON.stringify(failedRequests.slice(0, 8))} errors=${JSON.stringify(errors.slice(0, 5))}`);
    console.log('BROWSER FIXTURES:', report.summary);
    assert.equal(report.cardCount, 56);
    assert.deepEqual(report.issues, [], `Visual fixture issues: ${report.issues.join(' | ')}`);

    // 2. Live PipeTools index.html interactive smoke + tab switch test
    await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/pipetools/index.html` });
    let appState = null;
    let appDiag = null;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 150));
      const res = await cdp('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          const rows = document.querySelectorAll('tbody tr').length;
          const svg = document.querySelector('#source-svg-panel [data-dxf-symbol-svg]');
          const panel = document.querySelector('#source-svg-panel');
          const rafOk = await new Promise((resolve) => {
            const t = setTimeout(() => resolve(false), 80);
            requestAnimationFrame(() => { clearTimeout(t); resolve(true); });
          });
          if (!rows || !svg || !panel?.dataset?.currentSourceCode) {
            return { ready: false, readyState: document.readyState, rows, hasSvg: Boolean(svg), title: document.getElementById('table-title')?.textContent, tabs: document.querySelectorAll('.tab-btn').length, rafOk };
          }
          const svgRect = svg.getBoundingClientRect();
          const canvasRect = document.querySelector('.source-svg-canvas')?.getBoundingClientRect();
          const compGroup = document.querySelector('.component-group');
          const filterRow = document.querySelector('.filter-strip .segment-row');
          const openBtnRect = document.querySelector('[data-detail-action="open-svg-preview"]')?.getBoundingClientRect();
          const panelRect = panel.getBoundingClientRect();
          const vbNums = String(svg.getAttribute('viewBox') || '').trim().split(/\\s+/).map(Number);
          return {
            ready: true,
            rows,
            title: document.getElementById('table-title')?.textContent,
            svgRect: svgRect.width,
            svgHeight: Math.round(svgRect.height),
            canvasHeight: Math.round(canvasRect?.height || 0),
            svgScale: Number(panel.dataset.svgScale || 0),
            viewBoxMinX: vbNums[0],
            compOverflowPx: compGroup ? compGroup.scrollWidth - compGroup.clientWidth : 0,
            filterOverflowPx: filterRow ? filterRow.scrollWidth - filterRow.clientWidth : 0,
            openBtnClippedPx: openBtnRect ? Math.round(openBtnRect.right - panelRect.right) : 0,
            primaryColCount: document.querySelectorAll('#table-frame th').length,
          };
        })()`,
      });
      if (res.result?.value?.ready) { appState = res.result.value; break; }
      appDiag = res.result?.value || null;
    }
    assert.ok(appState && appState.rows > 0, `Main PipeTools app failed to mount rows and initial SVG: diag=${JSON.stringify(appDiag)} errors=${JSON.stringify(errors)} failed=${JSON.stringify(failedRequests)}`);
    console.log('BROWSER APP:', appState);
    assert.ok(appState.svgHeight >= 350, `Expected generous SVG drawing height, got ${appState.svgHeight}px`);
    assert.ok(appState.svgHeight <= appState.canvasHeight + 2, `SVG leaked outside canvas (${appState.svgHeight} > ${appState.canvasHeight})`);
    assert.ok(appState.svgScale >= 0.85, `Expected auto-fit scale >= 0.85 (not 0.28 shrink bug), got ${appState.svgScale}`);
    assert.ok(appState.viewBoxMinX > 5000, `Expected tight DXF viewBox minX > 5000 (not 0,0 BoundingBox poison), got ${appState.viewBoxMinX}`);
    assert.ok(appState.compOverflowPx <= 2, `Expected no component strip horizontal scrollbar overflow, got ${appState.compOverflowPx}px`);
    assert.ok(appState.filterOverflowPx <= 2, `Expected no filter strip horizontal scrollbar overflow, got ${appState.filterOverflowPx}px`);
    assert.ok(appState.openBtnClippedPx <= 0, `Expected source-svg Open toolbar button inside panel bounds, got +${appState.openBtnClippedPx}px`);

    // Audit fixes verification: Zoom/Fit/Reset/Wheel/Open SVG actions, Support component load, Pipe overlay/Schedule filter, cross-family search
    const auditFixRes = await cdp('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const panel = document.querySelector('#source-svg-panel');
        const initialScale = Number(panel?.dataset?.svgScale || 0);
        panel?.querySelector('[data-detail-action="svg-zoom-in"]')?.click();
        await new Promise((r) => setTimeout(r, 90));
        const zoomedInScale = Number(panel?.dataset?.svgScale || 0);
        panel?.querySelector('[data-detail-action="svg-zoom-out"]')?.click();
        await new Promise((r) => setTimeout(r, 90));
        const zoomedOutScale = Number(panel?.dataset?.svgScale || 0);
        const canvas = document.querySelector('.source-svg-canvas');
        canvas?.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 90));
        const wheelScale = Number(panel?.dataset?.svgScale || 0);
        panel?.querySelector('[data-detail-action="svg-fit"]')?.click();
        await new Promise((r) => setTimeout(r, 90));
        panel?.querySelector('[data-detail-action="svg-pan-home"]')?.click();
        await new Promise((r) => setTimeout(r, 120));
        const resetScale = Number(panel?.dataset?.svgScale || 0);

        let openedBlobUrl = '';
        const origOpen = window.open;
        window.open = (url) => { openedBlobUrl = String(url || ''); return { closed: false, close() {} }; };
        document.querySelector('[data-detail-action="open-svg-preview"]')?.click();
        window.open = () => null;
        document.querySelector('[data-detail-action="open-svg-preview"]')?.click();
        const lightboxOpenedWhenBlocked = Boolean(document.querySelector('[data-svg-lightbox="true"] svg'));
        document.querySelector('[data-close-lightbox="true"]')?.click();
        const lightboxClosed = !document.querySelector('[data-svg-lightbox="true"]');
        window.open = origOpen;

        document.querySelector('.card-btn[data-group="component"][data-card="SUPPORT"]')?.click();
        let supportRows = 0;
        let supportHasSvg = false;
        for (let i = 0; i < 35; i++) {
          await new Promise((r) => setTimeout(r, 120));
          const title = document.getElementById('table-title')?.textContent || '';
          const rows = document.querySelectorAll('tbody tr').length;
          if (/support/i.test(title) && rows >= 2) {
            supportRows = rows;
            supportHasSvg = Boolean(document.querySelector('#source-svg-panel [data-dxf-symbol-svg], #source-svg-panel svg'));
            if (supportHasSvg) break;
          }
        }

        document.querySelector('.card-btn[data-group="component"][data-card="PIPE"]')?.click();
        let pipeReady = false;
        for (let i = 0; i < 35; i++) {
          await new Promise((r) => setTimeout(r, 120));
          if (/pipe/i.test(document.getElementById('table-title')?.textContent || '') && document.querySelectorAll('tbody tr').length > 20) {
            pipeReady = true;
            break;
          }
        }
        const pipeOverlay = document.querySelector('.source-data-overlay');
        const pipeOverlayCollapsed = Boolean(pipeOverlay && !pipeOverlay.open);

        const schChip = document.querySelector('.filter-strip [data-group="schedule"][data-value="40"]')
          || [...document.querySelectorAll('.filter-strip button')].find((b) => /^\\s*(?:sch\\s*)?40\\s*$/i.test(b.textContent || ''));
        const pipeCountBeforeSch = Number((document.getElementById('table-count')?.textContent || '').match(/\\d+/)?.[0] || 0);
        let pipeCountAfterSch = pipeCountBeforeSch;
        if (schChip) {
          schChip.click();
          await new Promise((r) => setTimeout(r, 140));
          pipeCountAfterSch = Number((document.getElementById('table-count')?.textContent || '').match(/\\d+/)?.[0] || 0);
          document.querySelector('.filter-strip [data-group="schedule"][data-value=""]')?.click();
          await new Promise((r) => setTimeout(r, 100));
        }

        const searchEl = document.getElementById('global-search');
        let searchSwitchedToValve = false;
        let valveCardWorksAfterSearch = false;
        if (searchEl) {
          searchEl.value = 'GATE 8" FL 300#';
          searchEl.dispatchEvent(new Event('input', { bubbles: true }));
          for (let i = 0; i < 35; i++) {
            await new Promise((r) => setTimeout(r, 120));
            const title = document.getElementById('table-title')?.textContent || '';
            const firstRow = document.querySelector('tbody tr')?.textContent || '';
            if (/valve/i.test(title) && /GATE/i.test(firstRow)) { searchSwitchedToValve = true; break; }
          }
          document.querySelector('.card-btn[data-group="component"][data-card="VALVE"]')?.click();
          for (let i = 0; i < 30; i++) {
            await new Promise((r) => setTimeout(r, 100));
            if (/valve/i.test(document.getElementById('table-title')?.textContent || '') && document.querySelectorAll('tbody tr').length > 20) {
              valveCardWorksAfterSearch = true;
              break;
            }
          }
        }

        document.querySelector('.card-btn[data-group="component"][data-card="FLANGE"]')?.click();
        let flangeReady = false;
        let visibleYellowDashCount = -1;
        let visibleMagentaDashCount = -1;
        let unifiedHudCount = 0;
        let floatingBadgeCount = -1;
        for (let i = 0; i < 35; i++) {
          await new Promise((r) => setTimeout(r, 120));
          const svg = document.querySelector('#source-svg-panel [data-dxf-symbol-svg]');
          const title = document.getElementById('table-title')?.textContent || '';
          if (/flange/i.test(title) && svg && document.querySelector('.source-svg-canvas [data-dimension-diagnostics]')) {
            flangeReady = true;
            visibleYellowDashCount = [...svg.querySelectorAll('line')].filter((l) => /255,\s*255,\s*0/i.test(l.getAttribute('stroke') || '') && getComputedStyle(l).display !== 'none' && l.getAttribute('display') !== 'none').length;
            visibleMagentaDashCount = [...svg.querySelectorAll('line')].filter((l) => /255,\s*0,\s*255/i.test(l.getAttribute('stroke') || '') && getComputedStyle(l).display !== 'none' && l.getAttribute('display') !== 'none').length;
            unifiedHudCount = document.querySelectorAll('.source-svg-canvas .source-data-overlay, .source-svg-canvas .dimension-diagnostics').length;
            floatingBadgeCount = document.querySelectorAll('.dimension-callout-kind-badge').length;
            break;
          }
        }
        document.querySelector('.card-btn[data-group="component"][data-card="VALVE"]')?.click();
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 100));
          if (/valve/i.test(document.getElementById('table-title')?.textContent || '') && document.querySelectorAll('tbody tr').length > 20) break;
        }

        return {
          initialScale, zoomedInScale, zoomedOutScale, wheelScale, resetScale,
          openedBlobUrlStartsWithBlob: openedBlobUrl.startsWith('blob:'),
          lightboxOpenedWhenBlocked, lightboxClosed,
          pipeReady, pipeOverlayCollapsed,
          pipeCountBeforeSch, pipeCountAfterSch,
          searchSwitchedToValve, valveCardWorksAfterSearch,
          supportRows, supportHasSvg,
          flangeReady, visibleYellowDashCount, visibleMagentaDashCount, unifiedHudCount, floatingBadgeCount,
        };
      })()`,
    });
    console.log('BROWSER AUDIT FIXES:', auditFixRes.result.value);
    assert.ok(auditFixRes.result.value.zoomedInScale > auditFixRes.result.value.initialScale, 'Expected Zoom + to increase scale');
    assert.ok(auditFixRes.result.value.zoomedOutScale < auditFixRes.result.value.zoomedInScale, 'Expected Zoom - to decrease scale');
    assert.ok(auditFixRes.result.value.wheelScale > auditFixRes.result.value.zoomedOutScale, 'Expected wheel zoom to increase scale');
    assert.ok(Math.abs(auditFixRes.result.value.resetScale - auditFixRes.result.value.initialScale) < 0.08, 'Expected Reset to restore initial fit scale');
    assert.equal(auditFixRes.result.value.openedBlobUrlStartsWithBlob, true, 'Expected Open preview button to open a blob URL');
    assert.equal(auditFixRes.result.value.lightboxOpenedWhenBlocked, true, 'Expected Open preview fallback modal when popup is blocked');
    assert.equal(auditFixRes.result.value.lightboxClosed, true, 'Expected Open preview modal Close button to dismiss cleanly');
    assert.equal(auditFixRes.result.value.pipeReady, true, 'Expected Pipe component card to load rows');
    assert.equal(auditFixRes.result.value.pipeOverlayCollapsed, true, 'Expected Pipe source-data-overlay pill to start collapsed');
    if (auditFixRes.result.value.pipeCountBeforeSch > 0) {
      assert.ok(auditFixRes.result.value.pipeCountAfterSch < auditFixRes.result.value.pipeCountBeforeSch, 'Expected Schedule 40 filter to narrow Pipe rows');
    }
    assert.equal(auditFixRes.result.value.searchSwitchedToValve, true, 'Expected cross-family search to load VALVE rows');
    assert.equal(auditFixRes.result.value.valveCardWorksAfterSearch, true, 'Expected clicking Valve card after search to keep loading Valve rows');
    assert.ok(auditFixRes.result.value.supportRows >= 2, 'Expected Support component card to load >= 2 rows');
    assert.equal(auditFixRes.result.value.supportHasSvg, true, 'Expected Support component to display SVG');
    assert.equal(auditFixRes.result.value.flangeReady, true, 'Expected Flange component card to load and mount unified HUD');
    assert.equal(auditFixRes.result.value.visibleYellowDashCount, 0, 'Expected zero bright yellow CAD placeholder dashes');
    assert.equal(auditFixRes.result.value.visibleMagentaDashCount, 0, 'Expected zero stray magenta CAD placeholder dashes');
    assert.equal(auditFixRes.result.value.unifiedHudCount, 1, 'Expected exactly one unified HUD widget on canvas');
    assert.equal(auditFixRes.result.value.floatingBadgeCount, 0, 'Expected zero unattached dark badge callout boxes');

    await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await new Promise((r) => setTimeout(r, 150));
    const laptopLayout = await cdp('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const t = document.querySelector('.table-panel')?.getBoundingClientRect();
        const s = document.getElementById('source-svg-panel')?.getBoundingClientRect();
        const i = document.getElementById('inspector-panel')?.getBoundingClientRect();
        return {
          sideBySide: Boolean(t && s && i && t.right <= s.left + 4 && s.right <= i.left + 4 && t.height > 200 && s.height > 200 && i.height > 200),
          overflowX: document.documentElement.scrollWidth - 1280,
        };
      })()`,
    });
    assert.equal(laptopLayout.result.value.sideBySide, true, 'Expected 1280x800 viewport to keep Table, SVG, and Inspector side-by-side');
    assert.ok(laptopLayout.result.value.overflowX <= 2, `Expected no 1280px horizontal overflow, got ${laptopLayout.result.value.overflowX}`);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    // Exercise NPS select filter & All cols toggle + Switch to Reducer -> wait for Ftbw9 -> Pipe Span tab
    const tabRes = await cdp('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const beforeRows = document.querySelectorAll('tbody tr').length;
        const npsSel = document.querySelector('select[data-group="nps"]');
        let afterNpsRows = beforeRows;
        if (npsSel && npsSel.options.length > 1) {
          npsSel.value = npsSel.options[1].value;
          npsSel.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise((r) => setTimeout(r, 120));
          afterNpsRows = document.querySelectorAll('tbody tr').length;
          npsSel.value = '';
          npsSel.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise((r) => setTimeout(r, 120));
        }
        const colsBtn = document.querySelector('[data-table-toggle="cols"]');
        const colsBefore = document.querySelectorAll('#table-frame th').length;
        colsBtn?.click();
        await new Promise((r) => setTimeout(r, 120));
        const colsAfter = document.querySelectorAll('#table-frame th').length;
        const redCard = document.querySelector('.card-btn[data-group="component"][data-card="REDUCER"]')
          || document.querySelector('[data-group="component"][data-card="REDUCER"]');
        redCard?.click();
        let redHasSvg = false;
        let redTextCount = 0;
        for (let i = 0; i < 100; i++) {
          await new Promise((r) => setTimeout(r, 150));
          const svg = document.querySelector('#source-svg-panel [data-dxf-symbol-svg]');
          const rows = document.querySelectorAll('tbody tr').length;
          if (rows > 10 && svg && /Reducer/i.test(document.getElementById('table-title')?.textContent || '')) {
            redHasSvg = Boolean(svg.getAttribute('viewBox'));
            redTextCount = svg.querySelectorAll('text[data-pipetools-native-value="true"]').length;
            if (redTextCount > 0) break;
          }
        }
        const redTitle = document.getElementById('table-title')?.textContent || '';
        const spanBtn = document.querySelector('[data-module="Pipe Span"]')
          || [...document.querySelectorAll('.tab-btn')].find((b) => /span/i.test(b.textContent));
        spanBtn?.click();
        let activeTab = '';
        let inspectorHiddenOnSpan = false;
        let sourceSvgHiddenOnSpan = false;
        let spanStageReady = false;
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => setTimeout(r, 150));
          activeTab = document.querySelector('.tab-btn.active')?.dataset?.module || '';
          const inspector = document.querySelector('#inspector-panel');
          const pipespecWs = document.querySelector('#pipespec-workspace');
          const stage = document.querySelector('#module-stage');
          inspectorHiddenOnSpan = Boolean(inspector?.hidden) && getComputedStyle(inspector).display === 'none';
          sourceSvgHiddenOnSpan = Boolean(pipespecWs?.hidden) && getComputedStyle(pipespecWs).display === 'none';
          spanStageReady = Boolean(stage && !stage.hidden && stage.querySelector('.pipe-span-shell'));
          if (activeTab === 'Pipe Span' && inspectorHiddenOnSpan && sourceSvgHiddenOnSpan && spanStageReady) break;
        }
        const iframeCountOnSpan = document.querySelectorAll('iframe').length;
        let spanMethodSketchReactive = false;
        const methodSel = document.getElementById('span-beamMethod');
        if (methodSel) {
          const checkMethod = async (m, textToken) => {
            const sel = document.getElementById('span-beamMethod');
            if (!sel) return false;
            sel.value = m;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise((r) => setTimeout(r, 90));
            const g = document.querySelector('.pipe-span-sketch [data-span-method]');
            const txt = document.querySelector('.pipe-span-sketch')?.textContent || '';
            return g?.getAttribute('data-span-method') === m && txt.includes(textToken);
          };
          const okSimply = await checkMethod('SIMPLY', 'S2 (ROLLER)');
          const okFixed = await checkMethod('FIXED', 'S1 (FIXED)');
          const okAvg = await checkMethod('AVERAGE', 'S1 (SEMI)');
          const okCont = await checkMethod('CONTINUOUS', 'S3');
          spanMethodSketchReactive = okSimply && okFixed && okAvg && okCont;
        }

        document.querySelector('[data-module="2D Bundle Calc"]')?.click();
        let bundleInlineReady = false;
        let loopCanvasReady = false;
        for (let i = 0; i < 25; i++) {
          await new Promise((r) => setTimeout(r, 150));
          const shell = document.querySelector('#module-stage [data-bundle-inline="true"]');
          const loopCanvas = document.getElementById('canvas-loop');
          bundleInlineReady = Boolean(shell);
          loopCanvasReady = Boolean(loopCanvas && loopCanvas.width > 100 && loopCanvas.height > 100);
          if (bundleInlineReady && loopCanvasReady) break;
        }
        const iframeCountOnBundle = document.querySelectorAll('iframe').length;

        document.querySelector('[data-bundle-nav="rack"]')?.click();
        await new Promise((r) => setTimeout(r, 180));
        const rackCanvasReady = Boolean(document.getElementById('canvas-rack-plan')?.width > 100);

        document.querySelector('[data-bundle-nav="simp"]')?.click();
        await new Promise((r) => setTimeout(r, 180));
        const simpCanvasReady = Boolean(document.getElementById('canvas-simp-3d')?.width > 100);

        document.querySelector('[data-module="Section Designer"]')?.click();
        let sectionReady = false;
        let sectionSvgHeight = 0;
        let sectionMiniMapCount = 0;
        let sectionSmartFixOk = false;
        let sectionLoopNestOk = false;
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 150));
          const svg = document.getElementById('sd-section-svg');
          const chip = document.querySelector('.sd-top-strip .chip')?.textContent || '';
          if (svg && /pipes/i.test(chip) && !chip.startsWith('0 pipes')) {
            const presetSel = document.querySelector('[data-sd-preset]');
            if (presetSel && presetSel.value !== 'sixLine') {
              presetSel.value = 'sixLine';
              presetSel.dispatchEvent(new Event('change', { bubbles: true }));
              await new Promise((r) => setTimeout(r, 150));
            }
            document.querySelector('[data-sd-action="smart-tier-fix"]')?.click();
            await new Promise((r) => setTimeout(r, 120));
            document.querySelector('[data-sd-action="run-loops"]')?.click();
            await new Promise((r) => setTimeout(r, 120));
            document.querySelector('[data-sd-bottom-tab="loops"]')?.click();
            await new Promise((r) => setTimeout(r, 120));
            const liveSvg = document.getElementById('sd-section-svg');
            sectionSvgHeight = Math.round(liveSvg?.getBoundingClientRect()?.height || 0);
            sectionMiniMapCount = document.querySelectorAll('.sd-minimap-svg').length;
            sectionSmartFixOk = /SMART_TIER/.test(document.querySelector('.sd-terminal-body')?.textContent || '');
            sectionLoopNestOk = document.querySelectorAll('.sd-table tbody tr').length >= 6;
            sectionReady = Boolean(liveSvg) && sectionSvgHeight > 180 && sectionMiniMapCount >= 3;
            if (sectionReady && sectionSmartFixOk && sectionLoopNestOk) break;
          }
        }
        const iframeCountOnSection = document.querySelectorAll('iframe').length;

        let loopPlanReady = false;
        let loopPlanSvgHeight = 0;
        let loopPlanLinkedToggled = false;
        let loopPlanOverrideOk = false;
        document.querySelector('[data-sd-center-tab="loopPlan"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const loopSvg = document.getElementById('sd-loop-plan-svg');
        loopPlanSvgHeight = Math.round(loopSvg?.getBoundingClientRect()?.height || 0);
        const initialLinked = loopSvg?.dataset?.linked === 'true';
        document.querySelector('[data-loop-ui-toggle="linkSectionToLoop"]')?.click();
        await new Promise((r) => setTimeout(r, 120));
        const unlinkedNow = document.getElementById('sd-loop-plan-svg')?.dataset?.linked === 'false';
        loopPlanLinkedToggled = initialLinked && unlinkedNow;
        document.querySelector('[data-loop-ui-toggle="linkSectionToLoop"]')?.click();
        await new Promise((r) => setTimeout(r, 120));
        const wInput = document.getElementById('sd-loop-input-W');
        if (wInput) {
          wInput.value = '6';
          wInput.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise((r) => setTimeout(r, 120));
          loopPlanOverrideOk = /\[OVERRIDE\]/.test(document.querySelector('.sd-terminal-body')?.textContent || '');
        }
        const iframeCountOnLoopPlan = document.querySelectorAll('iframe').length;
        loopPlanReady = Boolean(document.getElementById('sd-loop-plan-svg')) && loopPlanSvgHeight > 180 && loopPlanLinkedToggled && loopPlanOverrideOk && iframeCountOnLoopPlan === 0;

        document.querySelector('[data-sd-center-tab="structural3d"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const sdStructuralSvg = document.getElementById('sd-structural-svg');
        const structuralSvgHeight = sdStructuralSvg ? sdStructuralSvg.getBoundingClientRect().height : 0;
        const structuralReady = Boolean(sdStructuralSvg) && structuralSvgHeight > 150 && document.querySelectorAll('iframe').length === 0;
        const pipeSpacingRemoved = !document.querySelector('[data-module="Pipe Spacing"]');
        const equipmentTabRemoved = !document.querySelector('[data-sd-center-tab="equipment"]');

        document.querySelector('[data-module="Pipe Span"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const spanSyncSelect = document.getElementById('span-section-sync');
        if (spanSyncSelect) {
          spanSyncSelect.value = 'L1';
          spanSyncSelect.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise((r) => setTimeout(r, 120));
        }
        const spanContinuousReady = Boolean(document.querySelector('[data-continuous-span="true"]')) && /KKT|Clapeyron|SATISFIED/i.test(document.getElementById('module-stage')?.textContent || '');

        document.querySelector('[data-module="2D Bundle Calc"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const bundleSync = document.querySelector('[data-bundle-sync-line]');
        if (bundleSync) {
          bundleSync.value = 'L1';
          bundleSync.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise((r) => setTimeout(r, 120));
        }
        document.querySelector('[data-bundle-nav="screening2d"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const bundleScreeningReady = /Analytical 2D Screening|Max Bending Stress|Guided Cantilever/i.test(document.getElementById('module-stage')?.textContent || '');

        document.querySelector('[data-module="3D Stress & Network"]')?.click();
        await new Promise((r) => setTimeout(r, 180));
        const n3dSvg = document.getElementById('n3d-svg');
        const network3dSvgHeight = n3dSvg ? n3dSvg.getBoundingClientRect().height : 0;
        const network3dReady = Boolean(n3dSvg) && Boolean(document.getElementById('n3d-source')) && Boolean(document.getElementById('n3d-solver')) && network3dSvgHeight > 150 && document.querySelectorAll('iframe').length === 0;

        document.querySelector('[data-module="Reports"]')?.click();
        await new Promise((r) => setTimeout(r, 180));
        const reportsText = document.getElementById('module-stage')?.textContent || '';
        const reportsReady = reportsText.includes('PASSED') && (reportsText.includes('BM-01') || reportsText.includes('SolverRegistry')) && document.querySelectorAll('iframe').length === 0;

        document.querySelector('[data-module="Settings"]')?.click();
        await new Promise((r) => setTimeout(r, 180));
        const settingsReady = Boolean(document.querySelector('#module-stage [data-settings-view="true"]'));

        document.getElementById('theme-toggle-btn')?.click();
        await new Promise((r) => setTimeout(r, 120));
        const lightThemeActive = document.documentElement.dataset.theme === 'light';
        document.getElementById('theme-toggle-btn')?.click();
        await new Promise((r) => setTimeout(r, 120));
        const darkThemeRestored = document.documentElement.dataset.theme === 'dark';

        document.querySelector('[data-module="PipeSpec DB"]')?.click();
        await new Promise((r) => setTimeout(r, 180));
        document.querySelector('.card-btn[data-group="component"][data-card="PIPE"]')?.click();
        let handoffToSpanOk = false;
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 150));
          const btn = document.querySelector('[data-handoff-target="pipe-span"]:not(:disabled)');
          if (btn) {
            btn.click();
            await new Promise((r) => setTimeout(r, 180));
            handoffToSpanOk = document.querySelector('.tab-btn.active')?.dataset?.module === 'Pipe Span'
              && Boolean(document.querySelector('#module-stage .handoff-banner'));
            break;
          }
        }
        return {
          beforeRows, afterNpsRows, colsBefore, colsAfter, redTitle, redHasSvg, redTextCount, activeTab,
          inspectorHiddenOnSpan, sourceSvgHiddenOnSpan, spanStageReady, iframeCountOnSpan, spanMethodSketchReactive,
          bundleInlineReady, loopCanvasReady, iframeCountOnBundle, rackCanvasReady, simpCanvasReady,
          sectionReady, sectionSvgHeight, sectionMiniMapCount, sectionSmartFixOk, sectionLoopNestOk, iframeCountOnSection,
          loopPlanReady, loopPlanSvgHeight, loopPlanLinkedToggled, loopPlanOverrideOk,
          structuralReady, structuralSvgHeight, pipeSpacingRemoved, equipmentTabRemoved,
          spanContinuousReady, bundleScreeningReady, network3dReady, network3dSvgHeight, reportsReady,
          settingsReady, lightThemeActive, darkThemeRestored, handoffToSpanOk,
        };
      })()`,
    });
    console.log('BROWSER INTERACTION:', tabRes.result.value);
    assert.deepEqual(failedRequests, [], `HTTP failures: ${failedRequests.join(', ')}`);
    assert.deepEqual(errors, [], `Browser console/exception errors: ${errors.join(', ')}`);
    assert.ok(tabRes.result.value.afterNpsRows < tabRes.result.value.beforeRows, 'Expected NPS dropdown filter to narrow rows');
    assert.ok(tabRes.result.value.colsAfter > tabRes.result.value.colsBefore, 'Expected All cols toggle to reveal extra columns');
    assert.equal(tabRes.result.value.redHasSvg, true);
    assert.ok(tabRes.result.value.redTextCount >= 1, 'Expected native slot text populated on live Reducer SVG');
    assert.equal(tabRes.result.value.activeTab, 'Pipe Span');
    assert.equal(tabRes.result.value.inspectorHiddenOnSpan, true);
    assert.equal(tabRes.result.value.sourceSvgHiddenOnSpan, true);
    assert.equal(tabRes.result.value.spanStageReady, true);
    assert.equal(tabRes.result.value.iframeCountOnSpan, 0);
    assert.equal(tabRes.result.value.spanMethodSketchReactive, true);
    assert.equal(tabRes.result.value.bundleInlineReady, true);
    assert.equal(tabRes.result.value.loopCanvasReady, true);
    assert.equal(tabRes.result.value.iframeCountOnBundle, 0);
    assert.equal(tabRes.result.value.rackCanvasReady, true);
    assert.equal(tabRes.result.value.simpCanvasReady, true);
    assert.equal(tabRes.result.value.sectionReady, true);
    assert.ok(tabRes.result.value.sectionSvgHeight > 180, 'Expected visible Section Designer SVG');
    assert.ok(tabRes.result.value.sectionMiniMapCount >= 3, 'Expected Plan View minimaps across tiers');
    assert.equal(tabRes.result.value.sectionSmartFixOk, true);
    assert.equal(tabRes.result.value.sectionLoopNestOk, true);
    assert.equal(tabRes.result.value.iframeCountOnSection, 0);
    assert.equal(tabRes.result.value.loopPlanReady, true);
    assert.ok(tabRes.result.value.loopPlanSvgHeight > 180, 'Expected visible Loop Plan View SVG');
    assert.equal(tabRes.result.value.loopPlanLinkedToggled, true);
    assert.equal(tabRes.result.value.loopPlanOverrideOk, true);
    assert.equal(tabRes.result.value.structuralReady, true);
    assert.ok(tabRes.result.value.structuralSvgHeight > 150, 'Expected visible Section Designer 3D Structural SVG');
    assert.equal(tabRes.result.value.pipeSpacingRemoved, true);
    assert.equal(tabRes.result.value.equipmentTabRemoved, true);
    assert.equal(tabRes.result.value.spanContinuousReady, true);
    assert.equal(tabRes.result.value.bundleScreeningReady, true);
    assert.equal(tabRes.result.value.network3dReady, true);
    assert.ok(tabRes.result.value.network3dSvgHeight > 150, 'Expected visible 3D Stress & Network SVG');
    assert.equal(tabRes.result.value.reportsReady, true);
    assert.equal(tabRes.result.value.settingsReady, true);
    assert.equal(tabRes.result.value.lightThemeActive, true);
    assert.equal(tabRes.result.value.darkThemeRestored, true);
    assert.equal(tabRes.result.value.handoffToSpanOk, true);

    // Modern HUD, dynamic multi-facet search, single-row SVG toolbar, copy buttons & reload persistence (Desktop)
    await cdp('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
    const originRes = await cdp('Runtime.evaluate', { returnByValue: true, expression: 'location.origin' });
    const appOrigin = originRes.result.value;
    await cdp('Page.navigate', { url: `${appOrigin}/pipetools/index.html` });
    await cdp('Runtime.evaluate', { expression: 'localStorage.clear()' });
    await cdp('Page.reload', { ignoreCache: true });
    await cdp('Runtime.evaluate', {
      awaitPromise: true,
      expression: `(async () => {
        for (let i = 0; i < 60; i++) {
          if (document.querySelector('#source-svg-panel [data-dxf-symbol-svg]') && document.querySelector('[data-spec-dock] [data-copy-value]')) break;
          await new Promise((r) => setTimeout(r, 150));
        }
      })()`,
    });
    await cdp('Page.bringToFront');

    const desktopModRes = await cdp('Runtime.evaluate', {
      awaitPromise: true,
      userGesture: true,
      returnByValue: true,
      expression: `(async () => {
        const fitBtn = document.querySelector('[data-detail-action="svg-fit"]');
        const openBtn = document.querySelector('[data-detail-action="open-svg-preview"]');
        const openSameRow = Boolean(fitBtn && openBtn && Math.abs(fitBtn.getBoundingClientRect().top - openBtn.getBoundingClientRect().top) <= 4);

        const copyBtn = document.querySelector('[data-spec-dock] [data-copy-value]');
        copyBtn?.click();
        await new Promise((r) => setTimeout(r, 120));
        const copyPulseWorked = copyBtn?.dataset.copied === 'true';

        // Search "8\\" valve" -> expect dynamic subtype facet buttons including BALL, click BALL
        const input = document.getElementById('global-search');
        const go = document.getElementById('search-go-btn');
        input.value = '8" valve';
        go.click();
        let hasBallFacet = false;
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 120));
          if (document.querySelector('[data-facet-key="subtype"][data-facet-value="BALL"]')) {
            hasBallFacet = true;
            break;
          }
        }
        document.querySelector('[data-facet-key="subtype"][data-facet-value="BALL"]')?.click();
        await new Promise((r) => setTimeout(r, 250));
        const clickedBallQuery = input.value;

        // Search "ball 300#" -> expect dynamic clickable size pills including 8"
        input.value = 'ball 300#';
        go.click();
        let hasSizeFacet = false;
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 120));
          if (document.querySelector('[data-facet-key="nps"]')) {
            hasSizeFacet = true;
            break;
          }
        }
        document.querySelector('[data-clear-search]')?.click();
        await new Promise((r) => setTimeout(r, 250));
        for (let i = 0; i < 40; i++) {
          if (document.querySelector('#source-svg-panel [data-dxf-symbol-svg]')) break;
          await new Promise((r) => setTimeout(r, 120));
        }

        // Open Spec HUD & zoom in twice so reload persistence can be verified
        const hud = document.querySelector('.source-data-overlay');
        if (hud && !hud.open) hud.querySelector('summary')?.click();
        const zoomIn = document.querySelector('[data-detail-action="svg-zoom-in"]');
        zoomIn?.click();
        zoomIn?.click();
        await new Promise((r) => setTimeout(r, 150));
        const savedScale = Number(document.getElementById('source-svg-panel')?.dataset.svgScale || 0);
        return { openSameRow, copyPulseWorked, hasBallFacet, clickedBallQuery, hasSizeFacet, savedScale };
      })()`,
    });
    assert.equal(desktopModRes.result.value.openSameRow, true, 'Expected Open button to stay on single toolbar row alongside Fit');
    assert.equal(desktopModRes.result.value.copyPulseWorked, true, 'Expected click-to-copy button to confirm copy pulse');
    assert.equal(desktopModRes.result.value.hasBallFacet, true, 'Expected 8" valve search to render Ball dynamic button');
    assert.match(desktopModRes.result.value.clickedBallQuery, /BALL/i);
    assert.equal(desktopModRes.result.value.hasSizeFacet, true, 'Expected ball 300# search to render clickable size facet buttons');
    assert.ok(desktopModRes.result.value.savedScale > 1.05, 'Expected zoomed scale > 1.05 before reload');

    // Reload page in same context -> verify SVG zoom & Spec HUD open state persist!
    await cdp('Page.reload', { ignoreCache: true });
    const persistRes = await cdp('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        for (let i = 0; i < 60; i++) {
          if (document.querySelector('#source-svg-panel [data-dxf-symbol-svg]') && Number(document.getElementById('source-svg-panel')?.dataset.svgScale || 0) > 1.05) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        return {
          persistedScale: Number(document.getElementById('source-svg-panel')?.dataset.svgScale || 0),
          hudOpenPersisted: Boolean(document.querySelector('.source-data-overlay')?.open),
        };
      })()`,
    });
    assert.ok(persistRes.result.value.persistedScale > 1.05, `Expected persisted zoom > 1.05 after reload, got ${persistRes.result.value.persistedScale}`);
    assert.equal(persistRes.result.value.hudOpenPersisted, true, 'Expected Spec HUD open state to persist across reload');

    // Dedicated Mobile UI Verification (390x844 touch viewport)
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp('Page.navigate', { url: `${appOrigin}/pipetools/index.html?fresh=1` });
    const mobileRes = await cdp('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        localStorage.removeItem('pipetools.mobile.pane.v1');
        location.reload();
        await new Promise((r) => setTimeout(r, 80));
        return 'reloading';
      })()`,
    }).catch(() => null);
    void mobileRes;
    await new Promise((r) => setTimeout(r, 900));
    const mobileCheck = await cdp('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        for (let i = 0; i < 60; i++) {
          if (document.querySelector('#table-frame tr[data-row-id]') && document.querySelector('#source-svg-panel [data-dxf-symbol-svg]')) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        const barVisible = getComputedStyle(document.getElementById('mobile-workbench-bar')).display !== 'none';
        const listOverflow = document.documentElement.scrollWidth - 390;
        const firstRow = document.querySelector('#table-frame tr[data-row-id]');
        firstRow?.click();
        await new Promise((r) => setTimeout(r, 200));
        const switchedToDrawing = document.querySelector('.app-shell')?.dataset.mobilePane === 'drawing';
        const svgVisible = getComputedStyle(document.getElementById('source-svg-panel')).display !== 'none';
        const drawingOverflow = document.documentElement.scrollWidth - 390;
        document.querySelector('[data-mobile-pane-btn="details"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const detailsOverflow = document.documentElement.scrollWidth - 390;
        document.querySelector('[data-module="Pipe Span"]')?.click();
        await new Promise((r) => setTimeout(r, 200));
        const spanOverflow = document.documentElement.scrollWidth - 390;
        document.querySelector('[data-module="Settings"]')?.click();
        await new Promise((r) => setTimeout(r, 150));
        const settingsOverflow = document.documentElement.scrollWidth - 390;
        return { barVisible, listOverflow, switchedToDrawing, svgVisible, drawingOverflow, detailsOverflow, spanOverflow, settingsOverflow };
      })()`,
    });
    assert.equal(mobileCheck.result.value.barVisible, true, 'Expected mobile pane switcher visible at 390px');
    assert.equal(mobileCheck.result.value.switchedToDrawing, true, 'Expected tapping row in mobile List pane to auto-switch to Drawing');
    assert.equal(mobileCheck.result.value.svgVisible, true, 'Expected Drawing panel visible on mobile after row tap');
    assert.ok(mobileCheck.result.value.listOverflow <= 2, `Mobile List overflow ${mobileCheck.result.value.listOverflow}`);
    assert.ok(mobileCheck.result.value.drawingOverflow <= 2, `Mobile Drawing overflow ${mobileCheck.result.value.drawingOverflow}`);
    assert.ok(mobileCheck.result.value.detailsOverflow <= 2, `Mobile Details overflow ${mobileCheck.result.value.detailsOverflow}`);
    assert.ok(mobileCheck.result.value.spanOverflow <= 2, `Mobile Pipe Span overflow ${mobileCheck.result.value.spanOverflow}`);
    assert.ok(mobileCheck.result.value.settingsOverflow <= 2, `Mobile Settings overflow ${mobileCheck.result.value.settingsOverflow}`);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  } finally {
    await close();
    server.close();
  }
});
