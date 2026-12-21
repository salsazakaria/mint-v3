import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  buildCleanSciFiCrate,
  buildMeltedBlobCrate,
} from '../src/engine/demoModels'

function exportToBase64(exporter: GLTFExporter, obj: THREE.Object3D): Promise<string> {
  return new Promise((resolve, reject) => {
    exporter.parse(
      obj,
      (result) => {
        if (!(result instanceof ArrayBuffer)) {
          reject(new Error('Expected binary ArrayBuffer from GLTFExporter'))
          return
        }
        const bytes = new Uint8Array(result)
        let binary = ''
        const chunkSize = 0x8000
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
        }
        resolve(btoa(binary))
      },
      (err) => reject(err),
      { binary: true }
    )
  })
}

export async function buildAllFixturesBase64(): Promise<Record<string, string>> {
  const exporter = new GLTFExporter()

  // 1. clean_multipart.glb (6 named meshes, 3 PBR materials, ~0.6m tall)
  const cleanCrate = buildCleanSciFiCrate()

  // 2. dense_blob.glb (1 dense subdivided noisy mesh, ~18k tris, ~0.6m tall)
  const denseBlob = buildMeltedBlobCrate()

  // 3. tiny_prop.glb (~0.1m max dimension, offset off-floor to test floor-snap)
  const tinyGroup = new THREE.Group()
  tinyGroup.name = 'Tiny_Prop'
  const tinyMat = new THREE.MeshStandardMaterial({
    name: 'Machined_Brass',
    color: '#b89f6d',
    roughness: 0.35,
    metalness: 0.8,
  })
  const tinyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.08, 0.06),
    tinyMat
  )
  tinyMesh.name = 'Tiny_Module'
  tinyMesh.position.set(0.25, 0.42, -0.15)
  tinyGroup.add(tinyMesh)

  // 4. large_asset.glb (~5.0m max dimension, offset below floor to test floor-snap)
  const largeGroup = new THREE.Group()
  largeGroup.name = 'Large_Asset'
  const largeMatA = new THREE.MeshStandardMaterial({
    name: 'Structural_Concrete',
    color: '#4b4e54',
    roughness: 0.72,
    metalness: 0.15,
  })
  const largeMatB = new THREE.MeshStandardMaterial({
    name: 'Steel_Truss',
    color: '#a3a8b0',
    roughness: 0.32,
    metalness: 0.85,
  })
  const monolith = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 5.0, 2.2),
    largeMatA
  )
  monolith.name = 'Tower_Core'
  monolith.position.set(-1.5, -2.0, 0.8)
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.4, 2.4),
    largeMatB
  )
  cap.name = 'Tower_Crown'
  cap.position.set(-1.5, 0.3, 0.8)
  largeGroup.add(monolith, cap)

  // 5. test_sphere.glb (smooth sphere, 0.70m diameter, for aspect-ratio stretching check)
  const sphereGroup = new THREE.Group()
  sphereGroup.name = 'Test_Sphere'
  const sphereMat = new THREE.MeshStandardMaterial({
    name: 'Calibration_Sphere_Mat',
    color: '#d4d4d8',
    roughness: 0.4,
    metalness: 0.2,
  })
  const sphereMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 48, 36),
    sphereMat
  )
  sphereMesh.name = 'Calibration_Sphere'
  sphereGroup.add(sphereMesh)

  return {
    'clean_multipart.glb': await exportToBase64(exporter, cleanCrate),
    'dense_blob.glb': await exportToBase64(exporter, denseBlob),
    'tiny_prop.glb': await exportToBase64(exporter, tinyGroup),
    'large_asset.glb': await exportToBase64(exporter, largeGroup),
    'test_sphere.glb': await exportToBase64(exporter, sphereGroup),
  }
}
