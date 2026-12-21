import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Helper to translate/rotate/scale a BufferGeometry cleanly and ensure non-indexed/indexed consistency
 * before merging into a single clean part mesh.
 */
function prepPart(
  geom: THREE.BufferGeometry,
  tx = 0,
  ty = 0,
  tz = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone()
  if (rx !== 0) g.rotateX(rx)
  if (ry !== 0) g.rotateY(ry)
  if (rz !== 0) g.rotateZ(rz)
  if (tx !== 0 || ty !== 0 || tz !== 0) g.translate(tx, ty, tz)
  if (!g.getAttribute('normal')) g.computeVertexNormals()
  // Normalize attribute set so mergeGeometries never fails on missing UV
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  }
  return g
}

function mergeCleanParts(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geoms, false)
  for (const g of geoms) g.dispose()
  if (!merged) {
    throw new Error('Failed to merge procedural demo geometry parts')
  }
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

/**
 * Creates a clean beveled rectangular prism using ExtrudeGeometry with low curve segments
 * so wireframe inspection shows crisp, economical industrial bevels.
 */
function createBeveledBlock(
  w: number,
  h: number,
  d: number,
  bevel = 0.012
): THREE.BufferGeometry {
  const innerW = Math.max(w - bevel * 2, 0.01)
  const innerH = Math.max(h - bevel * 2, 0.01)
  const innerD = Math.max(d - bevel * 2, 0.01)

  const shape = new THREE.Shape()
  const hw = innerW / 2
  const hh = innerH / 2
  const r = bevel * 0.65

  shape.moveTo(-hw + r, -hh)
  shape.lineTo(hw - r, -hh)
  shape.lineTo(hw, -hh + r)
  shape.lineTo(hw, hh - r)
  shape.lineTo(hw - r, hh)
  shape.lineTo(-hw + r, hh)
  shape.lineTo(-hw, hh - r)
  shape.lineTo(-hw, -hh + r)
  shape.closePath()

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 1,
    steps: 1,
  })
  extrude.center()
  return extrude
}

/**
 * Model A: Clean_Topology.glb
 * Stylized Sci-Fi Crate (~0.62 × 0.56 × 0.50 m) built from 6 clean, low-poly,
 * separate named meshes (`Base`, `Frame`, `Lid`, `Latch_L`, `Latch_R`, `Core`),
 * ~1,200 triangles, and 3 distinct PBR materials.
 */
