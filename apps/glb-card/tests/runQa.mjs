import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { ensureFixtures } from './generateFixtures.mjs';

const DEV_URL = process.env.QA_DEV_URL || 'http://localhost:5173/';
const OUT_DIR = path.resolve(process.cwd(), 'tests', 'qa-artifacts');
const SHOTS_DIR = path.join(OUT_DIR, 'screenshots');
const DOWNLOADS_DIR = path.join(OUT_DIR, 'downloads');

fs.mkdirSync(SHOTS_DIR, { recursive: true });
fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail });
  const tag = pass ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${name}: ${detail}`);
}

function assertCondition(cond, msg) {
  if (!cond) throw new Error(msg);
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  return PNG.sync.read(buf);
}

function computeRegionVariance(png, x0, y0, w, h) {
  let count = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumR2 = 0;
  let sumG2 = 0;
  let sumB2 = 0;
  let nonBlack = 0;

  for (let y = y0; y < y0 + h; y += 2) {
    for (let x = x0; x < x0 + w; x += 2) {
      const idx = (png.width * y + x) << 2;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      sumR2 += r * r;
      sumG2 += g * g;
      sumB2 += b * b;
      if (r > 18 || g > 18 || b > 18) nonBlack++;
      count++;
    }
  }
  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;
  const varR = sumR2 / count - meanR * meanR;
  const varG = sumG2 / count - meanG * meanG;
  const varB = sumB2 / count - meanB * meanB;
  return {
    variance: (varR + varG + varB) / 3,
    nonBlackRatio: nonBlack / count,
    meanRgb: [Math.round(meanR), Math.round(meanG), Math.round(meanB)],
  };
}

function computePngDiffMean(pathA, pathB) {
  const a = decodePng(pathA);
  const b = decodePng(pathB);
  const len = Math.min(a.data.length, b.data.length);
  let diffSum = 0;
  let pxCount = 0;
  for (let i = 0; i < len; i += 16) {
    diffSum +=
      Math.abs(a.data[i] - b.data[i]) +
      Math.abs(a.data[i + 1] - b.data[i + 1]) +
      Math.abs(a.data[i + 2] - b.data[i + 2]);
    pxCount += 3;
  }
  return diffSum / pxCount;
}

async function runQa() {
  // 0. Ensure synthetic fixtures exist
  const fixturesDir = await ensureFixtures(DEV_URL);
  const sampleRelic = path.join(fixturesDir, 'sample_relic.glb');
  const tinyGlb = path.join(fixturesDir, 'tiny_005m.glb');
  const hugeGlb = path.join(fixturesDir, 'huge_15m.glb');
  const dracoGlb = path.join(fixturesDir, 'draco_stub.glb');
  const invalidTxt = path.join(fixturesDir, 'invalid.txt');

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  const summaryData = {
    screenshots: {},
    pngAudit: null,
    holoHtmlAudit: null,
    webmAudit: null,
    ndcBounds: {},
    memory: {},
    consoleErrors,
    pageErrors,
  };

  try {
    // =========================================================================
    // 1. Cold load + Welcome modal dismissal + Demo_Aegis_Core check
    // =========================================================================
    await page.goto(DEV_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__glbCardDebug), { timeout: 10000 });

    // Dismiss welcome modal if present
    const startBtn = page.getByRole('button', { name: /Start creating/i });
    if (await startBtn.isVisible()) {
      await startBtn.click();
    }
    await page.waitForTimeout(500);

    const coldInfo = await page.evaluate(() => ({
      state: window.__glbCardDebug.getCardState(),
      model: window.__glbCardDebug.getModelInfo(),
      memory: window.__glbCardDebug.getMemory(),
      caps: window.__glbCardDebug.getExportCapabilities(),
    }));

    const coldShot = path.join(SHOTS_DIR, '01-cold-load.png');
    await page.screenshot({ path: coldShot });
    summaryData.screenshots.coldLoad = coldShot;

    assertCondition(coldInfo.model.triangleCount > 500, 'Demo_Aegis_Core should have > 500 tris');
    assertCondition(coldInfo.model.meshCount >= 6, 'Demo_Aegis_Core should have >= 6 meshes');
    assertCondition(consoleErrors.length === 0 && pageErrors.length === 0, 'Zero errors on cold load');
    record(
      'Cold Load (Demo_Aegis_Core)',
      true,
      `tris=${coldInfo.model.triangleCount}, meshes=${coldInfo.model.meshCount}, rarity=${coldInfo.state.rarity}, consoleErrors=0`
    );

    // =========================================================================
    // 2. Tilt & Foil visual check (Auto-Sway off, setTilt, pointer sweep, mouseleave)
    // =========================================================================
    const autoSwayBtn = page.getByRole('button', { name: 'Auto-Sway' });
    if ((await autoSwayBtn.getAttribute('aria-pressed')) === 'true') {
      await autoSwayBtn.click();
    }
    await page.waitForTimeout(150);

    // Test setTilt clamping and deterministic screenshots
    await page.evaluate(() => window.__glbCardDebug.setTilt(-14, 14));
    await page.waitForTimeout(120);
    const tiltAState = await page.evaluate(() => window.__glbCardDebug.getCardState().tilt);
    const tiltAShot = path.join(SHOTS_DIR, '02-tilt-neg14-pos14.png');
    await page.screenshot({ path: tiltAShot });
    summaryData.screenshots.tiltA = tiltAShot;

    await page.evaluate(() => window.__glbCardDebug.setTilt(14, -14));
    await page.waitForTimeout(120);
    const tiltBState = await page.evaluate(() => window.__glbCardDebug.getCardState().tilt);
    const tiltBShot = path.join(SHOTS_DIR, '03-tilt-pos14-neg14.png');
    await page.screenshot({ path: tiltBShot });
    summaryData.screenshots.tiltB = tiltBShot;

    // Clamping test beyond ±16°
    await page.evaluate(() => window.__glbCardDebug.setTilt(45, -45));
    const clampedState = await page.evaluate(() => window.__glbCardDebug.getCardState().tilt);

    const tiltDiff = computePngDiffMean(tiltAShot, tiltBShot);

    // Real pointer hover sweep & mouseleave relaxation
    const cardBox = await page.locator('section[aria-label="Interactive 3D Card Stage"] .aspect-\\[5\\/7\\]').boundingBox();
    assertCondition(Boolean(cardBox), 'Card bounding box not found');
    await page.mouse.move(cardBox.x + cardBox.width * 0.15, cardBox.y + cardBox.height * 0.2, { steps: 6 });
    await page.waitForTimeout(350);
    const hoverTilt = await page.evaluate(() => window.__glbCardDebug.getCardState().tilt);

    // Move mouse outside card (mouseleave) and allow smooth relaxation
    await page.mouse.move(10, 10, { steps: 4 });
    await page.waitForTimeout(900);
    const relaxedTilt = await page.evaluate(() => window.__glbCardDebug.getCardState().tilt);

    const tiltPass =
      Math.abs(tiltAState.rx - -14) < 0.1 &&
      Math.abs(tiltAState.ry - 14) < 0.1 &&
      Math.abs(tiltBState.rx - 14) < 0.1 &&
      Math.abs(tiltBState.ry - -14) < 0.1 &&
      clampedState.rx === 16 &&
      clampedState.ry === -16 &&
      tiltDiff > 1.5 &&
      Math.hypot(hoverTilt.rx, hoverTilt.ry) > 3 &&
      Math.hypot(relaxedTilt.rx, relaxedTilt.ry) < 1.2;

    record(
      'Tilt & Foil Visual Check',
      tiltPass,
      `clamped=(${clampedState.rx},${clampedState.ry}), glareDiff=${tiltDiff.toFixed(2)}, hover=(${hoverTilt.rx.toFixed(1)},${hoverTilt.ry.toFixed(1)}), relaxed=(${relaxedTilt.rx.toFixed(2)},${relaxedTilt.ry.toFixed(2)})`
    );

    // =========================================================================
    // 3. Interaction mode toggle (Model Orbit vs Card Tilt)
    // =========================================================================
    const orbitBtn = page.getByRole('button', { name: 'Model Orbit' });
    await orbitBtn.click();
    await page.waitForTimeout(200);
    const orbitModeBefore = await page.evaluate(() => window.__glbCardDebug.getCardState().mode);

    // Drag inside artwork window
    const cx = cardBox.x + cardBox.width * 0.5;
    const cy = cardBox.y + cardBox.height * 0.42;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 95, cy - 35, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const tiltDuringOrbit = await page.evaluate(() => window.__glbCardDebug.getCardState().tilt);

    // Switch back to Card Tilt
    await orbitBtn.click();
    await page.waitForTimeout(150);
    const modeAfter = await page.evaluate(() => window.__glbCardDebug.getCardState().mode);

    const orbitPass =
      orbitModeBefore === 'orbit' &&
      modeAfter === 'tilt' &&
      Math.abs(tiltDuringOrbit.rx) < 0.5 &&
      Math.abs(tiltDuringOrbit.ry) < 0.5;

    record(
      'Interaction Mode Toggle (Orbit vs Tilt)',
      orbitPass,
      `orbitMode=${orbitModeBefore}, tiltWhileOrbiting=(${tiltDuringOrbit.rx.toFixed(2)},${tiltDuringOrbit.ry.toFixed(2)}), restored=${modeAfter}`
    );

    // =========================================================================
    // 4. Presets & metadata cycling (Mint Edition, Holo + Cyber Grid, etc.)
    // =========================================================================
    await page.getByRole('button', { name: 'Reset View' }).click();
    await page.waitForTimeout(150);

    const raritySection = page.locator('aside section').nth(0);
    const backdropSection = page.locator('aside section').nth(1);

    for (const label of ['Common', 'Rare', 'Holo', 'Ultra', 'Mint']) {
      await raritySection.getByRole('button', { name: label, exact: true }).click();
      await page.waitForTimeout(80);
    }
    // Capture Mint Edition screenshot with slight deterministic tilt
    await page.evaluate(() => window.__glbCardDebug.setTilt(-6, 8));
    await page.waitForTimeout(120);
    const mintShot = path.join(SHOTS_DIR, '04-mint-edition.png');
    await page.screenshot({ path: mintShot });
    summaryData.screenshots.mintEdition = mintShot;

    // Switch to Holo + Cyber Grid and capture
    await raritySection.getByRole('button', { name: 'Holo', exact: true }).click();
    await backdropSection.getByRole('button', { name: 'Cyber' }).click();
    await page.evaluate(() => window.__glbCardDebug.setTilt(-8, 10));
    await page.waitForTimeout(120);
    const holoCyberShot = path.join(SHOTS_DIR, '05-holo-cyber-grid.png');
    await page.screenshot({ path: holoCyberShot });
    summaryData.screenshots.holoCyber = holoCyberShot;

    // Also test Solar Gold backdrop
    await backdropSection.getByRole('button', { name: 'Solar' }).click();
    await page.waitForTimeout(80);
    const presetCheck = await page.evaluate(() => window.__glbCardDebug.getCardState());
    record(
      'Presets & Backdrops Cycling',
      presetCheck.rarity === 'holo' && presetCheck.backdrop === 'solar',
      `cycled all rarities + Cyber Grid / Solar Gold (active=${presetCheck.rarity}/${presetCheck.backdrop})`
    );

    // =========================================================================
    // 5. Fixture upload (sample_relic.glb) & Auto-Fill from GLB
    // =========================================================================
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(sampleRelic);
    await page.waitForFunction(
      () => window.__glbCardDebug.getModelInfo().meshCount === 4,
      { timeout: 8000 }
    );
    await page.waitForTimeout(200);

    // Override stat 1 then click Auto-Fill from GLB to verify sync button works
    await page.getByLabel('Stat 1 value').fill('999');
    await page.getByRole('button', { name: 'Auto-Fill from GLB' }).click();
    await page.waitForTimeout(150);

    const relicCheck = await page.evaluate(() => ({
      state: window.__glbCardDebug.getCardState(),
      model: window.__glbCardDebug.getModelInfo(),
    }));

    const expectedParts = String(relicCheck.model.meshCount);
    const expectedSize = `${relicCheck.model.sizeMeters.max.toFixed(2)}m`;
    const relicPass =
      relicCheck.state.stats[0].label === 'TRIS' &&
      relicCheck.state.stats[1].label === 'PARTS' &&
      relicCheck.state.stats[1].value === expectedParts &&
      relicCheck.state.stats[2].label === 'SIZE' &&
      relicCheck.state.stats[2].value === expectedSize;

    record(
      'Fixture Upload & Auto-Fill Stats (sample_relic.glb)',
      relicPass,
      `TRIS=${relicCheck.state.stats[0].value} (raw ${relicCheck.model.triangleCount}), PARTS=${relicCheck.state.stats[1].value}, SIZE=${relicCheck.state.stats[2].value}`
    );

    // =========================================================================
    // 6. Extreme scale framing (tiny_005m.glb and huge_15m.glb)
    // =========================================================================
    await fileInput.setInputFiles(tinyGlb);
    await page.waitForFunction(
      () => window.__glbCardDebug.getModelInfo().sizeMeters.max < 0.1,
      { timeout: 8000 }
    );
    await page.evaluate(() => window.__glbCardDebug.setTilt(0, 0));
    await page.waitForTimeout(200);
    const tinyInfo = await page.evaluate(() => window.__glbCardDebug.getModelInfo());
    const tinyShot = path.join(SHOTS_DIR, '06-tiny-005m.png');
    await page.screenshot({ path: tinyShot });
    summaryData.screenshots.tiny005m = tinyShot;
    summaryData.ndcBounds.tiny_005m = tinyInfo.ndcBounds;

    const tinyInBounds =
      tinyInfo.ndcBounds.minX >= -1 &&
      tinyInfo.ndcBounds.maxX <= 1 &&
      tinyInfo.ndcBounds.minY >= -1 &&
      tinyInfo.ndcBounds.maxY <= 1 &&
      tinyInfo.ndcBounds.minZ >= -1 &&
      tinyInfo.ndcBounds.maxZ <= 1;

    await fileInput.setInputFiles(hugeGlb);
    await page.waitForFunction(
      () => window.__glbCardDebug.getModelInfo().sizeMeters.max > 10,
      { timeout: 8000 }
    );
    await page.evaluate(() => window.__glbCardDebug.setTilt(0, 0));
    await page.waitForTimeout(200);
    const hugeInfo = await page.evaluate(() => window.__glbCardDebug.getModelInfo());
    const hugeShot = path.join(SHOTS_DIR, '07-huge-15m.png');
    await page.screenshot({ path: hugeShot });
    summaryData.screenshots.huge15m = hugeShot;
    summaryData.ndcBounds.huge_15m = hugeInfo.ndcBounds;

    const hugeInBounds =
      hugeInfo.ndcBounds.minX >= -1 &&
      hugeInfo.ndcBounds.maxX <= 1 &&
      hugeInfo.ndcBounds.minY >= -1 &&
      hugeInfo.ndcBounds.maxY <= 1 &&
      hugeInfo.ndcBounds.minZ >= -1 &&
      hugeInfo.ndcBounds.maxZ <= 1;

    record(
      'Extreme Scale Framing (0.05m & 15m)',
      tinyInBounds && hugeInBounds,
      `tiny=${tinyInfo.sizeMeters.max.toFixed(3)}m NDC X[${tinyInfo.ndcBounds.minX.toFixed(2)},${tinyInfo.ndcBounds.maxX.toFixed(2)}] Y[${tinyInfo.ndcBounds.minY.toFixed(2)},${tinyInfo.ndcBounds.maxY.toFixed(2)}] Z[${tinyInfo.ndcBounds.minZ.toFixed(2)},${tinyInfo.ndcBounds.maxZ.toFixed(2)}] | huge=${hugeInfo.sizeMeters.max.toFixed(1)}m NDC X[${hugeInfo.ndcBounds.minX.toFixed(2)},${hugeInfo.ndcBounds.maxX.toFixed(2)}] Y[${hugeInfo.ndcBounds.minY.toFixed(2)},${hugeInfo.ndcBounds.maxY.toFixed(2)}] Z[${hugeInfo.ndcBounds.minZ.toFixed(2)},${hugeInfo.ndcBounds.maxZ.toFixed(2)}]`
    );

    // Reload Demo_Aegis_Core + Mint Edition + Mint Frost for Export & Long-Text/XSS tests
    await page.getByRole('button', { name: /Load Demo Model|Demo/i }).click();
    await page.waitForFunction(
      () => window.__glbCardDebug.getModelInfo().meshCount >= 6,
      { timeout: 8000 }
    );
    await raritySection.getByRole('button', { name: 'Mint', exact: true }).click();
    await backdropSection.getByRole('button', { name: 'Mint' }).click();
    await page.waitForTimeout(150);

    // =========================================================================
    // 7. Long text & XSS escaping check
    // =========================================================================
    const longTitle = 'Ancient Clockwork Guardian of the Northern Sanctum';
    const xssPayload = '<script>alert(1)</script>"test"';
    await page.locator('#input-title').fill(longTitle);
    await page.locator('#input-subtitle').fill(xssPayload);
    await page.getByLabel('Stat 1 value').fill('<script>x</script>');
    await page.evaluate(() => window.__glbCardDebug.setTilt(-6, 8));
    await page.waitForTimeout(180);

    const longTextShot = path.join(SHOTS_DIR, '08-long-text-xss.png');
    await page.screenshot({ path: longTextShot });
    summaryData.screenshots.longTextXss = longTextShot;

    const overflowCheck = await page.evaluate(() => {
      const card = document.querySelector('section[aria-label="Interactive 3D Card Stage"] .aspect-\\[5\\/7\\]');
      if (!card) return { ok: false };
      const cRect = card.getBoundingClientRect();
      const titleEl = card.querySelector('.text-\\[18px\\]');
      const tRect = titleEl ? titleEl.getBoundingClientRect() : cRect;
      return {
        ok: tRect.right <= cRect.right + 1 && tRect.left >= cRect.left - 1,
        titleText: titleEl?.textContent || '',
      };
    });
    record(
      'Long Text Truncation & XSS Input Safety',
      overflowCheck.ok,
      `clampedTitle="${overflowCheck.titleText}" (len=${overflowCheck.titleText.length}), zeroCardOverflow=${overflowCheck.ok}`
    );

    // =========================================================================
    // 8. Export 1 — PNG Card Audit (1000 x 1400 + artwork RGB variance)
    // =========================================================================
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.getByRole('button', { name: 'Export PNG' }).click(),
    ]);
    const pngPath = path.join(DOWNLOADS_DIR, pngDownload.suggestedFilename());
    await pngDownload.saveAs(pngPath);
    const pngDecoded = decodePng(pngPath);
    // Artwork window on 1000x1400 card: x ~ 80..920, y ~ 140..840
    const artStats = computeRegionVariance(pngDecoded, 180, 220, 640, 560);
    const pngPass =
      pngDecoded.width === 1000 &&
      pngDecoded.height === 1400 &&
      artStats.variance > 80 &&
      artStats.nonBlackRatio > 0.25;
    summaryData.pngAudit = {
      path: pngPath,
      width: pngDecoded.width,
      height: pngDecoded.height,
      bytes: fs.statSync(pngPath).size,
      variance: Number(artStats.variance.toFixed(1)),
      nonBlackRatio: Number(artStats.nonBlackRatio.toFixed(3)),
    };
    record(
      'Export 1 — PNG Card Audit',
      pngPass,
      `${pngDecoded.width}×${pngDecoded.height} (${(summaryData.pngAudit.bytes / 1024).toFixed(0)} KB), artVariance=${artStats.variance.toFixed(1)}, nonBlack=${(artStats.nonBlackRatio * 100).toFixed(1)}%`
    );

    // =========================================================================
    // 9. Export 2 — Standalone Holo HTML Audit (Offline + XSS + file:// interactive check)
    // =========================================================================
    const [htmlDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.getByRole('button', { name: 'Holo HTML' }).click(),
    ]);
    const htmlPath = path.join(DOWNLOADS_DIR, htmlDownload.suggestedFilename());
    await htmlDownload.saveAs(htmlPath);
    const htmlContent = fs.readFileSync(htmlPath, 'utf8');

    const hasExternalAsset = /<(script|link|img)\b[^>]*(?:src|href)\s*=\s*["']https?:\/\//i.test(htmlContent);
    const hasBase64Png = htmlContent.includes('data:image/png;base64,');
    const hasRawInjectedScript = htmlContent.includes('<script>alert(1)</script>');
    const hasEscapedPayload = htmlContent.includes('&lt;script&gt;alert(1)&lt;/script&gt;');

    // Open exported .html via file:// in a fresh Playwright page
    const offlinePage = await context.newPage();
    const offlineErrors = [];
    let alertFired = false;
    offlinePage.on('console', (m) => {
      if (m.type() === 'error') offlineErrors.push(m.text());
    });
    offlinePage.on('pageerror', (e) => offlineErrors.push(e.message));
    offlinePage.on('dialog', async (d) => {
      alertFired = true;
      await d.dismiss();
    });

    await offlinePage.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
    await offlinePage.waitForTimeout(250);

    const imgMetrics = await offlinePage.evaluate(() => {
      const img = document.querySelector('img.card-img');
      return {
        complete: Boolean(img?.complete),
        naturalWidth: img?.naturalWidth ?? 0,
        naturalHeight: img?.naturalHeight ?? 0,
      };
    });

    const cardOfflineBox = await offlinePage.locator('#card').boundingBox();
    const transformBefore = await offlinePage.evaluate(
      () => getComputedStyle(document.getElementById('card')).transform
    );
    await offlinePage.mouse.move(
      cardOfflineBox.x + cardOfflineBox.width * 0.12,
      cardOfflineBox.y + cardOfflineBox.height * 0.15,
      { steps: 6 }
    );
    await offlinePage.waitForTimeout(350);
    const transformAfter = await offlinePage.evaluate(
      () => getComputedStyle(document.getElementById('card')).transform
    );
    await offlinePage.close();
    await page.bringToFront();
    await page.waitForTimeout(150);

    const htmlPass =
      !hasExternalAsset &&
      hasBase64Png &&
      !hasRawInjectedScript &&
      hasEscapedPayload &&
      !alertFired &&
      offlineErrors.length === 0 &&
      imgMetrics.naturalWidth === 1000 &&
      imgMetrics.naturalHeight === 1400 &&
      transformAfter !== 'none' &&
      transformAfter !== transformBefore;

    summaryData.holoHtmlAudit = {
      path: htmlPath,
      bytes: fs.statSync(htmlPath).size,
      externalAssets: hasExternalAsset,
      hasBase64Png,
      xssEscaped: hasEscapedPayload && !hasRawInjectedScript && !alertFired,
      offlineImg: `${imgMetrics.naturalWidth}x${imgMetrics.naturalHeight}`,
      tiltWorksOffline: transformAfter !== 'none' && transformAfter !== transformBefore,
      offlineErrors,
    };
    record(
      'Export 2 — Standalone Holo HTML Audit',
      htmlPass,
      `offlineZeroCDN=${!hasExternalAsset}, xssEscaped=${summaryData.holoHtmlAudit.xssEscaped}, fileImg=${summaryData.holoHtmlAudit.offlineImg}, pointerTilt=${summaryData.holoHtmlAudit.tiltWorksOffline}`
    );

    // =========================================================================
    // 10. Export 3 — WebM Loop Audit (750x1050, EBML header 1A 45 DF A3, >10KB)
    // =========================================================================
    const webmCap = await page.evaluate(
      () => window.__glbCardDebug.getExportCapabilities().supportedWebMMime
    );
    if (webmCap) {
      const startWebm = Date.now();
      let webmDownload = null;
      const dlPromise = page
        .waitForEvent('download', { timeout: 18000 })
        .then((d) => {
          webmDownload = d;
          return d;
        })
        .catch(() => null);
      await page.getByRole('button', { name: 'WebM Loop' }).click();
      await dlPromise;
      if (!webmDownload) {
        const btnTxt = await page.locator('header').textContent();
        const toasts = await page.locator('[role="status"]').allTextContents();
        throw new Error(`WebM download did not fire within 18s. toasts=${JSON.stringify(toasts)} header=${btnTxt}`);
      }
      const webmPath = path.join(DOWNLOADS_DIR, webmDownload.suggestedFilename());
      await webmDownload.saveAs(webmPath);
      const elapsedMs = Date.now() - startWebm;
      const webmBuf = fs.readFileSync(webmPath);
      const headerHex = webmBuf.subarray(0, 4).toString('hex').toUpperCase();
      const validEbml = headerHex === '1A45DFA3';
      const webmPass = webmBuf.length > 10_000 && validEbml && elapsedMs < 15_000;

      summaryData.webmAudit = {
        supportedMime: webmCap,
        path: webmPath,
        bytes: webmBuf.length,
        ebmlHeader: headerHex,
        elapsedMs,
      };
      record(
        'Export 3 — WebM Loop Audit',
        webmPass,
        `mime=${webmCap}, size=${(webmBuf.length / 1024).toFixed(1)} KB, EBML=${headerHex}, time=${(elapsedMs / 1000).toFixed(1)}s`
      );
    } else {
      await page.getByRole('button', { name: 'WebM Loop' }).click();
      const toast = page.locator('[role="status"]').last();
      await toast.waitFor({ state: 'visible', timeout: 5000 });
      const toastText = await toast.textContent();
      summaryData.webmAudit = { supportedMime: null, fallbackToast: toastText };
      record('Export 3 — WebM Loop Audit (Graceful Fallback)', true, `toast="${toastText}"`);
    }

    // =========================================================================
    // 11. Error Handling (invalid.txt & draco_stub.glb — intact model + toast < 5s)
    // =========================================================================
    // Reset title to a known custom string so we verify edits remain intact!
    await page.locator('#input-title').fill('Keep My Edits');
    const beforeErrState = await page.evaluate(() => ({
      title: window.__glbCardDebug.getCardState().title,
      tris: window.__glbCardDebug.getModelInfo().triangleCount,
    }));

    // Upload invalid.txt
    await fileInput.setInputFiles(invalidTxt);
    const invalidToast = page.locator('[role="status"]').filter({ hasText: /Unsupported|Invalid|\.glb/i }).last();
    await invalidToast.waitFor({ state: 'visible', timeout: 5000 });
    const invalidToastMsg = await invalidToast.textContent();
    await invalidToast.getByRole('button', { name: 'Dismiss notification' }).click();

    // Upload draco_stub.glb
    await fileInput.setInputFiles(dracoGlb);
    const dracoToast = page.locator('[role="status"]').filter({ hasText: /Draco|compression/i }).last();
    await dracoToast.waitFor({ state: 'visible', timeout: 5000 });
    const dracoToastMsg = await dracoToast.textContent();
    await dracoToast.getByRole('button', { name: 'Dismiss notification' }).click();

    const afterErrState = await page.evaluate(() => ({
      title: window.__glbCardDebug.getCardState().title,
      tris: window.__glbCardDebug.getModelInfo().triangleCount,
    }));

    const errPass =
      Boolean(invalidToastMsg) &&
      /draco|compression/i.test(dracoToastMsg || '') &&
      afterErrState.title === beforeErrState.title &&
      afterErrState.tris === beforeErrState.tris &&
      pageErrors.length === 0;

    record(
      'Error Handling (invalid.txt & draco_stub.glb)',
      errPass,
      `invalidToast=OK, dracoToast="${(dracoToastMsg || '').slice(0, 62)}...", modelAndEditsIntact=${afterErrState.title === beforeErrState.title && afterErrState.tris === beforeErrState.tris}`
    );

    // =========================================================================
    // 12. Responsive Resize (1440x900 & 900x700 — 5:7 aspect ratio & zero overflow)
    // =========================================================================
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(250);
    const box1440 = await page.locator('section[aria-label="Interactive 3D Card Stage"] .aspect-\\[5\\/7\\]').boundingBox();
    const ratio1440 = box1440.width / box1440.height;
    const shot1440 = path.join(SHOTS_DIR, '09-responsive-1440x900.png');
    await page.screenshot({ path: shot1440 });
    summaryData.screenshots.resp1440 = shot1440;

    await page.setViewportSize({ width: 900, height: 700 });
    await page.waitForTimeout(300);
    const box900 = await page.locator('section[aria-label="Interactive 3D Card Stage"] .aspect-\\[5\\/7\\]').boundingBox();
    const toolbar900 = await page.getByRole('toolbar', { name: 'Stage Controls' }).boundingBox();
    const stage900 = await page.locator('section[aria-label="Interactive 3D Card Stage"]').boundingBox();
    const ratio900 = box900.width / box900.height;
    const shot900 = path.join(SHOTS_DIR, '10-responsive-900x700.png');
    await page.screenshot({ path: shot900 });
    summaryData.screenshots.resp900 = shot900;

    const targetRatio = 5 / 7;
    const respPass =
      Math.abs(ratio1440 - targetRatio) < 0.03 &&
      Math.abs(ratio900 - targetRatio) < 0.03 &&
      toolbar900.x >= stage900.x - 1 &&
      toolbar900.x + toolbar900.width <= stage900.x + stage900.width + 1;

    record(
      'Responsive Resize (1440×900 & 900×700)',
      respPass,
      `ratio1440=${ratio1440.toFixed(3)} (5:7=${targetRatio.toFixed(3)}), ratio900=${ratio900.toFixed(3)}, toolbarFits900=${toolbar900.x >= stage900.x - 1 && toolbar900.x + toolbar900.width <= stage900.x + stage900.width + 1}`
    );

    // =========================================================================
    // 13. 10-Swap Memory Leak Check (swap 2 vs swap 10, waiting for each load)
    // =========================================================================
    await page.setViewportSize({ width: 1440, height: 900 });
    const swapFiles = [
      { file: sampleRelic, check: () => window.__glbCardDebug.getModelInfo().meshCount === 4 },
      { file: tinyGlb, check: () => window.__glbCardDebug.getModelInfo().sizeMeters.max < 0.1 },
      { file: hugeGlb, check: () => window.__glbCardDebug.getModelInfo().sizeMeters.max > 10 },
    ];
    let memSwap2 = null;
    let memSwap10 = null;
    const memTrace = [];

    // Use a 2-pattern on swaps 2 & 10 so both land on tinyGlb (1 mesh) for exact apples-to-apples comparison
    const swapPlan = [
      swapFiles[0], // 1: sample_relic
      swapFiles[1], // 2: tiny_005m  <-- baseline post-warmup
      swapFiles[2], // 3: huge_15m
      swapFiles[0], // 4: sample_relic
      swapFiles[1], // 5: tiny_005m
      swapFiles[2], // 6: huge_15m
      swapFiles[0], // 7: sample_relic
      swapFiles[2], // 8: huge_15m
      swapFiles[0], // 9: sample_relic
      swapFiles[1], // 10: tiny_005m <-- exact same model as swap 2!
    ];

    for (let i = 1; i <= 10; i++) {
      const target = swapPlan[i - 1];
      await fileInput.setInputFiles(target.file);
      await page.waitForFunction(target.check, { timeout: 8000 });
      await page.waitForTimeout(100);
      const mem = await page.evaluate(() => window.__glbCardDebug.getMemory());
      memTrace.push({ swap: i, ...mem });
      if (i === 2) memSwap2 = mem;
      if (i === 10) memSwap10 = mem;
    }

    summaryData.memory = { swap2: memSwap2, swap10: memSwap10, trace: memTrace };
    const memPass =
      memSwap10.geometries === memSwap2.geometries &&
      memSwap10.textures === memSwap2.textures;

    record(
      '10-Swap GPU Memory Leak Check',
      memPass,
      `swap2={geo:${memSwap2.geometries}, tex:${memSwap2.textures}} vs swap10={geo:${memSwap10.geometries}, tex:${memSwap10.textures}}`
    );

    // Final console/page error check across entire run
    record(
      'Zero Console & Page Errors Across Full Run',
      consoleErrors.length === 0 && pageErrors.length === 0,
      `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
    );
  } finally {
    await browser.close();
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'qa-report.json'),
    JSON.stringify({ results, summaryData }, null, 2),
    'utf8'
  );

  const failed = results.filter((r) => !r.pass);
  console.log(`\nQA COMPLETE: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) {
    console.error('Failed checks:', failed);
    process.exit(1);
  }
}

runQa().catch((err) => {
  console.error('QA runner failed:', err);
  process.exit(1);
});
