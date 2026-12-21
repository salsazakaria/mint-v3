import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const ROOT = path.resolve(import.meta.dirname, '..')
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures')
fs.mkdirSync(FIXTURES_DIR, { recursive: true })

const PORT = 4191
const BASE_URL = `http://127.0.0.1:${PORT}`

async function generateFixtures() {
  const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    optimizeDeps: {
      include: [
        'three',
        'three/examples/jsm/exporters/GLTFExporter.js',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
      ],
    },
    server: { port: PORT, strictPort: true, host: '127.0.0.1' },
  })
  await server.listen()
  let browser
  try {
    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage()
    await page.goto(BASE_URL, { waitUntil: 'networkidle' })

    const generated = await page.evaluate(async () => {
      const mod = await import('/tests/fixtureBuilder.ts')
      return await mod.buildAllFixturesBase64()
    })

    for (const [filename, b64] of Object.entries(generated)) {
      const buf = Buffer.from(b64, 'base64')
      const outPath = path.join(FIXTURES_DIR, filename)
      fs.writeFileSync(outPath, buf)
      console.log(`Generated ${filename} (${buf.length.toLocaleString()} bytes)`)
    }

    const invalidPath = path.join(FIXTURES_DIR, 'invalid.txt')
    fs.writeFileSync(
      invalidPath,
      'This is not a valid binary GLB model file.\n',
      'utf8'
    )
    console.log(`Generated invalid.txt`)
  } finally {
    if (browser) await browser.close()
    await server.close()
  }
}

generateFixtures().catch((err) => {
  console.error(err)
  process.exit(1)
})
