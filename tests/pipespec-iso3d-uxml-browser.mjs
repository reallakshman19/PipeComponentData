/** Headless Chromium E2E test proving Export UXML -> Clear -> Import UXML -> Solver parity in _site. */

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteRoot = process.env.PIPESPEC_SITE_ROOT ? path.resolve(root, process.env.PIPESPEC_SITE_ROOT) : path.join(root, '_site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css', '.uxml': 'application/xml', '.xml': 'application/xml' };

const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    let file = path.resolve(siteRoot, '.' + decodeURIComponent(u.pathname));
    if (u.pathname.endsWith('/')) file = path.join(file, 'index.html');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch { res.writeHead(404); res.end('Not Found'); }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/pipetools/index.html?fresh=1`;
const browser = await chromium.launch({ headless: true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, acceptDownloads: true });
  const press = selector=>pressIsoControl(page,selector,false);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.click('[data-module="3D Iso Draw"]');
  await page.waitForSelector('#iso3d-svg');

  await press('[data-iso-action="sample"]');
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForSelector('.iso-kpi-row');
  const kpiBefore = (await page.locator('.iso-kpi-row').textContent()).trim();

  // Real browser Export UXML download
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    press('[data-iso-export-uxml]'),
  ]);
  const dlPath = await download.path();
  const uxmlBytes = await readFile(dlPath, 'utf8');
  assert.ok(uxmlBytes.includes('schemaVersion="uxml-topology-v1"'), 'Downloaded file should contain valid UXML');
  assert.ok(uxmlBytes.includes('piping-adapter/v1'), 'Exported UXML should use WT01 piping-adapter/v1 schema');
  assert.ok(uxmlBytes.includes('uxml-axes/1'), 'Browser download must declare its canonical axes');

  // Clear sketch (requires Edit Mode) then re-import exact downloaded UXML file (3 pipes + 2 1.5D elbows = 5 segs)
  assert.equal(await page.locator('[data-iso-action="clear"]').isDisabled(), true, 'Clear must be locked in View Mode');
  await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
  await press('[data-iso-action="clear"]');
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg [data-seg-id]').length === 0);
  await page.setInputFiles('[data-iso-uxml-file]', dlPath);
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg [data-seg-id]').length === 5);
  assert.equal(await page.locator('#iso3d-svg path.iso-elbow-arc').count(), 2);
  const bannerOk = await page.textContent('.iso-banner');
  assert.match(bannerOk, /Imported UXML/);

  // Re-solve restored model and verify identical KPIs
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForSelector('.iso-kpi-row');
  const kpiAfter = (await page.locator('.iso-kpi-row').textContent()).trim();
  assert.equal(kpiAfter, kpiBefore, 'Solver KPIs must remain identical after browser UXML round-trip');

  // Negative E2E check: malformed XML shows error banner without crashing app
  await page.setInputFiles('[data-iso-uxml-file]', { name: 'bad.uxml', mimeType: 'text/xml', buffer: Buffer.from('corrupt') });
  await page.waitForSelector('.iso-banner.is-err');
  const errTxt = await page.textContent('.iso-banner.is-err');
  assert.match(errTxt, /Invalid UXML/i);

  // WT01 preserves its source spring but cannot solve until the test supplies stiffness.
  await press('[data-iso-action="wt01"]');
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg [data-seg-id]').length === 39);
  assert.equal(await page.locator('#iso3d-svg path.iso-elbow-arc').count(), 4);
  if (await page.locator('[data-iso-run-solve]').count() === 0) await press('[data-iso-open="solver"]');
  assert.equal(await page.locator('[data-iso-run-solve]').isDisabled(),true);
  await press('[data-iso-open="support"]');
  const springNode = await page.locator('[data-iso-sup-node] option').filter({hasText:'Spring'}).getAttribute('value');
  await page.locator('[data-iso-sup-node]').selectOption(springNode);
  await page.locator('[data-sup="stiffnessNPerMm"]').fill('2000');
  await press('[data-iso-support-preset="SPRING"]');
  await page.locator('[data-iso-sup-node]').selectOption('N33');
  await page.locator('[data-iso-gap-axis="Y"] [data-iso-gap-side="neg"] [data-iso-gap-mode]').selectOption('gap');
  await page.locator('[data-iso-gap-axis="Y"] [data-iso-gap-side="pos"] [data-iso-gap-mode]').selectOption('gap');
  await page.locator('[data-iso-gap-value="Y-neg"]').fill('3');
  await page.locator('[data-iso-gap-value="Y-pos"]').fill('3');
  await press('[data-iso-apply-gaps]');
  await press('[data-iso-open="solver"]');
  await press('[data-iso-run-solve]');
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]') && /MPa/.test(document.querySelector('.iso-kpi-row')?.textContent || ''));
  const wtKpi = (await page.locator('.iso-kpi-row').textContent()).trim();

  // Pipe Rack (Section Designer L1) import -> solve -> Export WT01 UXML -> Clear -> Re-import parity
  await (await revealIsoControl(page.locator('[data-iso-rack-import]'))).selectOption('L1');
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg path.iso-elbow-arc').length === 4);
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]') && /MPa/.test(document.querySelector('.iso-kpi-row')?.textContent || ''));
  const rackKpiBefore = (await page.locator('.iso-kpi-row').textContent()).trim();
  const [rackDl] = await Promise.all([page.waitForEvent('download'), press('[data-iso-export-uxml]')]);
  const rackDlPath = await rackDl.path();
  const rackXml = await readFile(rackDlPath, 'utf8');
  assert.ok(rackXml.includes('piping-adapter/v1') && rackXml.includes('TEMPERATURE-1'));
  await press('[data-iso-action="clear"]');
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg [data-seg-id]').length === 0);
  await page.setInputFiles('[data-iso-uxml-file]', rackDlPath);
  await page.waitForFunction(() => document.querySelectorAll('#iso3d-svg path.iso-elbow-arc').length === 4);
  if (await page.locator('[data-iso-run-solve]').count() === 0) await page.click('[data-iso-open="solver"]');
  await page.click('[data-iso-run-solve]');
  await page.waitForFunction(() => !document.querySelector('[data-iso-cancel-solve]') && /MPa/.test(document.querySelector('.iso-kpi-row')?.textContent || ''));
  assert.equal((await page.locator('.iso-kpi-row').textContent()).trim(), rackKpiBefore, 'Pipe Rack UXML round-trip solver KPIs must match');

  // Formula Trace Watermark ("Preview only" grey 0.7 opacity) & No-Select lock across Pipe Span & Analysis
  await page.click('[data-module="Pipe Span"]');
  await page.click('[data-span-result="formula"]');
  const spanTrace = await page.evaluate(() => {
    const f = document.querySelector('[data-span-result-panel="formula"] [data-formula-trace-frame]');
    const wm = f?.querySelector('.formula-trace-watermark');
    const td = f?.querySelector('td');
    const s = wm ? getComputedStyle(wm) : null;
    const tds = td ? getComputedStyle(td) : null;
    let prevented = false;
    if (td) td.addEventListener('selectstart', (e) => { prevented = e.defaultPrevented; });
    const ev = new Event('selectstart', { cancelable: true, bubbles: true });
    td?.dispatchEvent(ev);
    return { text: wm?.textContent, opacity: s?.opacity, color: s?.color, tdSelect: tds?.userSelect || tds?.webkitUserSelect, prevented: ev.defaultPrevented };
  });
  assert.equal(spanTrace.text, 'Preview only');
  assert.equal(spanTrace.opacity, '0.7');
  assert.equal(spanTrace.tdSelect, 'none');
  assert.equal(spanTrace.prevented, true);

  await page.click('[data-span-mode="report"]');
  assert.equal(await page.locator('#span-mode-report [data-formula-trace-frame] .formula-trace-watermark').count(), 3);

  await page.click('[data-module="2D Bundle Calc"]');
  await page.click('[data-bundle-nav="screening2d"]');
  await page.click('[data-n3-section="screening-formula"] summary');
  const scrTrace = await page.evaluate(() => {
    const f = document.querySelector('[data-n3-section="screening-formula"] [data-formula-trace-frame]');
    const wm = f?.querySelector('.formula-trace-watermark');
    const td = f?.querySelector('td');
    const s = wm ? getComputedStyle(wm) : null;
    const tds = td ? getComputedStyle(td) : null;
    return { text: wm?.textContent, opacity: s?.opacity, tdSelect: tds?.userSelect || tds?.webkitUserSelect };
  });
  assert.equal(scrTrace.text, 'Preview only');
  assert.equal(scrTrace.opacity, '0.7');
  assert.equal(scrTrace.tdSelect, 'none');

  console.log(JSON.stringify({ ok: true, kpiBefore, kpiAfter, wtKpi, rackKpiBefore, uxmlBytesLength: uxmlBytes.length }));
} finally {
  await browser.close();
  server.close();
}
