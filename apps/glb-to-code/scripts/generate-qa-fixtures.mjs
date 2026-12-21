import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

const OUT_DIR = path.resolve('tests/fixtures');

/** Create a minimal valid 16x16 grayscale brushed PNG buffer in pure Node */
function createBrushedPng16x16() {
  const width = 16;
  const height = 16;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    const shade = 185 + ((y * 17) % 35);
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const v = Math.min(255, shade + ((x * 3) % 12));
      raw[px] = v;
      raw[px + 1] = v;
      raw[px + 2] = v;
      raw[px + 3] = 255;
    }
  }

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) {
        c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return new Uint8Array(
    Buffer.concat([
      sig,
      chunk('IHDR', ihdr),
      chunk('IDAT', idat),
      chunk('IEND', Buffer.alloc(0)),
    ])
  );
}

/** Build a watertight box geometry centered at (0,0,0) with given w, h, d */
function addBoxMesh(doc, buffer, name, w, h, d, material) {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  const positions = new Float32Array([
    // +Z front
    -hw, -hh,  hd,  hw, -hh,  hd,  hw,  hh,  hd, -hw,  hh,  hd,
    // -Z back
     hw, -hh, -hd, -hw, -hh, -hd, -hw,  hh, -hd,  hw,  hh, -hd,
    // +Y top
    -hw,  hh,  hd,  hw,  hh,  hd,  hw,  hh, -hd, -hw,  hh, -hd,
    // -Y bottom
    -hw, -hh, -hd,  hw, -hh, -hd,  hw, -hh,  hd, -hw, -hh,  hd,
    // +X right
     hw, -hh,  hd,  hw, -hh, -hd,  hw,  hh, -hd,  hw,  hh,  hd,
    // -X left
    -hw, -hh, -hd, -hw, -hh,  hd, -hw,  hh,  hd, -hw,  hh, -hd,
  ]);

  const normals = new Float32Array([
     0,  0,  1,  0,  0,  1,  0,  0,  1,  0,  0,  1,
     0,  0, -1,  0,  0, -1,  0,  0, -1,  0,  0, -1,
     0,  1,  0,  0,  1,  0,  0,  1,  0,  0,  1,  0,
     0, -1,  0,  0, -1,  0,  0, -1,  0,  0, -1,  0,
     1,  0,  0,  1,  0,  0,  1,  0,  0,  1,  0,  0,
    -1,  0,  0, -1,  0,  0, -1,  0,  0, -1,  0,  0,
  ]);

  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ]);

  const indices = new Uint16Array([
     0,  1,  2,  0,  2,  3,
     4,  5,  6,  4,  6,  7,
     8,  9, 10,  8, 10, 11,
    12, 13, 14, 12, 14, 15,
    16, 17, 18, 16, 18, 19,
    20, 21, 22, 20, 22, 23,
  ]);

  const posAcc = doc.createAccessor(`${name}_pos`).setType('VEC3').setArray(positions).setBuffer(buffer);
  const normAcc = doc.createAccessor(`${name}_norm`).setType('VEC3').setArray(normals).setBuffer(buffer);
  const uvAcc = doc.createAccessor(`${name}_uv`).setType('VEC2').setArray(uvs).setBuffer(buffer);
  const idxAcc = doc.createAccessor(`${name}_idx`).setType('SCALAR').setArray(indices).setBuffer(buffer);

  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', posAcc)
    .setAttribute('NORMAL', normAcc)
    .setAttribute('TEXCOORD_0', uvAcc)
    .setIndices(idxAcc)
    .setMaterial(material);

  return doc.createMesh(name).addPrimitive(prim);
}

