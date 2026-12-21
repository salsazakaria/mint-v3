import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const URL = 'http://localhost:5173/';
const FIXTURES_DIR = path.resolve('tests/fixtures');
const SHOTS_DIR = path.resolve('tests/qa-screenshots');

function assert(cond, message) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function waitFrames(page, count = 4) {
  await page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let i = 0;
        function step() {
          i += 1;
          if (i >= n) resolve();
          else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      }),
    count
  );
}

async function uploadFixture(page, fileName) {
  const fullPath = path.join(FIXTURES_DIR, fileName);
  const input = page.locator('header input[type="file"]');
  await input.setInputFiles(fullPath);
  await page.locator('header').getByText(fileName, { exact: true }).waitFor({ timeout: 5000 });
  await waitFrames(page, 6);
}

function parseHeaderDims(text) {
  const m = text.match(/(\d+\.\d+)\s*×\s*(\d+\.\d+)\s*×\s*(\d+\.\d+)m/);
  if (!m) return null;
  return {
    x: parseFloat(m[1]),
    y: parseFloat(m[2]),
    z: parseFloat(m[3]),
  };
}

async function main() {
  await fs.mkdir(SHOTS_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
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
  const externalRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('request', (req) => {
    const reqUrl = req.url();
    if (
      reqUrl.startsWith('http://') ||
      reqUrl.startsWith('https://')
    ) {
      if (!reqUrl.startsWith('http://localhost:5173')) {
        externalRequests.push(reqUrl);
      }
    }
  });

  const report = {};

  try {
    await page.goto(URL, { waitUntil: 'networkidle' });
    await waitFrames(page, 6);

    // Verify welcome dialog appears on first visit, screenshot it, and dismiss cleanly
    const welcomeDialog = page.locator('[role="dialog"]');
    await welcomeDialog.waitFor({ state: 'visible', timeout: 5000 });
    const shotWelcome = path.join(SHOTS_DIR, 'welcome-dialog.png');
    await page.screenshot({ path: shotWelcome });
    await page.getByRole('button', { name: 'Start inspecting' }).click();
    await welcomeDialog.waitFor({ state: 'hidden', timeout: 3000 });

    // Confirm reopening via header '?' button and closing with Escape
    await page.getByRole('button', { name: 'Open quick guide' }).click();
    await welcomeDialog.waitFor({ state: 'visible', timeout: 3000 });
    await page.keyboard.press('Escape');
    await welcomeDialog.waitFor({ state: 'hidden', timeout: 3000 });

    // Verify dev debug hook exists in dev mode
    const hasHook = await page.evaluate(() => Boolean(window.__glbInspectorDebug));
    assert(hasHook, 'window.__glbInspectorDebug must exist in dev mode');

    // =========================================================================
    // CHECK A: Real / Multi-part GLB load, lighting, hierarchy & meters
    // =========================================================================
    {
      await uploadFixture(page, 'multipart_mint_style.glb');
      const modelInfo = await page.evaluate(() => window.__glbInspectorDebug.getModelInfo());
      assert(modelInfo !== null, 'Check A: getModelInfo() returned null');

      const expectedMeshes = [
        'Foot_Base',
        'Chassis_Body',
        'Panel-Front',
        'Control_Dial_Left',
        'Control_Dial_Right',
        'Status_Lens',
      ];
      const expectedMaterials = [
        'Mat_AnodizedBlack',
        'Mat_BrushedAluminum',
        'Mat_AmberEmissive',
      ];

      const leftText = await page.locator('aside').first().innerText();
      const rightText = await page.locator('aside').last().innerText();

      for (const mesh of expectedMeshes) {
        assert(leftText.includes(mesh), `Check A: Left tree missing mesh ${mesh}`);
        assert(rightText.includes(mesh), `Check A: Right code panel missing mesh ${mesh}`);
      }
      assert(
        rightText.includes("nodes['Panel-Front']"),
        "Check A: Right code panel must sanitize Panel-Front as nodes['Panel-Front']"
      );
      for (const mat of expectedMaterials) {
        assert(leftText.includes(mat), `Check A: Left materials missing ${mat}`);
        assert(rightText.includes(mat), `Check A: Right code panel missing ${mat}`);
      }

      const headerText = await page.locator('header').innerText();
      const uiDims = parseHeaderDims(headerText);
      assert(uiDims !== null, `Check A: Could not parse W x H x D from header: ${headerText}`);

      const dx = Math.abs(uiDims.x - modelInfo.sizeMeters.x);
      const dy = Math.abs(uiDims.y - modelInfo.sizeMeters.y);
      const dz = Math.abs(uiDims.z - modelInfo.sizeMeters.z);
      assert(
        dx <= 0.01 && dy <= 0.01 && dz <= 0.01,
        `Check A: UI dims ${JSON.stringify(uiDims)} vs modelInfo ${JSON.stringify(modelInfo.sizeMeters)}`
      );

      assert(consoleErrors.length === 0, `Check A: Console errors: ${consoleErrors.join('; ')}`);
      assert(pageErrors.length === 0, `Check A: Page errors: ${pageErrors.join('; ')}`);

      const shotA = path.join(SHOTS_DIR, 'check-a-multipart.png');
      await page.screenshot({ path: shotA });

      report.checkA = {
        status: 'PASS',
        sizeMeters: modelInfo.sizeMeters,
        uiDims,
        meshCount: modelInfo.meshCount,
        materialCount: modelInfo.materialCount,
        ndcBounds: modelInfo.ndcBounds,
        screenshot: shotA,
      };
    }

    // =========================================================================
    // CHECK B: Orbit drag vs. click selection
    // =========================================================================
    {
      const canvas = page.locator('canvas');
      const box = await canvas.boundingBox();
      assert(box !== null, 'Check B: Canvas bounding box not found');

      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const emptyX = box.x + box.width - 24;
      const emptyY = box.y + 24;

      // 1. Direct click on model center (<= 4px delta)
      await page.mouse.click(cx, cy);
      await waitFrames(page, 3);
      const selectedAfterClick = await page.evaluate(() =>
        window.__glbInspectorDebug.getSelectedMesh()
      );
      assert(
        selectedAfterClick !== null && selectedAfterClick.name.length > 0,
        'Check B.1: Clicking model center must select a mesh'
      );

      // Verify Left Tree + top-left badge highlight that mesh
      const selectedTreeItem = page.locator('[role="treeitem"][aria-selected="true"]');
      const selectedTreeText = await selectedTreeItem.innerText();
      assert(
        selectedTreeText.includes(selectedAfterClick.name),
        `Check B.1: Left tree selected row should include ${selectedAfterClick.name}`
      );
      const badgeText = await page.locator('[aria-live="polite"]').innerText();
      assert(
        badgeText.includes(selectedAfterClick.name),
        `Check B.1: Top-left badge should include ${selectedAfterClick.name}`
      );

      // 2. Click empty canvas space -> clears selection
      await page.mouse.click(emptyX, emptyY);
      await waitFrames(page, 3);
      const afterEmptyClick = await page.evaluate(() =>
        window.__glbInspectorDebug.getSelectedMesh()
      );
      assert(afterEmptyClick === null, 'Check B.2: Clicking empty space must clear selection');

      // 3. Left-button orbit drag starting ON mesh (> 25px delta) -> remains null
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'left' });
      await page.mouse.move(cx + 36, cy + 16, { steps: 6 });
      await page.mouse.up({ button: 'left' });
      await waitFrames(page, 3);
      const afterBigDrag = await page.evaluate(() =>
        window.__glbInspectorDebug.getSelectedMesh()
      );
      assert(afterBigDrag === null, 'Check B.3: >25px orbit drag must NOT trigger selection');

      // 4. Small left-button drag (~10px delta, over 4px threshold) -> remains null
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'left' });
      await page.mouse.move(cx + 8, cy + 6, { steps: 3 }); // hypot(8,6) = 10px
      await page.mouse.up({ button: 'left' });
      await waitFrames(page, 3);
      const afterSmallDrag = await page.evaluate(() =>
        window.__glbInspectorDebug.getSelectedMesh()
      );
      assert(afterSmallDrag === null, 'Check B.4: 10px drag (>4px threshold) must NOT trigger selection');

      // 5. Right-button pan drag starting ON mesh -> remains null
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(cx + 20, cy - 12, { steps: 4 });
      await page.mouse.up({ button: 'right' });
      await waitFrames(page, 3);
      const afterRightDrag = await page.evaluate(() =>
        window.__glbInspectorDebug.getSelectedMesh()
      );
      assert(afterRightDrag === null, 'Check B.5: Right-button pan drag must NOT trigger selection');

      report.checkB = {
        status: 'PASS',
        clickedMesh: selectedAfterClick,
        emptyClickCleared: true,
        bigDragSelected: afterBigDrag,
        smallDrag10pxSelected: afterSmallDrag,
        rightDragSelected: afterRightDrag,
      };
    }

    // =========================================================================
    // CHECK C: Extreme model scales (0.1m tiny & 12m huge)
    // =========================================================================
    {
      // Tiny 0.1m
      await uploadFixture(page, 'tiny_01m.glb');
      const tinyInfo = await page.evaluate(() => window.__glbInspectorDebug.getModelInfo());
      const tinyCam = await page.evaluate(() => window.__glbInspectorDebug.getCamera());
      const tinyHeader = parseHeaderDims(await page.locator('header').innerText());

      assert(tinyHeader && Math.abs(tinyHeader.x - 0.1) <= 0.01, `Check C tiny UI dim mismatch: ${JSON.stringify(tinyHeader)}`);
      const tb = tinyInfo.ndcBounds;
      assert(
        tb.minX >= -1 && tb.maxX <= 1 && tb.minY >= -1 && tb.maxY <= 1 && tb.minZ >= -1 && tb.maxZ <= 1,
        `Check C tiny NDC out of bounds: ${JSON.stringify(tb)}`
      );

      const shotTiny = path.join(SHOTS_DIR, 'check-c-tiny.png');
      await page.screenshot({ path: shotTiny });

      // Huge 12m
      await uploadFixture(page, 'huge_12m.glb');
      const hugeInfo = await page.evaluate(() => window.__glbInspectorDebug.getModelInfo());
      const hugeCam = await page.evaluate(() => window.__glbInspectorDebug.getCamera());
      const hugeHeader = parseHeaderDims(await page.locator('header').innerText());

      assert(hugeHeader && Math.abs(hugeHeader.x - 12.0) <= 0.05, `Check C huge UI dim mismatch: ${JSON.stringify(hugeHeader)}`);
      const hb = hugeInfo.ndcBounds;
      assert(
        hb.minX >= -1 && hb.maxX <= 1 && hb.minY >= -1 && hb.maxY <= 1 && hb.minZ >= -1 && hb.maxZ <= 1,
        `Check C huge NDC out of bounds: ${JSON.stringify(hb)}`
      );
      assert(hugeCam.far > tinyCam.far && hugeCam.far >= 500, `Check C huge camera.far did not adapt: ${hugeCam.far}`);

      const shotHuge = path.join(SHOTS_DIR, 'check-c-huge.png');
      await page.screenshot({ path: shotHuge });

      report.checkC = {
        status: 'PASS',
        tiny: {
          sizeMeters: tinyInfo.sizeMeters,
          uiDims: tinyHeader,
          ndcBounds: tb,
          camera: { near: tinyCam.near, far: tinyCam.far },
          screenshot: shotTiny,
        },
        huge: {
          sizeMeters: hugeInfo.sizeMeters,
          uiDims: hugeHeader,
          ndcBounds: hb,
          camera: { near: hugeCam.near, far: hugeCam.far },
          screenshot: shotHuge,
        },
      };
    }

    // =========================================================================
    // CHECK D: Draco compressed GLB handling (local zero-network decoder)
    // =========================================================================
    {
      const t0 = Date.now();
      await uploadFixture(page, 'draco_or_meshopt.glb');
      const elapsedMs = Date.now() - t0;

      const dracoInfo = await page.evaluate(() => window.__glbInspectorDebug.getModelInfo());
      const leftText = await page.locator('aside').first().innerText();
      const alertCount = await page.locator('[role="alert"]').count();

      assert(alertCount === 0, 'Check D: Unexpected error toast when loading real Draco GLB');
      assert(dracoInfo && dracoInfo.meshCount === 2, `Check D: Expected 2 Draco meshes, got ${JSON.stringify(dracoInfo)}`);
      assert(leftText.includes('Draco_Core') && leftText.includes('Draco_Ring'), 'Check D: Draco mesh names missing in Left Tree');
      assert(
        Math.abs(dracoInfo.sizeMeters.x - 0.6) <= 0.01 &&
          Math.abs(dracoInfo.sizeMeters.y - 0.6) <= 0.01 &&
          Math.abs(dracoInfo.sizeMeters.z - 0.6) <= 0.01,
        `Check D: Unexpected Draco dimensions: ${JSON.stringify(dracoInfo.sizeMeters)}`
      );
      assert(externalRequests.length === 0, `Check D: External network requests detected: ${externalRequests.join(', ')}`);

      const shotDraco = path.join(SHOTS_DIR, 'check-d-draco.png');
      await page.screenshot({ path: shotDraco });

      report.checkD = {
        status: 'PASS',
        mode: 'local-draco-and-meshopt-decoded',
        loadMs: elapsedMs,
        sizeMeters: dracoInfo.sizeMeters,
        meshCount: dracoInfo.meshCount,
        externalRequests: externalRequests.length,
        screenshot: shotDraco,
      };
    }

    // =========================================================================
    // CHECK E: 10-swap GLB memory leak check
    // =========================================================================
    {
      // Swap 2 and Swap 10 both load multipart_mint_style.glb (with embedded texture)
      // for an exact apples-to-apples geometry + texture comparison.
      const swapSequence = [
        'tiny_01m.glb',
        'multipart_mint_style.glb', // swap 2 (baseline)
        'huge_12m.glb',
        'tiny_01m.glb',
        'multipart_mint_style.glb',
        'huge_12m.glb',
        'tiny_01m.glb',
        'huge_12m.glb',
        'tiny_01m.glb',
        'multipart_mint_style.glb', // swap 10 (comparison)
      ];

      const history = [];
      for (let i = 0; i < swapSequence.length; i++) {
        const file = swapSequence[i];
        await uploadFixture(page, file);
        const mem = await page.evaluate(() => window.__glbInspectorDebug.getMemory());
        history.push({ swap: i + 1, file, ...mem });
      }

      const swap2 = history[1];
      const swap10 = history[9];

      assert(
        swap10.geometries <= swap2.geometries,
        `Check E: Geometry memory grew from swap 2 (${swap2.geometries}) to swap 10 (${swap10.geometries})`
      );
      assert(
        swap10.textures <= swap2.textures,
        `Check E: Texture memory grew from swap 2 (${swap2.textures}) to swap 10 (${swap10.textures})`
      );

      report.checkE = {
        status: 'PASS',
        swap2,
        swap10,
        history,
      };
    }

    assert(consoleErrors.length === 0, `Final console errors: ${consoleErrors.join('; ')}`);
    assert(pageErrors.length === 0, `Final page errors: ${pageErrors.join('; ')}`);
    assert(externalRequests.length === 0, `Final external network requests: ${externalRequests.join('; ')}`);

    report.overall = 'ALL_PASS';
    report.consoleErrors = consoleErrors;
    report.pageErrors = pageErrors;
    report.externalRequests = externalRequests;

    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('QA RUN FAILED:', err);
  process.exit(1);
});