export function buildCleanSciFiCrate(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Clean_Topology'

  // 3 distinct PBR materials (crisp industrial palette)
  const matteArmorMat = new THREE.MeshStandardMaterial({
    name: 'Matte_Carbon_Armor',
    color: new THREE.Color('#2d3036'),
    roughness: 0.54,
    metalness: 0.24,
  })

  const brushedAlloyMat = new THREE.MeshStandardMaterial({
    name: 'Brushed_Titanium_Alloy',
    color: new THREE.Color('#b6bcc4'),
    roughness: 0.28,
    metalness: 0.86,
  })

  const darkPolymerMat = new THREE.MeshStandardMaterial({
    name: 'Reinforced_Rubber_Trim',
    color: new THREE.Color('#16171a'),
    roughness: 0.82,
    metalness: 0.08,
  })

  // 1. Base — beveled plinth + 4 corner skid pads + central floor channel
  const baseParts: THREE.BufferGeometry[] = [
    prepPart(createBeveledBlock(0.60, 0.075, 0.48, 0.012), 0, 0.055, 0),
    prepPart(new THREE.BoxGeometry(0.14, 0.024, 0.12), -0.21, 0.012, -0.16),
    prepPart(new THREE.BoxGeometry(0.14, 0.024, 0.12), 0.21, 0.012, -0.16),
    prepPart(new THREE.BoxGeometry(0.14, 0.024, 0.12), -0.21, 0.012, 0.16),
    prepPart(new THREE.BoxGeometry(0.14, 0.024, 0.12), 0.21, 0.012, 0.16),
  ]
  const baseMesh = new THREE.Mesh(mergeCleanParts(baseParts), darkPolymerMat)
  baseMesh.name = 'Base'
  group.add(baseMesh)

  // 2. Frame — main chassis body + 4 structural corner exo-posts + side grip bars
  const frameParts: THREE.BufferGeometry[] = [
    prepPart(createBeveledBlock(0.56, 0.34, 0.44, 0.014), 0, 0.26, 0),
    // 4 vertical corner bumpers
    prepPart(new THREE.BoxGeometry(0.068, 0.37, 0.068), -0.275, 0.26, -0.215),
    prepPart(new THREE.BoxGeometry(0.068, 0.37, 0.068), 0.275, 0.26, -0.215),
    prepPart(new THREE.BoxGeometry(0.068, 0.37, 0.068), -0.275, 0.26, 0.215),
    prepPart(new THREE.BoxGeometry(0.068, 0.37, 0.068), 0.275, 0.26, 0.215),
    // Horizontal belt ribs (front & back)
    prepPart(new THREE.BoxGeometry(0.58, 0.036, 0.025), 0, 0.15, 0.222),
    prepPart(new THREE.BoxGeometry(0.58, 0.036, 0.025), 0, 0.37, 0.222),
    prepPart(new THREE.BoxGeometry(0.58, 0.036, 0.025), 0, 0.15, -0.222),
    prepPart(new THREE.BoxGeometry(0.58, 0.036, 0.025), 0, 0.37, -0.222),
    // Side reinforcement slats
    prepPart(new THREE.BoxGeometry(0.024, 0.032, 0.38), -0.286, 0.20, 0),
    prepPart(new THREE.BoxGeometry(0.024, 0.032, 0.38), -0.286, 0.32, 0),
    prepPart(new THREE.BoxGeometry(0.024, 0.032, 0.38), 0.286, 0.20, 0),
    prepPart(new THREE.BoxGeometry(0.024, 0.032, 0.38), 0.286, 0.32, 0),
  ]
  const frameMesh = new THREE.Mesh(mergeCleanParts(frameParts), matteArmorMat)
  frameMesh.name = 'Frame'
  group.add(frameMesh)

  // 3. Lid — stepped beveled top deck + 3 stiffening ribs + recessed top tie-downs
  const lidParts: THREE.BufferGeometry[] = [
    prepPart(createBeveledBlock(0.61, 0.095, 0.49, 0.015), 0, 0.475, 0),
    prepPart(createBeveledBlock(0.46, 0.042, 0.34, 0.01), 0, 0.535, 0),
    // 3 structural ribs across lid
    prepPart(new THREE.BoxGeometry(0.035, 0.026, 0.44), -0.15, 0.545, 0),
    prepPart(new THREE.BoxGeometry(0.035, 0.026, 0.44), 0, 0.545, 0),
    prepPart(new THREE.BoxGeometry(0.035, 0.026, 0.44), 0.15, 0.545, 0),
  ]
  const lidMesh = new THREE.Mesh(mergeCleanParts(lidParts), matteArmorMat)
  lidMesh.name = 'Lid'
  group.add(lidMesh)

  // 4. Latch_L — left machined locking clasp + hinge pin
  const latchLParts: THREE.BufferGeometry[] = [
    prepPart(new THREE.BoxGeometry(0.056, 0.12, 0.036), -0.175, 0.415, 0.242),
    prepPart(new THREE.BoxGeometry(0.072, 0.028, 0.048), -0.175, 0.475, 0.246),
    prepPart(new THREE.BoxGeometry(0.044, 0.024, 0.046), -0.175, 0.352, 0.242),
    prepPart(
      new THREE.CylinderGeometry(0.011, 0.011, 0.076, 8),
      -0.175,
      0.435,
      0.256,
      0,
      0,
      Math.PI / 2
    ),
  ]
  const latchLMesh = new THREE.Mesh(mergeCleanParts(latchLParts), brushedAlloyMat)
  latchLMesh.name = 'Latch_L'
  group.add(latchLMesh)

  // 5. Latch_R — right machined locking clasp + hinge pin
  const latchRParts: THREE.BufferGeometry[] = [
    prepPart(new THREE.BoxGeometry(0.056, 0.12, 0.036), 0.175, 0.415, 0.242),
    prepPart(new THREE.BoxGeometry(0.072, 0.028, 0.048), 0.175, 0.475, 0.246),
    prepPart(new THREE.BoxGeometry(0.044, 0.024, 0.046), 0.175, 0.352, 0.242),
    prepPart(
      new THREE.CylinderGeometry(0.011, 0.011, 0.076, 8),
      0.175,
      0.435,
      0.256,
      0,
      0,
      Math.PI / 2
    ),
  ]
  const latchRMesh = new THREE.Mesh(mergeCleanParts(latchRParts), brushedAlloyMat)
  latchRMesh.name = 'Latch_R'
  group.add(latchRMesh)

  // 6. Core — precision central front/back telemetry core + cylindrical pressure valve + top handle rails
  const coreParts: THREE.BufferGeometry[] = [
    // Front telemetry bezel & core dial
    prepPart(new THREE.BoxGeometry(0.18, 0.14, 0.03), 0, 0.26, 0.228),
    prepPart(
      new THREE.CylinderGeometry(0.048, 0.052, 0.04, 12),
      0,
      0.26,
      0.245,
      Math.PI / 2,
      0,
      0
    ),
    prepPart(
      new THREE.CylinderGeometry(0.024, 0.024, 0.052, 10),
      0,
      0.26,
      0.252,
      Math.PI / 2,
      0,
      0
    ),
    // Back utility port
    prepPart(new THREE.BoxGeometry(0.22, 0.12, 0.028), 0, 0.26, -0.228),
    prepPart(
      new THREE.CylinderGeometry(0.028, 0.028, 0.04, 10),
      -0.055,
      0.26,
      -0.242,
      Math.PI / 2,
      0,
      0
    ),
    prepPart(
      new THREE.CylinderGeometry(0.028, 0.028, 0.04, 10),
      0.055,
      0.26,
      -0.242,
      Math.PI / 2,
      0,
      0
    ),
    // Top alloy carry handles (left & right)
    prepPart(new THREE.BoxGeometry(0.022, 0.032, 0.20), -0.255, 0.542, 0),
    prepPart(new THREE.BoxGeometry(0.022, 0.032, 0.20), 0.255, 0.542, 0),
  ]
  const coreMesh = new THREE.Mesh(mergeCleanParts(coreParts), brushedAlloyMat)
  coreMesh.name = 'Core'
  group.add(coreMesh)

  return group
}