async function buildMultipartFixture(io) {
  // Exact 0.80m (W) x 0.50m (H) x 0.60m (D)
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Mint_Console_Root');

  const brushedTex = doc
    .createTexture('BrushedMetalMap')
    .setImage(createBrushedPng16x16())
    .setMimeType('image/png');

  const matAnodized = doc
    .createMaterial('Mat_AnodizedBlack')
    .setBaseColorFactor([0.11, 0.11, 0.13, 1])
    .setMetallicFactor(0.25)
    .setRoughnessFactor(0.68);

  const matAluminum = doc
    .createMaterial('Mat_BrushedAluminum')
    .setBaseColorFactor([0.78, 0.8, 0.84, 1])
    .setBaseColorTexture(brushedTex)
    .setMetallicFactor(0.88)
    .setRoughnessFactor(0.32);

  const matAmber = doc
    .createMaterial('Mat_AmberEmissive')
    .setBaseColorFactor([1.0, 0.82, 0.45, 1])
    .setEmissiveFactor([1.0, 0.68, 0.25])
    .setMetallicFactor(0.0)
    .setRoughnessFactor(0.2);

  // Foot_Base: sits on y=0..0.08, 0.68 x 0.08 x 0.48
  const foot = doc
    .createNode('Foot_Base')
    .setMesh(addBoxMesh(doc, buffer, 'Foot_Base', 0.68, 0.08, 0.48, matAnodized))
    .setTranslation([0, 0.04, 0]);

  // Chassis_Body: y=0.08..0.50 (height 0.42), width 0.80, depth 0.56 -> z: -0.28..+0.28
  const chassis = doc
    .createNode('Chassis_Body')
    .setMesh(addBoxMesh(doc, buffer, 'Chassis_Body', 0.8, 0.42, 0.56, matAnodized))
    .setTranslation([0, 0.29, -0.02]);

  // Panel-Front (hyphenated name!): z: +0.26..+0.30 (total depth from -0.30 to +0.30 = 0.60m!)
  const panelFront = doc
    .createNode('Panel-Front')
    .setMesh(addBoxMesh(doc, buffer, 'Panel-Front', 0.72, 0.34, 0.04, matAluminum))
    .setTranslation([0, 0.29, 0.28]);

  const dialLeft = doc
    .createNode('Control_Dial_Left')
    .setMesh(addBoxMesh(doc, buffer, 'Control_Dial_Left', 0.08, 0.08, 0.03, matAluminum))
    .setTranslation([-0.22, 0.24, 0.285]);

  const dialRight = doc
    .createNode('Control_Dial_Right')
    .setMesh(addBoxMesh(doc, buffer, 'Control_Dial_Right', 0.08, 0.08, 0.03, matAluminum))
    .setTranslation([0.22, 0.24, 0.285]);

  const statusLens = doc
    .createNode('Status_Lens')
    .setMesh(addBoxMesh(doc, buffer, 'Status_Lens', 0.36, 0.03, 0.02, matAmber))
    .setTranslation([0, 0.38, 0.29]);

  const rootGroup = doc.createNode('Studio_Console');
  rootGroup.addChild(foot);
  rootGroup.addChild(chassis);
  rootGroup.addChild(panelFront);
  rootGroup.addChild(dialLeft);
  rootGroup.addChild(dialRight);
  rootGroup.addChild(statusLens);
  scene.addChild(rootGroup);

  const glb = await io.writeBinary(doc);
  await fs.writeFile(path.join(OUT_DIR, 'multipart_mint_style.glb'), glb);
  console.log('Wrote multipart_mint_style.glb:', glb.byteLength, 'bytes');
}

async function buildTinyFixture(io) {
  // Exact 0.10m x 0.08m x 0.06m
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Tiny_Scene');

  const matWhite = doc
    .createMaterial('Mat_CeramicWhite')
    .setBaseColorFactor([0.88, 0.88, 0.9, 1])
    .setMetallicFactor(0.1)
    .setRoughnessFactor(0.4);

  const sensor = doc
    .createNode('Micro_Sensor')
    .setMesh(addBoxMesh(doc, buffer, 'Micro_Sensor', 0.1, 0.08, 0.06, matWhite))
    .setTranslation([0, 0.04, 0]);

  scene.addChild(sensor);
  const glb = await io.writeBinary(doc);
  await fs.writeFile(path.join(OUT_DIR, 'tiny_01m.glb'), glb);
  console.log('Wrote tiny_01m.glb:', glb.byteLength, 'bytes');
}

