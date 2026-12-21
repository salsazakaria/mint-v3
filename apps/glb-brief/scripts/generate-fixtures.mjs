import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(process.cwd());
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures');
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

function buildDracoStubGlb() {
  const jsonObj = {
    asset: { version: '2.0', generator: 'Mint QA Draco Stub' },
    extensionsUsed: ['KHR_draco_mesh_compression'],
    extensionsRequired: ['KHR_draco_mesh_compression'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Compressed_Part', mesh: 0 }],
    meshes: [
      {
        name: 'Compressed_Part',
        primitives: [
          {
            attributes: { POSITION: 0 },
            extensions: {
              KHR_draco_mesh_compression: {
                bufferView: 0,
                attributes: { POSITION: 0 },
              },
            },
          },
        ],
      },
    ],
    buffers: [{ byteLength: 4 }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 4 }],
    accessors: [
      {
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 1],
      },
    ],
  };

  let jsonBytes = Buffer.from(JSON.stringify(jsonObj), 'utf8');
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  if (jsonPad > 0) {
    jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jsonPad, 0x20)]);
  }

  const binBytes = Buffer.alloc(4, 0);
  const totalLen = 12 + 8 + jsonBytes.length + 8 + binBytes.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binBytes.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  return Buffer.concat([header, jsonChunkHeader, jsonBytes, binChunkHeader, binBytes]);
}

