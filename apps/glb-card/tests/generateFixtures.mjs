import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const FIXTURES_DIR = path.resolve(process.cwd(), 'tests', 'fixtures');

/**
 * Generates deterministic binary .glb test fixtures using Three.js GLTFExporter
 * inside headless Chrome served from the local Vite dev server, plus invalid.txt
 * and draco_stub.glb (valid GLB container requiring KHR_draco_mesh_compression).
 */
export async function ensureFixtures(viteUrl) {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });

  // 1. Dummy non-GLB file
  fs.writeFileSync(
    path.join(FIXTURES_DIR, 'invalid.txt'),
    'This is not a valid binary GLB file.\n',
    'utf8'
  );

  // 2. Valid GLB 2.0 binary container with KHR_draco_mesh_compression in extensionsRequired
  const dracoJson = JSON.stringify({
    asset: { version: '2.0', generator: 'mint-glb-card-qa' },
    extensionsUsed: ['KHR_draco_mesh_compression'],
    extensionsRequired: ['KHR_draco_mesh_compression'],
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Draco_Cube', mesh: 0 }],
    meshes: [
      {
        name: 'Draco_Cube',
        primitives: [
          {
            attributes: { POSITION: 0 },
            extensions: {
              KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: 0 } },
            },
          },
        ],
      },
    ],
  });
  const paddedJson = dracoJson + ' '.repeat((4 - (dracoJson.length % 4)) % 4);
  const jsonBuf = Buffer.from(paddedJson, 'utf8');
  const totalLen = 12 + 8 + jsonBuf.length;
  const dracoGlb = Buffer.alloc(totalLen);
  dracoGlb.writeUInt32LE(0x46546c67, 0); // "glTF"
  dracoGlb.writeUInt32LE(2, 4); // version 2
  dracoGlb.writeUInt32LE(totalLen, 8);
  dracoGlb.writeUInt32LE(jsonBuf.length, 12);
  dracoGlb.writeUInt32LE(0x4e4f534a, 16); // "JSON"
  jsonBuf.copy(dracoGlb, 20);
  fs.writeFileSync(path.join(FIXTURES_DIR, 'draco_stub.glb'), dracoGlb);

  // 3. Export sample_relic.glb, tiny_005m.glb, huge_15m.glb via Three.js GLTFExporter in headless Chrome
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
  });

  try {
    const page = await browser.newPage();
    await page.goto(viteUrl, { waitUntil: 'domcontentloaded' });

    const generated = await page.evaluate(async () => {
      const THREE = await import('/node_modules/three/build/three.module.js');
      const { GLTFExporter } = await import(
        '/node_modules/three/examples/jsm/exporters/GLTFExporter.js'
      );

      const exporter = new GLTFExporter();
      const exportGlbBase64 = (scene) =>
        new Promise((resolve, reject) => {
          exporter.parse(
            scene,
            (result) => {
              const bytes = new Uint8Array(result);
              let binary = '';
              const chunk = 0x8000;
              for (let i = 0; i < bytes.length; i += chunk) {
                binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
              }
              resolve(btoa(binary));
            },
            (err) => reject(err),
            { binary: true }
          );
        });

      // Fixture A: sample_relic.glb (~0.8m tall, 4 named meshes, 3 distinct PBR materials)
      const relic = new THREE.Group();
      relic.name = 'Sample_Relic';
      const matObsidian = new THREE.MeshStandardMaterial({
        name: 'Relic_Obsidian',
        color: 0x1e222b,
        metalness: 0.88,
        roughness: 0.25,
      });
      const matGold = new THREE.MeshStandardMaterial({
        name: 'Relic_Gold',
        color: 0xd4a64a,
        metalness: 0.94,
        roughness: 0.2,
      });
      const matEmerald = new THREE.MeshStandardMaterial({
        name: 'Relic_Emerald',
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.9,
        metalness: 0.3,
        roughness: 0.15,
      });

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.14, 12),
        matObsidian
      );
      base.name = 'Relic_Base';
      base.position.y = 0.07;
      relic.add(base);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.11, 0.36, 12),
        matObsidian
      );
      pillar.name = 'Relic_Pillar';
      pillar.position.y = 0.32;
      relic.add(pillar);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.032, 12, 32),
        matGold
      );
      ring.name = 'Relic_Ring';
      ring.position.y = 0.56;
      relic.add(ring);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), matEmerald);
      gem.name = 'Relic_Gem';
      gem.scale.set(0.85, 1.3, 0.85);
      gem.position.y = 0.63; // top ~ 0.80m
      relic.add(gem);

      // Fixture B: tiny_005m.glb (~0.05m max dimension)
      const tiny = new THREE.Group();
      tiny.name = 'Tiny_005m';
      const tinyMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.04, 0.035),
        matGold.clone()
      );
      tinyMesh.name = 'Tiny_Core';
      tiny.add(tinyMesh);

      // Fixture C: huge_15m.glb (~15m max dimension)
      const huge = new THREE.Group();
      huge.name = 'Huge_15m';
      const hugeMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(7.5, 1),
        matObsidian.clone()
      );
      hugeMesh.name = 'Huge_Monolith';
      huge.add(hugeMesh);

      return {
        'sample_relic.glb': await exportGlbBase64(relic),
        'tiny_005m.glb': await exportGlbBase64(tiny),
        'huge_15m.glb': await exportGlbBase64(huge),
      };
    });

    for (const [filename, b64] of Object.entries(generated)) {
      fs.writeFileSync(path.join(FIXTURES_DIR, filename), Buffer.from(b64, 'base64'));
    }
  } finally {
    await browser.close();
  }

  return FIXTURES_DIR;
}

if (process.argv[1] && process.argv[1].endsWith('generateFixtures.mjs')) {
  const url = process.argv[2] || 'http://localhost:5173/';
  ensureFixtures(url)
    .then((dir) => {
      console.log('Generated fixtures in', dir);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
