import * as THREE from 'three'
import type { DimensionsMeters, ModelStats } from '../types/comparator'

export const WIREFRAME_OVERLAY_FLAG = '__mintWireframeOverlay'

export function isWireframeOverlay(obj: THREE.Object3D): boolean {
  return Boolean(obj.userData?.[WIREFRAME_OVERLAY_FLAG])
}

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'envMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'lightMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularIntensityMap',
  'specularColorMap',
  'transmissionMap',
  'thicknessMap',
] as const

function disposeMaterial(material: THREE.Material) {
  const rec = material as unknown as Record<string, unknown>
  for (const key of TEXTURE_KEYS) {
    const tex = rec[key]
    if (tex instanceof THREE.Texture) {
      tex.dispose()
    }
  }
  material.dispose()
}

export function disposeObject3D(
  root: THREE.Object3D,
  originalMaterials?: WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>,
  sharedMaterials?: Set<THREE.Material>
): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return

    if (!isWireframeOverlay(obj) && obj.geometry) {
      geometries.add(obj.geometry)
    }

    const collectMat = (mat: THREE.Material | THREE.Material[] | undefined) => {
      if (!mat) return
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (!sharedMaterials?.has(m)) materials.add(m)
        }
      } else if (!sharedMaterials?.has(mat)) {
        materials.add(mat)
      }
    }

    collectMat(obj.material)
    if (originalMaterials?.has(obj)) {
      collectMat(originalMaterials.get(obj))
      originalMaterials.delete(obj)
    }
  })

  for (const geom of geometries) {
    geom.dispose()
  }
  for (const mat of materials) {
    disposeMaterial(mat)
  }
}

export function alignModelToFloor(root: THREE.Object3D): {
  dimensions: DimensionsMeters
  maxDim: number
} {
  root.position.set(0, 0, 0)
  root.updateMatrixWorld(true)

  const box = new THREE.Box3()
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !isWireframeOverlay(obj)) {
      box.expandByObject(obj)
    }
  })

  if (box.isEmpty()) {
    return {
      dimensions: { width: 0, height: 0, depth: 0 },
      maxDim: 1,
    }
  }

  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())

  root.position.set(-center.x, -box.min.y, -center.z)
  root.updateMatrixWorld(true)

  const dimensions: DimensionsMeters = {
    width: size.x,
    height: size.y,
    depth: size.z,
  }
  const maxDim = Math.max(size.x, size.y, size.z, 1e-4)

  return { dimensions, maxDim }
}

export function computeScaleFactor(
  maxDim: number,
  scaleMode: 'true' | 'normalized'
): number {
  if (scaleMode === 'normalized') {
    return 1.0 / Math.max(maxDim, 1e-4)
  }
  return 1
}

export function estimateGeometryBinaryBytes(root: THREE.Object3D): number {
  let bytes = 4096 // GLB header + JSON chunk + material definitions overhead
  const seenGeoms = new Set<THREE.BufferGeometry>()
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || isWireframeOverlay(obj)) return
    const geom = obj.geometry
    if (!geom || seenGeoms.has(geom)) return
    seenGeoms.add(geom)

    for (const attr of Object.values(geom.attributes)) {
      if (attr instanceof THREE.BufferAttribute) {
        bytes += attr.array.byteLength
      }
    }
    if (geom.index) {
      bytes += geom.index.array.byteLength
    }
  })
  return bytes
}

export function computeModelStats(
  root: THREE.Object3D,
  dimensionsMeters: DimensionsMeters,
  fileSizeBytes: number,
  isDemo: boolean,
  originalMaterials?: WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>
): ModelStats {
  let triangleCount = 0
  let vertexCount = 0
  let meshCount = 0
  const partNames: string[] = []
  const uniqueMaterials = new Set<THREE.Material>()

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || isWireframeOverlay(obj)) return

    meshCount += 1
    const rawName = obj.name?.trim() || obj.parent?.name?.trim() || `Mesh_${meshCount}`
    partNames.push(rawName)

    const geom = obj.geometry
    if (geom) {
      const pos = geom.getAttribute('position')
      if (pos) {
        vertexCount += pos.count
        if (geom.index) {
          triangleCount += Math.floor(geom.index.count / 3)
        } else {
          triangleCount += Math.floor(pos.count / 3)
        }
      }
    }

    const matRef = originalMaterials?.get(obj) ?? obj.material
    if (Array.isArray(matRef)) {
      for (const m of matRef) uniqueMaterials.add(m)
    } else if (matRef) {
      uniqueMaterials.add(matRef)
    }
  })

  return {
    triangleCount,
    vertexCount,
    meshCount,
    partNames,
    materialCount: uniqueMaterials.size,
    dimensionsMeters,
    fileSizeBytes,
    isDemo,
  }
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(2)} MB`
}

export function formatDimensions(d: DimensionsMeters): string {
  const fmt = (v: number) => (v >= 10 ? v.toFixed(1) : v.toFixed(2))
  return `${fmt(d.width)} × ${fmt(d.height)} × ${fmt(d.depth)} m`
}