async function main() {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
  });

  try {
    const page = await browser.newPage();
    await page.goto(DEV_URL, { waitUntil: 'networkidle' });

    const exportedBase64Map = await page.evaluate(async () => {
      const THREE = await import('/node_modules/three/build/three.module.js');
      const { GLTFExporter } = await import(
        '/node_modules/three/examples/jsm/exporters/GLTFExporter.js'
      );

      const exporter = new GLTFExporter();
      const exportGlbBase64 = (scene, animations = []) =>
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
            { binary: true, animations },
          );
        });

      const out = {};

      // 1. clean_cabinet.glb (~1.2m tall, grounded Y=0, centered X/Z, 5 named meshes, 3 PBR mats, low poly)
      {
        const s = new THREE.Scene();
        const matOak = new THREE.MeshStandardMaterial({
          name: 'Mat_CleanOak',
          color: 0xb68b5d,
          roughness: 0.65,
          metalness: 0.02,
        });
        const matCharcoal = new THREE.MeshStandardMaterial({
          name: 'Mat_CleanCharcoal',
          color: 0x26282e,
          roughness: 0.82,
          metalness: 0.06,
        });
        const matBrass = new THREE.MeshStandardMaterial({
          name: 'Mat_CleanBrass',
          color: 0xd4af68,
          roughness: 0.28,
          metalness: 0.9,
        });

        const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.42), matCharcoal);
        base.name = 'Plinth_Base';
        base.position.set(0, 0.1, 0);

        const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.42), matOak);
        body.name = 'Cabinet_Shell';
        body.position.set(0, 0.7, 0);

        const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.68, 0.02), matCharcoal);
        doorL.name = 'Door_Left';
        doorL.position.set(-0.19, 0.58, 0.21);

        const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.68, 0.02), matCharcoal);
        doorR.name = 'Door_Right';
        doorR.position.set(0.19, 0.58, 0.21);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.016), matBrass);
        handle.name = 'Handle_Top';
        handle.position.set(0, 1.04, 0.22);

        s.add(base, body, doorL, doorR, handle);
        out['clean_cabinet.glb'] = await exportGlbBase64(s);
      }

      // 2. flawed_prop.glb (floating +0.25m, off-center X/Z +0.20m, 2 unnamed meshes, 1 special char mesh Part`A|Test)
      {
        const s = new THREE.Scene();
        const matA = new THREE.MeshStandardMaterial({
          name: 'Mat_PropBody',
          color: 0x6b7280,
          roughness: 0.5,
          metalness: 0.2,
        });
        const matB = new THREE.MeshStandardMaterial({
          name: 'Mat_PropAccent',
          color: 0xd97706,
          roughness: 0.35,
          metalness: 0.7,
        });

        const group = new THREE.Group();
        group.name = 'Flawed_Root';
        group.position.set(0.2, 0.25, 0.2);

        const special = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.4), matA);
        special.name = 'Part`A|Test';
        special.position.set(0, 0.25, 0);

        const unnamed1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), matB);
        unnamed1.name = '';
        unnamed1.position.set(-0.15, 0.6, 0);

        const unnamed2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 12), matB);
        unnamed2.name = 'Object_0';
        unnamed2.position.set(0.15, 0.6, 0);

        group.add(special, unnamed1, unnamed2);
        s.add(group);
        out['flawed_prop.glb'] = await exportGlbBase64(s);
      }

      // 3. single_blob_heavy.glb (1 merged dense mesh with > 20,000 triangles)
      {
        const s = new THREE.Scene();
        const mat = new THREE.MeshStandardMaterial({
          name: 'Mat_DenseClay',
          color: 0x9ca3af,
          roughness: 0.6,
          metalness: 0.05,
        });
        // 110 x 110 sphere = 23,980 triangles (> 20k, < 50k)
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 110, 110), mat);
        mesh.name = 'Merged_Sculpt';
        mesh.position.set(0, 0.55, 0);
        s.add(mesh);
        out['single_blob_heavy.glb'] = await exportGlbBase64(s);
      }

      // 4. tiny_002m.glb (~0.02m max dimension -> SCALE_ANOMALY)
      {
        const s = new THREE.Scene();
        const mat = new THREE.MeshStandardMaterial({
          name: 'Mat_MicroChip',
          color: 0x3b82f6,
          roughness: 0.4,
          metalness: 0.3,
        });
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.016), mat);
        base.name = 'Micro_Housing';
        base.position.set(0, 0.006, 0);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.006, 0.01), mat);
        cap.name = 'Micro_Cap';
        cap.position.set(0, 0.015, 0);
        s.add(base, cap);
        out['tiny_002m.glb'] = await exportGlbBase64(s);
      }

      // 5. huge_30m.glb (~30m max dimension -> SCALE_ANOMALY)
      {
        const s = new THREE.Scene();
        const mat = new THREE.MeshStandardMaterial({
          name: 'Mat_Concrete',
          color: 0x71717a,
          roughness: 0.85,
          metalness: 0.05,
        });
        const hull = new THREE.Mesh(new THREE.BoxGeometry(30, 12, 16), mat);
        hull.name = 'Hangar_Body';
        hull.position.set(0, 6, 0);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(28, 2, 14), mat);
        roof.name = 'Hangar_Roof';
        roof.position.set(0, 13, 0);
        s.add(hull, roof);
        out['huge_30m.glb'] = await exportGlbBase64(s);
      }

      // 6. animated_door.glb (1 named AnimationClip "Door_Open", 1.5s)
      {
        const s = new THREE.Scene();
        const matFrame = new THREE.MeshStandardMaterial({
          name: 'Mat_Frame',
          color: 0x27272a,
          roughness: 0.7,
          metalness: 0.2,
        });
        const matDoor = new THREE.MeshStandardMaterial({
          name: 'Mat_DoorWood',
          color: 0xa16207,
          roughness: 0.55,
          metalness: 0.05,
        });

        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.12), matFrame);
        frame.name = 'Door_Frame';
        frame.position.set(0, 1.05, -0.06);

        const door = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.98, 0.05), matDoor);
        door.name = 'Door_Panel';
        door.position.set(0, 0.99, 0.03);

        s.add(frame, door);

        const qClosed = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          0,
        );
        const qOpen = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          Math.PI / 2,
        );
        const track = new THREE.QuaternionKeyframeTrack(
          'Door_Panel.quaternion',
          [0, 1.5],
          [
            qClosed.x,
            qClosed.y,
            qClosed.z,
            qClosed.w,
            qOpen.x,
            qOpen.y,
            qOpen.z,
            qOpen.w,
          ],
        );
        const clip = new THREE.AnimationClip('Door_Open', 1.5, [track]);
        out['animated_door.glb'] = await exportGlbBase64(s, [clip]);
      }

      return out;
    });

    for (const [name, b64] of Object.entries(exportedBase64Map)) {
      const buf = Buffer.from(b64, 'base64');
      fs.writeFileSync(path.join(FIXTURES_DIR, name), buf);
      console.log(`Generated ${name} (${buf.length} bytes)`);
    }

    const dracoBuf = buildDracoStubGlb();
    fs.writeFileSync(path.join(FIXTURES_DIR, 'draco_stub.glb'), dracoBuf);
    console.log(`Generated draco_stub.glb (${dracoBuf.length} bytes)`);

    const invalidContent = 'This is not a binary glTF (.glb) file.\n';
    fs.writeFileSync(path.join(FIXTURES_DIR, 'invalid.txt'), invalidContent, 'utf8');
    console.log(`Generated invalid.txt (${invalidContent.length} bytes)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
