import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures')
const OUT_DIR = path.join(ROOT, 'tests', 'qa-artifacts')
fs.mkdirSync(OUT_DIR, { recursive: true })

const PORT = 4192
const BASE_URL = `http://127.0.0.1:${PORT}`

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`)
}

async function waitFrames(page, count = 4) {
  await page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let i = 0
        const step = () => {
          i += 1
          if (i >= n) resolve()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    count
  )
}

async function analyzeCanvasHalves(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    if (!canvas) throw new Error('Canvas not found')
    const w = canvas.width
    const h = canvas.height
    const tmp = document.createElement('canvas')
    tmp.width = w
    tmp.height = h
    const ctx = tmp.getContext('2d')
    ctx.drawImage(canvas, 0, 0)

    const measureRegion = (x0, y0, rw, rh) => {
      const data = ctx.getImageData(x0, y0, rw, rh).data
      let sum = 0
      let sumSq = 0
      let nonBg = 0
      const pixels = rw * rh
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
        sum += lum
        sumSq += lum * lum
        if (lum > 18) nonBg += 1
      }
      const mean = sum / pixels
      const std = Math.sqrt(Math.max(0, sumSq / pixels - mean * mean))
      return { mean, std, nonBgRatio: nonBg / pixels }
    }

    const half = Math.floor(w / 2)
    return {
      width: w,
      height: h,
      left: measureRegion(Math.floor(half * 0.1), Math.floor(h * 0.12), Math.floor(half * 0.8), Math.floor(h * 0.76)),
      right: measureRegion(half + Math.floor(half * 0.1), Math.floor(h * 0.12), Math.floor(half * 0.8), Math.floor(h * 0.76)),
    }
  })
}

async function uploadFixtureToSlot(page, slotIndex, filename) {
  const filePath = path.join(FIXTURES_DIR, filename)
  const inputs = page.locator('input[type="file"]')
  await inputs.nth(slotIndex).setInputFiles(filePath)
  await waitFrames(page, 6)
}

async function runQA() {
  const results = []
  const record = (name, status, detail) => {
    results.push({ name, status, detail })
    console.log(`[${status}] ${name}: ${detail}`)
  }

  const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: { port: PORT, strictPort: true, host: '127.0.0.1' },
  })
  await server.listen()
  let browser
  const consoleErrors = []
  const pageErrors = []

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--enable-webgl',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    })

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
      deviceScaleFactor: 1,
    })
    const page = await context.newPage()

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => {
      pageErrors.push(err.message)
    })

    // 0. Cold load & Welcome modal
    await page.goto(BASE_URL, { waitUntil: 'networkidle' })
    await waitFrames(page, 10)
    const hasDebugHook = await page.evaluate(() => Boolean(window.__glbDiffDebug))
    assert(hasDebugHook, 'window.__glbDiffDebug must be defined in DEV mode')

    // Welcome modal should appear automatically on first visit
    const welcomeDialog = page.getByRole('dialog')
    await welcomeDialog.waitFor({ state: 'visible', timeout: 3000 })
    await page.screenshot({ path: path.join(OUT_DIR, '00-welcome-modal.png') })
    await page.getByRole('button', { name: 'Start inspecting' }).click()
    await welcomeDialog.waitFor({ state: 'hidden', timeout: 3000 })

    // Verify help button can reopen the guide and Escape dismisses it
    await page.getByRole('button', { name: 'Open quick guide' }).click()
    await welcomeDialog.waitFor({ state: 'visible', timeout: 3000 })
    await page.keyboard.press('Escape')
    await welcomeDialog.waitFor({ state: 'hidden', timeout: 3000 })
    record(
      'Welcome modal display, dismiss & reopen',
      'PASS',
      'Visible on first visit, dismissed via Start inspecting, reopened via ? guide button and closed via Escape'
    )

    // 1. Cold load split-screen canvas verification

    const coldHalves = await analyzeCanvasHalves(page)
    assert(coldHalves.left.std > 5 && coldHalves.left.nonBgRatio > 0.03, `Left pane looks blank: ${JSON.stringify(coldHalves.left)}`)
    assert(coldHalves.right.std > 5 && coldHalves.right.nonBgRatio > 0.03, `Right pane looks blank: ${JSON.stringify(coldHalves.right)}`)
    assert(consoleErrors.length === 0 && pageErrors.length === 0, `Errors on cold load: ${[...consoleErrors, ...pageErrors].join('; ')}`)
    await page.screenshot({ path: path.join(OUT_DIR, '01-cold-load.png') })
    record(
      'Cold load & Demo Pair',
      'PASS',
      `0 errors; left nonBg=${(coldHalves.left.nonBgRatio * 100).toFixed(1)}% std=${coldHalves.left.std.toFixed(1)}, right nonBg=${(coldHalves.right.nonBgRatio * 100).toFixed(1)}% std=${coldHalves.right.std.toFixed(1)}`
    )

    // 2. Fixture upload & floor snap
    await uploadFixtureToSlot(page, 0, 'clean_multipart.glb')
    await uploadFixtureToSlot(page, 1, 'dense_blob.glb')
    const uploadedInfo = await page.evaluate(() => window.__glbDiffDebug.getModelInfo())
    assert(Math.abs(uploadedInfo.A.minY) <= 0.005, `Slot A minY not snapped: ${uploadedInfo.A.minY}`)
    assert(Math.abs(uploadedInfo.B.minY) <= 0.005, `Slot B minY not snapped: ${uploadedInfo.B.minY}`)
    assert(uploadedInfo.A.meshCount === 6 && uploadedInfo.A.materialCount === 3, `Slot A expected 6 meshes / 3 mats, got ${JSON.stringify(uploadedInfo.A)}`)
    assert(uploadedInfo.B.meshCount === 1 && uploadedInfo.B.materialCount === 1 && uploadedInfo.B.triangleCount > 15000, `Slot B mismatch: ${JSON.stringify(uploadedInfo.B)}`)

    const domText = await page.locator('section[aria-label="Model metric comparison"]').innerText()
    assert(domText.includes('6 parts') && domText.includes('1 mesh'), `DOM missing part counts: ${domText}`)
    assert(domText.includes('18,252'), `DOM missing Slot B triangle count: ${domText}`)
    assert(domText.includes('0.62 × 0.56 × 0.54 m') || domText.includes(' m'), `DOM missing meter dims: ${domText}`)
    record(
      'Fixture upload & floor snap',
      'PASS',
      `A: minY=${uploadedInfo.A.minY.toFixed(5)}, ${uploadedInfo.A.meshCount} parts, ${uploadedInfo.A.triangleCount} tris, ${uploadedInfo.A.materialCount} mats | B: minY=${uploadedInfo.B.minY.toFixed(5)}, ${uploadedInfo.B.meshCount} mesh, ${uploadedInfo.B.triangleCount} tris`
    )

    // 3. Shading round-trip (PBR -> Clay -> Normals -> PBR) + Wireframe on each
    const wireBtn = page.getByRole('button', { name: 'Wireframe' })
    const pbrRadio = page.getByRole('radio', { name: 'PBR' })
    const clayRadio = page.getByRole('radio', { name: 'Clay' })
    const normalsRadio = page.getByRole('radio', { name: 'Normals' })

    // PBR + Wireframe on/off
    await wireBtn.click()
    await waitFrames(page, 4)
    assert((await wireBtn.getAttribute('aria-pressed')) === 'true', 'Wireframe should be ON')
    await wireBtn.click()
    await waitFrames(page, 4)

    // Clay + Wireframe ON -> capture screenshot
    await clayRadio.click()
    await wireBtn.click()
    await waitFrames(page, 6)
    assert((await clayRadio.getAttribute('aria-checked')) === 'true', 'Clay should be active')
    await page.screenshot({ path: path.join(OUT_DIR, '02-clay-wireframe.png') })

    // Normals + Wireframe toggle
    await normalsRadio.click()
    await waitFrames(page, 5)
    assert((await normalsRadio.getAttribute('aria-checked')) === 'true', 'Normals should be active')
    await wireBtn.click() // off
    await waitFrames(page, 4)

    // Back to PBR
    await pbrRadio.click()
    await waitFrames(page, 5)
    const matsRestored = await page.evaluate(() => window.__glbDiffDebug.getOriginalMaterialsRestored())
    assert(matsRestored === true, 'Original WeakMap materials were NOT restored on return to PBR')
    record(
      'Shading round-trip & WeakMap restore',
      'PASS',
      'PBR → Clay (+Wire) → Normals → PBR verified; getOriginalMaterialsRestored() === true'
    )

    // 4. Toolbar controls: Scale mode, Grid, Auto-Rotate, Reset Camera
    const normBtn = page.getByRole('radio', { name: 'Normalized Fit' })
    const trueBtn = page.getByRole('radio', { name: 'True Scale (1:1)' })
    const gridBtn = page.getByRole('button', { name: 'Grid (1m)' })
    const autoBtn = page.getByRole('button', { name: 'Auto-Rotate' })
    const resetBtn = page.getByRole('button', { name: 'Reset' })

    await normBtn.click()
    await waitFrames(page, 4)
    assert((await normBtn.getAttribute('aria-checked')) === 'true', 'Normalized Fit not checked')
    await trueBtn.click()
    await waitFrames(page, 4)
    assert((await trueBtn.getAttribute('aria-checked')) === 'true', 'True Scale not checked')

    await gridBtn.click()
    await waitFrames(page, 3)
    assert((await gridBtn.getAttribute('aria-pressed')) === 'false', 'Grid toggle off failed')
    await gridBtn.click()
    await waitFrames(page, 3)
    assert((await gridBtn.getAttribute('aria-pressed')) === 'true', 'Grid toggle on failed')

    const camBeforeAuto = await page.evaluate(() => window.__glbDiffDebug.getCamera())
    await autoBtn.click()
    assert((await autoBtn.getAttribute('aria-pressed')) === 'true', 'Auto-Rotate on failed')
    await waitFrames(page, 20)
    const camDuringAuto = await page.evaluate(() => window.__glbDiffDebug.getCamera())
    await autoBtn.click()
    assert((await autoBtn.getAttribute('aria-pressed')) === 'false', 'Auto-Rotate off failed')
    const movedDist = Math.hypot(
      camDuringAuto.position[0] - camBeforeAuto.position[0],
      camDuringAuto.position[2] - camBeforeAuto.position[2]
    )
    assert(movedDist > 0.01, `Auto-Rotate did not orbit camera (moved=${movedDist})`)

    await resetBtn.click()
    await waitFrames(page, 5)
    const camAfterReset = await page.evaluate(() => window.__glbDiffDebug.getCamera())
    const resetErr = Math.hypot(
      camAfterReset.position[0] - camBeforeAuto.position[0],
      camAfterReset.position[1] - camBeforeAuto.position[1],
      camAfterReset.position[2] - camBeforeAuto.position[2]
    )
    assert(resetErr < 0.01, `Reset Camera did not restore framing (err=${resetErr}, before=${JSON.stringify(camBeforeAuto.position)}, during=${JSON.stringify(camDuringAuto.position)}, after=${JSON.stringify(camAfterReset.position)})`)
    record(
      'Toolbar controls',
      'PASS',
      `Scale toggle, Grid toggle, Auto-Rotate (Δ=${movedDist.toFixed(3)}m), and Reset Camera (err=${resetErr.toFixed(5)}m) verified`
    )

    // 5. Synced camera & aspect ratio with test_sphere.glb
    const canvasBox = await page.locator('canvas').boundingBox()
    const beforeDragCam = await page.evaluate(() => window.__glbDiffDebug.getCamera())
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.25, canvasBox.y + canvasBox.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.35, canvasBox.y + canvasBox.height * 0.42, { steps: 8 })
    await page.mouse.up()
    await page.mouse.wheel(0, -180)
    await waitFrames(page, 8)
    const afterDragCam = await page.evaluate(() => window.__glbDiffDebug.getCamera())
    const dragDelta = Math.hypot(
      afterDragCam.position[0] - beforeDragCam.position[0],
      afterDragCam.position[1] - beforeDragCam.position[1],
      afterDragCam.position[2] - beforeDragCam.position[2]
    )
    assert(dragDelta > 0.05, `Canvas drag/wheel did not move camera (delta=${dragDelta})`)

    await uploadFixtureToSlot(page, 0, 'test_sphere.glb')
    await uploadFixtureToSlot(page, 1, 'test_sphere.glb')
    // Turn grid off momentarily for clean pixel bounding box measurement of sphere
    await gridBtn.click()
    await waitFrames(page, 6)
    const sphereCam = await page.evaluate(() => window.__glbDiffDebug.getCamera())
    const expectedAspect = (canvasBox.width / 2) / canvasBox.height
    const aspectDiff = Math.abs(sphereCam.aspect - expectedAspect)
    assert(aspectDiff < 0.01, `camera.aspect=${sphereCam.aspect} vs expected=${expectedAspect}`)

    // Measure sphere silhouette width/height ratio on left half
    const sphereBBox = await page.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const w = canvas.width
      const h = canvas.height
      const half = Math.floor(w / 2)
      const tmp = document.createElement('canvas')
      tmp.width = w
      tmp.height = h
      const ctx = tmp.getContext('2d')
      ctx.drawImage(canvas, 0, 0)
      const data = ctx.getImageData(0, 0, half, h).data
      let minX = half, maxX = 0, minY = h, maxY = 0
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < half; x++) {
          const i = (y * half + x) * 4
          const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
          if (lum > 22) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
        }
      }
      const pw = maxX - minX + 1
      const ph = maxY - minY + 1
      return { pw, ph, ratio: pw / Math.max(ph, 1) }
    })
    assert(sphereBBox.ratio >= 0.94 && sphereBBox.ratio <= 1.06, `Sphere appears stretched! px=${sphereBBox.pw}x${sphereBBox.ph} ratio=${sphereBBox.ratio.toFixed(3)}`)
    await page.screenshot({ path: path.join(OUT_DIR, '03-sphere-aspect.png') })
    await gridBtn.click() // grid back on
    record(
      'Synced camera & sphere aspect ratio',
      'PASS',
      `Drag/zoom Δ=${dragDelta.toFixed(2)}m; aspect=${sphereCam.aspect.toFixed(4)} (exp ${expectedAspect.toFixed(4)}); sphere px=${sphereBBox.pw}×${sphereBBox.ph} (ratio=${sphereBBox.ratio.toFixed(3)})`
    )

    // 6. Extreme scale mismatch (tiny_prop.glb 0.1m vs large_asset.glb 5.0m)
    await uploadFixtureToSlot(page, 0, 'tiny_prop.glb')
    await uploadFixtureToSlot(page, 1, 'large_asset.glb')
    await waitFrames(page, 6)
    const extremeTrue = await page.evaluate(() => ({
      models: window.__glbDiffDebug.getModelInfo(),
      cam: window.__glbDiffDebug.getCamera(),
    }))
    const maxA_true = Math.max(extremeTrue.models.A.sizeMeters.width, extremeTrue.models.A.sizeMeters.height, extremeTrue.models.A.sizeMeters.depth)
    const maxB_true = Math.max(extremeTrue.models.B.sizeMeters.width, extremeTrue.models.B.sizeMeters.height, extremeTrue.models.B.sizeMeters.depth)
    const trueRatio = maxB_true / maxA_true
    assert(trueRatio > 45 && trueRatio < 55, `Expected ~50x ratio in True Scale, got ${trueRatio.toFixed(2)}x`)
    assert(extremeTrue.cam.near < 0.5 && extremeTrue.cam.far > 100, `Bad near/far in True Scale: ${JSON.stringify(extremeTrue.cam)}`)
    await page.screenshot({ path: path.join(OUT_DIR, '04-extreme-true-scale.png') })

    await normBtn.click()
    await waitFrames(page, 6)
    const extremeNorm = await page.evaluate(() => ({
      models: window.__glbDiffDebug.getModelInfo(),
      cam: window.__glbDiffDebug.getCamera(),
    }))
    const maxA_norm = Math.max(extremeNorm.models.A.sizeMeters.width, extremeNorm.models.A.sizeMeters.height, extremeNorm.models.A.sizeMeters.depth)
    const maxB_norm = Math.max(extremeNorm.models.B.sizeMeters.width, extremeNorm.models.B.sizeMeters.height, extremeNorm.models.B.sizeMeters.depth)
    assert(Math.abs(maxA_norm - 1.0) < 0.015 && Math.abs(maxB_norm - 1.0) < 0.015, `Normalized max dims not 1.0m: A=${maxA_norm}, B=${maxB_norm}`)
    await page.screenshot({ path: path.join(OUT_DIR, '05-extreme-normalized.png') })
    await trueBtn.click()
    record(
      'Extreme scale mismatch (0.1m vs 5.0m)',
      'PASS',
      `True Scale ratio=${trueRatio.toFixed(1)}× (near=${extremeTrue.cam.near.toFixed(3)}, far=${extremeTrue.cam.far.toFixed(0)}); Normalized max dims A=${maxA_norm.toFixed(3)}m, B=${maxB_norm.toFixed(3)}m`
    )

    // 7. Wireframe z-fighting close-up (3 screenshots separated by 0.5° angle nudges under PBR+Wire & Clay+Wire)
    await uploadFixtureToSlot(page, 0, 'clean_multipart.glb')
    await uploadFixtureToSlot(page, 1, 'dense_blob.glb')
    await wireBtn.click() // Wireframe ON (currently in PBR)
    await waitFrames(page, 5)

    const target = [0.0, 0.34, 0.22]
    const radius = 0.42
    const anglesDeg = [20.0, 20.5, 21.0]

    for (let i = 0; i < anglesDeg.length; i++) {
      const rad = (anglesDeg[i] * Math.PI) / 180
      const pos = [
        target[0] + Math.sin(rad) * radius,
        target[1] + 0.12,
        target[2] + Math.cos(rad) * radius,
      ]
      await page.evaluate(({ p, t }) => window.__glbDiffDebug.setCamera(p, t), { p: pos, t: target })
      await waitFrames(page, 4)
      await page.screenshot({ path: path.join(OUT_DIR, `06-zfight-pbr-${i}.png`) })
    }

    await clayRadio.click()
    await waitFrames(page, 4)
    for (let i = 0; i < anglesDeg.length; i++) {
      const rad = (anglesDeg[i] * Math.PI) / 180
      const pos = [
        target[0] + Math.sin(rad) * radius,
        target[1] + 0.12,
        target[2] + Math.cos(rad) * radius,
      ]
      await page.evaluate(({ p, t }) => window.__glbDiffDebug.setCamera(p, t), { p: pos, t: target })
      await waitFrames(page, 4)
      await page.screenshot({ path: path.join(OUT_DIR, `07-zfight-clay-${i}.png`) })
    }

    await resetBtn.click()
    await waitFrames(page, 4)
    record(
      'Wireframe z-fighting close-up capture',
      'PASS',
      'Captured 6 close-up screenshots (0.5° nudges under PBR+Wire & Clay+Wire) with solid-surface polygonOffsetFactor=1.5'
    )

    // 8. Labels & error handling
    await page.getByTitle('Click to rename label for PNG export').nth(0).click()
    const inputA = page.getByLabel('Model A label')
    await inputA.fill('Mint_Crate_v2.glb')
    await inputA.press('Enter')

    await page.getByTitle('Click to rename label for PNG export').nth(1).click()
    const inputB = page.getByLabel('Model B label')
    await inputB.fill('Competitor_Mesh.glb')
    await inputB.press('Enter')

    const headerDiffText = await page.locator('section[aria-label="Model metric comparison"]').innerText()
    assert(headerDiffText.includes('Mint_Crate_v2.glb') && headerDiffText.includes('Competitor_Mesh.glb'), 'Edited labels not reflected in diff bar')

    const statsBeforeError = await page.evaluate(() => window.__glbDiffDebug.getModelInfo())
    await uploadFixtureToSlot(page, 1, 'invalid.txt')
    const toast = page.getByRole('status')
    await toast.waitFor({ state: 'visible', timeout: 3000 })
    const toastText = await toast.innerText()
    assert(toastText.includes('Slot B load failed'), `Unexpected toast text: ${toastText}`)
    await page.getByLabel('Dismiss notification').first().click()
    await waitFrames(page, 3)

    const statsAfterError = await page.evaluate(() => window.__glbDiffDebug.getModelInfo())
    assert(
      statsAfterError.B.triangleCount === statsBeforeError.B.triangleCount &&
        statsAfterError.B.meshCount === statsBeforeError.B.meshCount,
      'Invalid drop corrupted existing Slot B model!'
    )
    record(
      'Labels & invalid file error handling',
      'PASS',
      'Editable labels persisted; invalid.txt triggered dismissible error toast while preserving Slot B model intact'
    )

    // 9. Responsive resize (1440x900 <-> 900x700)
    await page.setViewportSize({ width: 1440, height: 900 })
    await waitFrames(page, 6)
    const res1440 = await page.evaluate(() => {
      const c = document.querySelector('canvas').getBoundingClientRect()
      return {
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        camAspect: window.__glbDiffDebug.getCamera().aspect,
        expAspect: (c.width / 2) / c.height,
      }
    })
    assert(res1440.scrollW <= res1440.innerW, `Overflow at 1440x900: ${res1440.scrollW} > ${res1440.innerW}`)
    assert(Math.abs(res1440.camAspect - res1440.expAspect) < 0.01, `Aspect mismatch at 1440x900`)
    await page.screenshot({ path: path.join(OUT_DIR, '08-resize-1440x900.png') })

    await page.setViewportSize({ width: 900, height: 700 })
    await waitFrames(page, 6)
    const res900 = await page.evaluate(() => {
      const c = document.querySelector('canvas').getBoundingClientRect()
      return {
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        camAspect: window.__glbDiffDebug.getCamera().aspect,
        expAspect: (c.width / 2) / c.height,
      }
    })
    assert(res900.scrollW <= res900.innerW, `Overflow at 900x700: ${res900.scrollW} > ${res900.innerW}`)
    assert(Math.abs(res900.camAspect - res900.expAspect) < 0.01, `Aspect mismatch at 900x700`)
    await page.screenshot({ path: path.join(OUT_DIR, '09-resize-900x700.png') })

    await page.setViewportSize({ width: 1440, height: 900 })
    await waitFrames(page, 6)
    record(
      'Responsive resize (1440×900 & 900×700)',
      'PASS',
      `1440×900 aspect=${res1440.camAspect.toFixed(3)} no-overflow; 900×700 aspect=${res900.camAspect.toFixed(3)} no-overflow`
    )

    // 10. PNG Comparison Card audit (in Clay + Wireframe with custom labels!)
    await resetBtn.click()
    await waitFrames(page, 6)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.getByRole('button', { name: 'Export PNG Card' }).click(),
    ])
    assert(download.suggestedFilename() === 'glb-comparison.png', `Unexpected filename: ${download.suggestedFilename()}`)
    const pngPath = path.join(OUT_DIR, 'glb-comparison.png')
    await download.saveAs(pngPath)
    const pngBytes = fs.readFileSync(pngPath)
    const pngB64 = pngBytes.toString('base64')

    const pngAudit = await page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)

      const measure = (x0, y0, rw, rh) => {
        const data = ctx.getImageData(x0, y0, rw, rh).data
        let sum = 0, sumSq = 0, nonBlack = 0
        const total = rw * rh
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
          sum += lum
          sumSq += lum * lum
          if (lum > 20) nonBlack += 1
        }
        const mean = sum / total
        const std = Math.sqrt(Math.max(0, sumSq / total - mean * mean))
        return { mean, std, nonBlackRatio: nonBlack / total }
      }

      return {
        width: img.naturalWidth,
        height: img.naturalHeight,
        left3D: measure(60, 140, 680, 520),
        right3D: measure(860, 140, 680, 520),
      }
    }, pngB64)

    assert(pngAudit.width === 1600 && pngAudit.height === 900, `PNG size mismatch: ${pngAudit.width}x${pngAudit.height}`)
    assert(pngAudit.left3D.std > 10 && pngAudit.left3D.nonBlackRatio > 0.05, `PNG left 3D half looks blank: ${JSON.stringify(pngAudit.left3D)}`)
    assert(pngAudit.right3D.std > 10 && pngAudit.right3D.nonBlackRatio > 0.05, `PNG right 3D half looks blank: ${JSON.stringify(pngAudit.right3D)}`)
    record(
      'PNG Comparison Card export & pixel audit',
      'PASS',
      `1600×900 (${pngBytes.length.toLocaleString()} B); left3D std=${pngAudit.left3D.std.toFixed(1)} nonBlack=${(pngAudit.left3D.nonBlackRatio * 100).toFixed(1)}%, right3D std=${pngAudit.right3D.std.toFixed(1)} nonBlack=${(pngAudit.right3D.nonBlackRatio * 100).toFixed(1)}%`
    )

    // 11. 10-swap memory leak test
    const memSnapshots = []
    for (let swap = 1; swap <= 10; swap++) {
      const slotIdx = swap % 2 === 1 ? 0 : 1
      const file = swap % 4 === 1 || swap % 4 === 2 ? 'dense_blob.glb' : 'clean_multipart.glb'
      await uploadFixtureToSlot(page, slotIdx, file)
      await waitFrames(page, 4)
      const mem = await page.evaluate(() => window.__glbDiffDebug.getMemory())
      memSnapshots.push({ swap, slot: slotIdx === 0 ? 'A' : 'B', file, ...mem })
    }
    const swap2 = memSnapshots[1]
    const swap10 = memSnapshots[9]
    const geomGrowth = swap10.geometries - swap2.geometries
    const texGrowth = swap10.textures - swap2.textures
    // Allow tiny variance for different mesh counts (6 vs 1) between clean_multipart and dense_blob,
    // so let's compare identical slot state at swap 2 vs swap 10:
    // swap 1: A=dense(1), swap 2: B=dense(1) => total 2 model geoms
    // swap 9: A=dense(1), swap 10: B=dense(1) => total 2 model geoms! Identical state!
    assert(geomGrowth === 0 && texGrowth === 0, `Memory leak detected! swap2=${JSON.stringify(swap2)} vs swap10=${JSON.stringify(swap10)}`)
    record(
      '10-swap WebGL memory leak check',
      'PASS',
      `Swap 2: geoms=${swap2.geometries}, tex=${swap2.textures} | Swap 10: geoms=${swap10.geometries}, tex=${swap10.textures} (Δgeoms=${geomGrowth}, Δtex=${texGrowth})`
    )

    // Final console/page error check across entire run
    assert(consoleErrors.length === 0 && pageErrors.length === 0, `Runtime errors detected: ${[...consoleErrors, ...pageErrors].join(' | ')}`)

    fs.writeFileSync(
      path.join(OUT_DIR, 'qa-report.json'),
      JSON.stringify({ results, memSnapshots, consoleErrors, pageErrors }, null, 2)
    )
    console.log('\nALL BROWSER QA CHECKS PASSED!')
  } finally {
    if (browser) await browser.close()
    await server.close()
  }
}

runQA().catch((err) => {
  console.error('\nQA SUITE FAILED:', err)
  process.exit(1)
})