async function buildHugeFixture(io) {
  // Exact 12.0m x 8.0m x 6.0m architectural pavilion
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Huge_Pavilion');

  const matConcrete = doc
    .createMaterial('Mat_RawConcrete')
    .setBaseColorFactor([0.55, 0.56, 0.58, 1])
    .setMetallicFactor(0.05)
    .setRoughnessFactor(0.85);

  const matSteel = doc
    .createMaterial('Mat_SteelBeam')
    .setBaseColorFactor([0.22, 0.24, 0.27, 1])
    .setMetallicFactor(0.85)
    .setRoughnessFactor(0.35);

  const roof = doc
    .createNode('Arch_Roof')
    .setMesh(addBoxMesh(doc, buffer, 'Arch_Roof', 12.0, 0.8, 6.0, matConcrete))
    .setTranslation([0, 7.6, 0]);

  const pillarNorth = doc
    .createNode('Pillar_North')
    .setMesh(addBoxMesh(doc, buffer, 'Pillar_North', 1.0, 7.2, 1.0, matSteel))
    .setTranslation([-4.5, 3.6, -2.0]);

  const pillarSouth = doc
    .createNode('Pillar_South')
    .setMesh(addBoxMesh(doc, buffer, 'Pillar_South', 1.0, 7.2, 1.0, matSteel))
    .setTranslation([4.5, 3.6, 2.0]);

  scene.addChild(roof);
  scene.addChild(pillarNorth);
  scene.addChild(pillarSouth);

  const glb = await io.writeBinary(doc);
  await fs.writeFile(path.join(OUT_DIR, 'huge_12m.glb'), glb);
  console.log('Wrote huge_12m.glb:', glb.byteLength, 'bytes');
}

async function buildDracoFixture(io) {
  // Real KHR_draco_mesh_compression binary GLB (~0.60m x 0.60m x 0.60m)
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Draco_Assembly');

  doc
    .createExtension(KHRDracoMeshCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
      encodeSpeed: 5,
      decodeSpeed: 5,
    });

  const matCarbon = doc
    .createMaterial('Mat_CarbonFiber')
    .setBaseColorFactor([0.14, 0.15, 0.17, 1])
    .setMetallicFactor(0.35)
    .setRoughnessFactor(0.45);

  const matTitanium = doc
    .createMaterial('Mat_Titanium')
    .setBaseColorFactor([0.74, 0.76, 0.79, 1])
    .setMetallicFactor(0.92)
    .setRoughnessFactor(0.28);

  const core = doc
    .createNode('Draco_Core')
    .setMesh(addBoxMesh(doc, buffer, 'Draco_Core', 0.42, 0.6, 0.42, matCarbon))
    .setTranslation([0, 0.3, 0]);

  const ring = doc
    .createNode('Draco_Ring')
    .setMesh(addBoxMesh(doc, buffer, 'Draco_Ring', 0.6, 0.14, 0.6, matTitanium))
    .setTranslation([0, 0.3, 0]);

  scene.addChild(core);
  scene.addChild(ring);

  const glb = await io.writeBinary(doc);
  await fs.writeFile(path.join(OUT_DIR, 'draco_or_meshopt.glb'), glb);
  console.log('Wrote draco_or_meshopt.glb (real KHR_draco_mesh_compression):', glb.byteLength, 'bytes');
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const encoderModule = await draco3d.createEncoderModule();
  const decoderModule = await draco3d.createDecoderModule();

  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({
      'draco3d.encoder': encoderModule,
      'draco3d.decoder': decoderModule,
    });

  await buildMultipartFixture(io);
  await buildTinyFixture(io);
  await buildHugeFixture(io);
  await buildDracoFixture(io);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