/**
 * Deterministic multi-octave 3D trigonometric noise (no Math.random so demo is 100% reproducible).
 */
function deterministicBlobNoise(x: number, y: number, z: number): number {
  const n1 =
    Math.sin(x * 13.7 + y * 9.3) * Math.cos(z * 11.1 - x * 5.2) * 0.55
  const n2 =
    Math.sin(x * 27.3 - z * 23.1 + 1.4) * Math.cos(y * 29.7 + z * 14.3) * 0.28
  const n3 =
    Math.sin(x * 51.2 + y * 44.8 - z * 49.6) * 0.17
  return n1 + n2 + n3
}

/**
 * Model B: Melted_Blob.glb
 * A single dense, merged, subdivided mesh (~18,432 triangles) of roughly the same
 * sci-fi crate silhouette (~0.62 × 0.56 × 0.50 m) with lumpy procedural vertex noise
 * and softened fused features so toggling Clay, Normals, or Wireframe immediately
 * reveals messy, uneven AI-mesh topology.
 */
export function buildMeltedBlobCrate(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Melted_Blob'

  // 39 × 39 × 39 segments on a BoxGeometry => 6 faces × 2 tris × 39 × 39 = 18,252 triangles!
  const geom = new THREE.BoxGeometry(0.61, 0.55, 0.49, 39, 39, 39)
  const pos = geom.getAttribute('position') as THREE.BufferAttribute

  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)

    // Normalize coordinates into [-1, 1] space
    const nx = v.x / 0.305
    const ny = v.y / 0.275
    const nz = v.z / 0.245

    // Round off sharp edges like a marching-cubes / neural SDF reconstruction
    const p = 4.2
    const superRadius = Math.pow(
      Math.pow(Math.abs(nx), p) +
        Math.pow(Math.abs(ny), p) +
        Math.pow(Math.abs(nz), p),
      1 / p
    )
    const soften = superRadius > 1e-4 ? Math.min(1.06, 1.0 / Math.pow(superRadius, 0.22)) : 1
    v.x *= soften
    v.y *= soften
    v.z *= soften

    // Vague melted hints of the lid step, waist indentation, and fused latches
    const lidBulge = Math.exp(-Math.pow((ny - 0.72) * 3.8, 2)) * 0.016
    const baseBulge = Math.exp(-Math.pow((ny + 0.82) * 4.5, 2)) * 0.012
    const waistPinch = -Math.exp(-Math.pow((ny - 0.38) * 6.5, 2)) * 0.011

    // Fused melted latch lumps on the front (+Z)
    const latchL =
      Math.exp(
        -(
          Math.pow((nx + 0.56) * 4.2, 2) +
          Math.pow((ny - 0.45) * 4.2, 2) +
          Math.pow((nz - 0.96) * 3.2, 2)
        )
      ) * 0.026
    const latchR =
      Math.exp(
        -(
          Math.pow((nx - 0.56) * 4.2, 2) +
          Math.pow((ny - 0.45) * 4.2, 2) +
          Math.pow((nz - 0.96) * 3.2, 2)
        )
      ) * 0.026
    // Fused front core mound
    const coreMound =
      Math.exp(
        -(
          Math.pow(nx * 3.6, 2) +
          Math.pow((ny + 0.05) * 3.8, 2) +
          Math.pow((nz - 0.96) * 3.0, 2)
        )
      ) * 0.024

    // Lumpy uneven surface noise + slight sag toward bottom
    const noise = deterministicBlobNoise(v.x, v.y, v.z)
    const fineRipple =
      Math.sin(v.x * 78 + v.y * 64) * Math.cos(v.z * 71) * 0.0024
    const radialBoost = lidBulge + baseBulge + waistPinch + noise * 0.0125 + fineRipple

    const dir = v.clone().normalize()
    v.addScaledVector(dir, radialBoost)
    v.z += latchL + latchR + coreMound

    // Slight uneven sag on top lid and warp on bottom feet
    if (ny > 0.6) {
      v.y += Math.sin(nx * 5.4) * Math.cos(nz * 4.9) * 0.009
    }
    if (ny < -0.75) {
      v.y -= Math.abs(Math.sin(nx * 3.2) * Math.sin(nz * 3.1)) * 0.008
    }

    pos.setXYZ(i, v.x, v.y, v.z)
  }

  pos.needsUpdate = true
  geom.computeVertexNormals()
  geom.computeBoundingBox()
  geom.computeBoundingSphere()

  // Single merged baked-look dull material (typical single-atlas neural mesh)
  const mergedMat = new THREE.MeshStandardMaterial({
    name: 'Merged_Baked_Atlas',
    color: new THREE.Color('#3b3d42'),
    roughness: 0.72,
    metalness: 0.14,
  })

  const blobMesh = new THREE.Mesh(geom, mergedMat)
  blobMesh.name = 'Merged_Mesh'
  group.add(blobMesh)

  return group
}
