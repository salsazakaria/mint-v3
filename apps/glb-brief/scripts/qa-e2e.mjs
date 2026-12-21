import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(process.cwd());
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures');
const SCREENSHOTS_DIR =
  process.env.QA_SCREENSHOT_DIR ||
  path.join(ROOT, 'tests', 'screenshots');
const DEV_URL = process.env.QA_DEV_URL || 'http://127.0.0.1:5173/';

function findChromiumExecutable() {
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const base = path.join(localAppData, 'ms-playwright');
    if (fs.existsSync(base)) {
      const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium-'));
      for (const dir of dirs) {
        const candidate = path.join(base, dir, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function uploadFixture(page, filename) {
  const filePath = path.join(FIXTURES_DIR, filename);
  const input = page.locator('header input[type="file"]');
  await input.setInputFiles(filePath);
}

async function waitForFileName(page, expectedFileName, timeoutMs = 8000) {
  await page.waitForFunction(
    (name) => window.__glbBriefDebug?.getReport?.()?.fileName === name,
    expectedFileName,
    { timeout: timeoutMs },
  );
  // Let two rAFs settle for WebGL render & memory cleanup
  await page.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      ),
  );
}

async function main() {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const results = {
    checks: {},
    tokenEstimates: {},
    ndcBounds: {},
    memorySwap: {},
    downloads: {},
    screenshots: {},
    consoleErrors: [],
    pageErrors: [],
  };

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });

  // Grant clipboard write permissions for Copy Brief test
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      results.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    results.pageErrors.push(err.message || String(err));
  });

  const runCheck = async (name, fn) => {
    try {
      const detail = await fn();
      results.checks[name] = { status: 'PASS', detail: detail ?? '' };
      console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`);
    } catch (err) {
      results.checks[name] = {
        status: 'FAIL',
        detail: err instanceof Error ? err.message : String(err),
      };
      console.error(`[FAIL] ${name} — ${results.checks[name].detail}`);
    }
  };

  try {
    // 1. Cold load
    await runCheck('Cold load (Demo_Cabinet + Welcome Modal + quirks)', async () => {
      await page.goto(DEV_URL, { waitUntil: 'networkidle' });
      await waitForFileName(page, 'Demo_Cabinet.glb');

      // Dismiss Welcome modal if shown on cold visit
      const startBtn = page.getByRole('button', { name: /Start auditing/i });
      if (await startBtn.isVisible()) {
        await startBtn.click();
      }
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );

      const report = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const codes = report.diagnostics.map((d) => d.code);
      assert(codes.includes('FLOOR_OFFSET'), 'Missing FLOOR_OFFSET on Demo_Cabinet');
      assert(codes.includes('OFF_CENTER_PIVOT'), 'Missing OFF_CENTER_PIVOT on Demo_Cabinet');
      assert(codes.includes('UNNAMED_MESHES'), 'Missing UNNAMED_MESHES on Demo_Cabinet');

      // Verify diagnostics strip displays them
      const stripText = await page.locator('section[aria-label="Auto-Audit Diagnostics"]').innerText();
      assert(stripText.includes('FLOOR_OFFSET'), 'FLOOR_OFFSET not visible in strip');
      assert(stripText.includes('OFF_CENTER_PIVOT'), 'OFF_CENTER_PIVOT not visible in strip');
      assert(stripText.includes('UNNAMED_MESHES'), 'UNNAMED_MESHES not visible in strip');

      const shot = path.join(SCREENSHOTS_DIR, '01_cold_load.png');
      await page.screenshot({ path: shot });
      results.screenshots.coldLoad = shot;
      return `codes=[${codes.join(', ')}]`;
    });

    // 2. Visual helpers toggle & model isolation
    await runCheck('Visual helpers toggle & getModelInfo() isolation', async () => {
      const before = await page.evaluate(() => window.__glbBriefDebug.getModelInfo());

      // Toggle Human Ref ON (Bounds, Pivot, Grid are already ON by default)
      const humanBtn = page.locator('button[title="Human Ref (1.75m)"]');
      await humanBtn.click();
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );

      const shot = path.join(SCREENSHOTS_DIR, '02_all_helpers_on.png');
      await page.screenshot({ path: shot });
      results.screenshots.allHelpersOn = shot;

      const withAllOn = await page.evaluate(() => window.__glbBriefDebug.getModelInfo());

      // Toggle all 4 off then back to clean state (Bounds/Pivot/Grid ON, Human OFF)
      for (const title of ['Bounds Box', 'Pivot / Axes', 'Grid (1m)', 'Human Ref (1.75m)']) {
        await page.locator(`button[title="${title}"]`).click();
      }
      const withAllOff = await page.evaluate(() => window.__glbBriefDebug.getModelInfo());

      for (const title of ['Bounds Box', 'Pivot / Axes', 'Grid (1m)']) {
        await page.locator(`button[title="${title}"]`).click();
      }

      assert(
        JSON.stringify(before.sizeMeters) === JSON.stringify(withAllOn.sizeMeters) &&
          JSON.stringify(before.sizeMeters) === JSON.stringify(withAllOff.sizeMeters),
        'sizeMeters mutated by helpers',
      );
      assert(
        before.meshCount === withAllOn.meshCount &&
          before.triangleCount === withAllOn.triangleCount &&
          before.minY === withAllOn.minY,
        'meshCount/triangleCount/minY mutated by helpers',
      );
      return `size=${JSON.stringify(before.sizeMeters)}, meshes=${before.meshCount}, tris=${before.triangleCount}`;
    });

    // 3. Clean cabinet fixture
    await runCheck('Clean fixture (clean_cabinet.glb -> 0 warnings + Clean pill)', async () => {
      await uploadFixture(page, 'clean_cabinet.glb');
      await waitForFileName(page, 'clean_cabinet.glb');

      const report = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const warns = report.diagnostics.filter(
        (d) => d.severity === 'warn' || d.severity === 'error',
      );
      assert(warns.length === 0, `Expected 0 warnings, got ${JSON.stringify(warns)}`);

      const headerText = await page.locator('header').innerText();
      assert(headerText.includes('Clean'), `Header did not show Clean pill: ${headerText}`);

      const shot = path.join(SCREENSHOTS_DIR, '03_clean_cabinet.png');
      await page.screenshot({ path: shot });
      results.screenshots.cleanCabinet = shot;
      return `0 warnings, header shows Clean`;
    });

    // 4. Flawed prop fixture + Markdown escaping + JSON parse
    await runCheck('Flawed fixture (flawed_prop.glb + Markdown escaping + valid JSON)', async () => {
      await uploadFixture(page, 'flawed_prop.glb');
      await waitForFileName(page, 'flawed_prop.glb');

      const report = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const codes = report.diagnostics.map((d) => d.code);
      assert(codes.includes('FLOOR_OFFSET'), 'Expected FLOOR_OFFSET');
      assert(codes.includes('OFF_CENTER_PIVOT'), 'Expected OFF_CENTER_PIVOT');
      assert(codes.includes('UNNAMED_MESHES'), 'Expected UNNAMED_MESHES');

      // Check rendered Markdown preview escapes Part`A|Test -> Part'A\|Test
      await page.getByRole('tab', { name: 'AGENTS.md' }).click();
      const preText = await page.locator('pre').innerText();
      assert(
        preText.includes("Part'A\\|Test"),
        `Expected escaped Part'A\\|Test in Markdown preview`,
      );

      const shot = path.join(SCREENSHOTS_DIR, '04_flawed_prop.png');
      await page.screenshot({ path: shot });
      results.screenshots.flawedProp = shot;

      // Switch to JSON Manifest and verify JSON.parse() succeeds
      await page.getByRole('tab', { name: 'JSON Manifest' }).click();
      // Extract clean text without line numbers (each row has line number span + content span)
      const jsonText = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('pre code > div'));
        return rows.map((r) => r.children[1]?.textContent ?? '').join('\n');
      });
      const parsed = JSON.parse(jsonText);
      assert(
        parsed.meshes.some((m) => m.name === 'Part`A|Test'),
        'JSON Manifest missing raw special-char node name',
      );

      await page.getByRole('tab', { name: 'AGENTS.md' }).click();
      return `codes=[${codes.join(', ')}], escaped Markdown & valid JSON`;
    });

    // 5. Poly budget reactivity (single_blob_heavy.glb)
    await runCheck('Poly budget reactivity (single_blob_heavy.glb: 15k -> 50k)', async () => {
      await uploadFixture(page, 'single_blob_heavy.glb');
      await waitForFileName(page, 'single_blob_heavy.glb');

      const rep15k = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const codes15k = rep15k.diagnostics.map((d) => d.code);
      assert(codes15k.includes('SINGLE_MESH_RISK'), 'Missing SINGLE_MESH_RISK at 15k');
      assert(codes15k.includes('HIGH_POLY_BUDGET'), 'Missing HIGH_POLY_BUDGET at 15k');

      // Switch Budget dropdown to Game (50k)
      const budgetSelect = page.locator('label:has-text("BUDGET") select');
      await budgetSelect.selectOption('50000');
      await page.waitForTimeout(100);

      const rep50k = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const codes50k = rep50k.diagnostics.map((d) => d.code);
      assert(!codes50k.includes('HIGH_POLY_BUDGET'), 'HIGH_POLY_BUDGET did not clear at 50k');
      assert(codes50k.includes('SINGLE_MESH_RISK'), 'SINGLE_MESH_RISK should remain at 50k');

      // Restore 15k budget
      await budgetSelect.selectOption('15000');
      return `${rep15k.triangleCount} tris: flagged at 15k, cleared at 50k`;
    });

    // 6. Extreme scale & framing (tiny_002m.glb & huge_30m.glb)
    await runCheck('Extreme scale & NDC framing (tiny_002m.glb + huge_30m.glb)', async () => {
      await uploadFixture(page, 'tiny_002m.glb');
      await waitForFileName(page, 'tiny_002m.glb');
      const tinyRep = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const tinyInfo = await page.evaluate(() => window.__glbBriefDebug.getModelInfo());
      assert(
        tinyRep.diagnostics.some((d) => d.code === 'SCALE_ANOMALY'),
        'SCALE_ANOMALY did not fire on tiny_002m.glb',
      );
      assert(
        tinyInfo.ndcBounds && tinyInfo.ndcBounds.allInside,
        `tiny_002m.glb NDC bounds out of [-1,1]: ${JSON.stringify(tinyInfo.ndcBounds)}`,
      );
      results.ndcBounds.tiny_002m = tinyInfo.ndcBounds;
      const tinyShot = path.join(SCREENSHOTS_DIR, '05_tiny_002m.png');
      await page.screenshot({ path: tinyShot });
      results.screenshots.tiny002m = tinyShot;

      await uploadFixture(page, 'huge_30m.glb');
      await waitForFileName(page, 'huge_30m.glb');
      const hugeRep = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const hugeInfo = await page.evaluate(() => window.__glbBriefDebug.getModelInfo());
      assert(
        hugeRep.diagnostics.some((d) => d.code === 'SCALE_ANOMALY'),
        'SCALE_ANOMALY did not fire on huge_30m.glb',
      );
      assert(
        hugeInfo.ndcBounds && hugeInfo.ndcBounds.allInside,
        `huge_30m.glb NDC bounds out of [-1,1]: ${JSON.stringify(hugeInfo.ndcBounds)}`,
      );
      results.ndcBounds.huge_30m = hugeInfo.ndcBounds;
      const hugeShot = path.join(SCREENSHOTS_DIR, '06_huge_30m.png');
      await page.screenshot({ path: hugeShot });
      results.screenshots.huge30m = hugeShot;

      return `tiny allInside=${tinyInfo.ndcBounds.allInside}, huge allInside=${hugeInfo.ndcBounds.allInside}`;
    });

    // 7. Animation clips (animated_door.glb)
    await runCheck('Animation clips (animated_door.glb -> Door_Open 1.50s)', async () => {
      await uploadFixture(page, 'animated_door.glb');
      await waitForFileName(page, 'animated_door.glb');

      const rep = await page.evaluate(() => window.__glbBriefDebug.getReport());
      const animDiag = rep.diagnostics.find((d) => d.code === 'ANIMATION_CLIPS');
      assert(Boolean(animDiag), 'Missing ANIMATION_CLIPS diagnostic');
      assert(
        animDiag.reading.includes('Door_Open') && animDiag.reading.includes('1.50s'),
        `Unexpected animDiag reading: ${animDiag.reading}`,
      );

      await page.getByRole('button', { name: 'Full Audit' }).click();
      const preText = await page.locator('pre').innerText();
      assert(
        preText.includes('Door_Open') && preText.includes('1.50s'),
        'Door_Open (1.50s) missing from Full Audit brief',
      );
      return `clip=${animDiag.reading}`;
    });

    // 8. Tabs, detail levels, toggles, Copy Brief & real Downloads
    await runCheck('Tabs, Detail Levels, Toggles, Copy Brief & Downloads', async () => {
      // Reload Demo_Cabinet for representative token readout across Ultra-Lean / Standard / Full Audit
      await page.getByRole('button', { name: /Load Demo Model|Demo/i }).click();
      await waitForFileName(page, 'Demo_Cabinet.glb');

      await page.getByRole('tab', { name: 'AGENTS.md' }).click();
      for (const level of ['Ultra-Lean', 'Standard', 'Full Audit']) {
        await page.getByRole('button', { name: level }).click();
        const badge = await page.locator('footer span').first().innerText();
        results.tokenEstimates[level] = badge;
      }

      // Return to Standard
      await page.getByRole('button', { name: 'Standard' }).click();

      // Test toggles
      const matToggle = page.getByRole('switch', { name: /Material Values/i });
      const codeToggle = page.getByRole('switch', { name: /Code Snippet/i });
      await matToggle.click();
      assert((await matToggle.getAttribute('aria-checked')) === 'true', 'Material Values toggle failed');
      await codeToggle.click();
      assert((await codeToggle.getAttribute('aria-checked')) === 'false', 'Code Snippet toggle failed');
      await codeToggle.click();

      // Switch all 4 tabs
      for (const tabName of ['Cursor / Claude', 'Revision Prompt', 'JSON Manifest', 'AGENTS.md']) {
        await page.getByRole('tab', { name: tabName }).click();
        const textLen = (await page.locator('pre').innerText()).trim().length;
        assert(textLen > 100, `Tab ${tabName} rendered unexpectedly short brief`);
      }

      // Copy Brief button
      await page.getByRole('button', { name: /Copy Brief/i }).click();
      await page.getByRole('button', { name: /Copied!/i }).waitFor({ timeout: 3000 });

      // Download AGENTS.md (CONTEXT.md)
      const [mdDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: /Download CONTEXT\.md/i }).click(),
      ]);
      const mdPath = await mdDownload.path();
      const mdContent = fs.readFileSync(mdPath, 'utf8');
      assert(mdDownload.suggestedFilename() === 'CONTEXT.md', 'Wrong MD filename');
      assert(mdContent.includes('# 3D Asset Context:'), 'Downloaded MD content invalid');
      results.downloads.markdown = {
        filename: mdDownload.suggestedFilename(),
        bytes: mdContent.length,
      };

      // Download JSON Manifest (model-manifest.json)
      await page.getByRole('tab', { name: 'JSON Manifest' }).click();
      const [jsonDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: /Download model-manifest\.json/i }).click(),
      ]);
      const jsonPath = await jsonDownload.path();
      const jsonContent = fs.readFileSync(jsonPath, 'utf8');
      assert(jsonDownload.suggestedFilename() === 'model-manifest.json', 'Wrong JSON filename');
      const parsedDownload = JSON.parse(jsonContent);
      assert(parsedDownload.meta.fileName === 'Demo_Cabinet.glb', 'Downloaded JSON metadata mismatch');
      results.downloads.json = {
        filename: jsonDownload.suggestedFilename(),
        bytes: jsonContent.length,
      };

      await page.getByRole('tab', { name: 'AGENTS.md' }).click();
      return `tokens=${JSON.stringify(results.tokenEstimates)}, downloaded CONTEXT.md & model-manifest.json`;
    });

    // 9. Error handling (invalid.txt & draco_stub.glb preserve active model)
    await runCheck('Error handling (invalid.txt & draco_stub.glb fast toast + intact state)', async () => {
      const beforeReport = await page.evaluate(() => window.__glbBriefDebug.getReport());
      assert(beforeReport.fileName === 'Demo_Cabinet.glb', 'Expected Demo_Cabinet active before error test');

      // Upload invalid.txt
      const t0 = Date.now();
      await uploadFixture(page, 'invalid.txt');
      const alertLoc = page.locator('[role="alert"]');
      await alertLoc.first().waitFor({ state: 'visible', timeout: 4000 });
      const invalidMs = Date.now() - t0;
      const invalidText = await alertLoc.first().innerText();
      assert(
        /not a \.glb|invalid/i.test(invalidText),
        `Unexpected invalid toast text: ${invalidText}`,
      );

      // Dismiss toast
      await alertLoc.first().locator('button[aria-label="Dismiss notification"]').click();

      // Upload draco_stub.glb
      const t1 = Date.now();
      await uploadFixture(page, 'draco_stub.glb');
      await alertLoc.first().waitFor({ state: 'visible', timeout: 5000 });
      const dracoMs = Date.now() - t1;
      const dracoText = await alertLoc.first().innerText();
      assert(
        /draco|meshopt|compression/i.test(dracoText),
        `Draco toast missing compression hint: ${dracoText}`,
      );
      assert(dracoMs < 5000, `Draco error took too long: ${dracoMs}ms`);

      // Dismiss toast
      await alertLoc.first().locator('button[aria-label="Dismiss notification"]').click();

      // Active model & brief must remain intact
      const afterReport = await page.evaluate(() => window.__glbBriefDebug.getReport());
      assert(afterReport.fileName === 'Demo_Cabinet.glb', 'Active model wiped after error');
      return `invalid toast in ${invalidMs}ms, draco toast in ${dracoMs}ms, active model preserved`;
    });

    // 10. Responsive resize (1440x900 and 900x700)
    await runCheck('Responsive resize (1440x900 & 900x700)', async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(200);
      const metrics1440 = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return {
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          overflowY: document.documentElement.scrollHeight > window.innerHeight,
          canvasW: Math.round(rect.width),
          canvasH: Math.round(rect.height),
          canvasAttrRatio: Number((canvas.width / Math.max(canvas.height, 1)).toFixed(3)),
          canvasCssRatio: Number((rect.width / Math.max(rect.height, 1)).toFixed(3)),
        };
      });
      assert(!metrics1440.overflowX && !metrics1440.overflowY, `1440x900 overflow: ${JSON.stringify(metrics1440)}`);
      assert(
        Math.abs(metrics1440.canvasAttrRatio - metrics1440.canvasCssRatio) < 0.03,
        `1440x900 stretched canvas: ${JSON.stringify(metrics1440)}`,
      );
      const shot1440 = path.join(SCREENSHOTS_DIR, '07_responsive_1440x900.png');
      await page.screenshot({ path: shot1440 });
      results.screenshots.responsive1440 = shot1440;

      await page.setViewportSize({ width: 900, height: 700 });
      await page.waitForTimeout(250);
      const metrics900 = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return {
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          overflowY: document.documentElement.scrollHeight > window.innerHeight,
          canvasW: Math.round(rect.width),
          canvasH: Math.round(rect.height),
          canvasAttrRatio: Number((canvas.width / Math.max(canvas.height, 1)).toFixed(3)),
          canvasCssRatio: Number((rect.width / Math.max(rect.height, 1)).toFixed(3)),
        };
      });
      assert(!metrics900.overflowX && !metrics900.overflowY, `900x700 overflow: ${JSON.stringify(metrics900)}`);
      assert(
        Math.abs(metrics900.canvasAttrRatio - metrics900.canvasCssRatio) < 0.03,
        `900x700 stretched canvas: ${JSON.stringify(metrics900)}`,
      );
      const shot900 = path.join(SCREENSHOTS_DIR, '08_responsive_900x700.png');
      await page.screenshot({ path: shot900 });
      results.screenshots.responsive900 = shot900;

      await page.setViewportSize({ width: 1440, height: 900 });
      return `1440x900 (${metrics1440.canvasW}x${metrics1440.canvasH}) & 900x700 (${metrics900.canvasW}x${metrics900.canvasH}), zero overflow`;
    });

    // 11. 10-swap memory leak check
    await runCheck('10-swap GPU memory leak check', async () => {
      const cycle = ['clean_cabinet.glb', 'flawed_prop.glb', 'single_blob_heavy.glb'];
      const history = [];

      for (let i = 1; i <= 10; i++) {
        const fixture = cycle[(i - 1) % cycle.length];
        await uploadFixture(page, fixture);
        await waitForFileName(page, fixture);
        const mem = await page.evaluate(() => window.__glbBriefDebug.getMemory());
        history.push({ swap: i, fixture, ...mem });
      }

      // Compare same fixture after warmup: swap 1/2/3 vs swap 7/8/9/10
      const swap2 = history[1]; // swap 2 (flawed_prop.glb)
      const swap8 = history[7]; // swap 8 (flawed_prop.glb)
      const swap10 = history[9]; // swap 10 (clean_cabinet.glb)
      const swap1 = history[0]; // swap 1 (clean_cabinet.glb)

      results.memorySwap = {
        swap2,
        swap10,
        swap1,
        swap8,
        history,
      };

      assert(
        swap10.textures <= swap2.textures + 1,
        `Texture leak detected: swap2=${swap2.textures}, swap10=${swap10.textures}`,
      );
      assert(
        swap8.geometries <= swap2.geometries + 1,
        `Geometry leak on matching fixture: swap2=${swap2.geometries}, swap8=${swap8.geometries}`,
      );
      assert(
        swap10.geometries <= swap1.geometries + 1,
        `Geometry leak on matching fixture: swap1=${swap1.geometries}, swap10=${swap10.geometries}`,
      );

      return `swap2(flawed)=${swap2.geometries}g/${swap2.textures}t, swap8(flawed)=${swap8.geometries}g/${swap8.textures}t, swap10(clean)=${swap10.geometries}g/${swap10.textures}t (swap1=${swap1.geometries}g/${swap1.textures}t)`;
    });

    // Zero console / page errors check
    await runCheck('Zero console & unhandled page errors', async () => {
      assert(
        results.consoleErrors.length === 0,
        `Console errors: ${results.consoleErrors.join(' | ')}`,
      );
      assert(
        results.pageErrors.length === 0,
        `Page errors: ${results.pageErrors.join(' | ')}`,
      );
      return '0 console errors, 0 page errors';
    });
  } finally {
    await browser.close();
  }

  const reportPath = path.join(SCREENSHOTS_DIR, 'qa-results.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`\nQA JSON report written to: ${reportPath}`);

  const failed = Object.entries(results.checks).filter(([, v]) => v.status !== 'PASS');
  if (failed.length > 0) {
    console.error(`\n${failed.length} check(s) FAILED.`);
    process.exit(1);
  }
  console.log('\nALL QA CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
