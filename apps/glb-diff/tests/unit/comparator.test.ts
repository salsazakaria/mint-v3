import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  buildCleanSciFiCrate,
  buildMeltedBlobCrate,
} from '../../src/engine/demoModels'
import { dimensionDelta, ratioBadge } from '../../src/engine/metricDiff'
import {
  WIREFRAME_OVERLAY_FLAG,
  alignModelToFloor,
  computeModelStats,
  computeScaleFactor,
  formatBytes,
  formatDimensions,
  formatNumber,
} from '../../src/engine/modelUtils'
import type { ModelStats } from '../../src/types/comparator'

describe('modelUtils: geometry stats & Box3 floor alignment', () => {
  it('computes indexed and non-indexed triangle/mesh/material counts accurately', () => {
    const group = new THREE.Group()
    const matA = new THREE.MeshStandardMaterial({ color: 0xffffff })
    const matB = new THREE.MeshStandardMaterial({ color: 0x222222 })

    // BoxGeometry is indexed: 6 faces × 2 tris = 12 tris
    const indexedBox = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), matA)
    indexedBox.name = 'Chassis'

    // Non-indexed box: 12 tris (36 vertices)
    const nonIndexedGeom = new THREE.BoxGeometry(0.5, 0.5, 0.5).toNonIndexed()
    const nonIndexedBox = new THREE.Mesh(nonIndexedGeom, [matA, matB])
    nonIndexedBox.name = 'Cap'

    // Wireframe overlay child MUST be excluded from mesh & triangle stats
    const overlay = new THREE.Mesh(
      indexedBox.geometry,
      new THREE.MeshBasicMaterial({ wireframe: true })
    )
    overlay.userData[WIREFRAME_OVERLAY_FLAG] = true
    indexedBox.add(overlay)

    group.add(indexedBox, nonIndexedBox)

    const { dimensions } = alignModelToFloor(group)
    const stats = computeModelStats(group, dimensions, 2048, false)

    expect(stats.triangleCount).toBe(24)
    expect(stats.meshCount).toBe(2)
    expect(stats.partNames).toEqual(['Chassis', 'Cap'])
    expect(stats.materialCount).toBe(2)
    expect(stats.fileSizeBytes).toBe(2048)
  })

  it('centers multi-mesh groups horizontally and snaps minY to 0', () => {
    const group = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial()

    const part1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
    part1.position.set(10, -4, -6) // x: [9.5, 10.5], y: [-4.5, -3.5], z: [-6.5, -5.5]

    const part2 = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 1), mat)
    part2.position.set(12, -1, -6) // x: [11, 13], y: [-2.5, 0.5], z: [-6.5, -5.5]

    group.add(part1, part2)

    const { dimensions, maxDim } = alignModelToFloor(group)

    expect(dimensions.width).toBeCloseTo(3.5, 5)
    expect(dimensions.height).toBeCloseTo(5.0, 5)
    expect(dimensions.depth).toBeCloseTo(1.0, 5)
    expect(maxDim).toBeCloseTo(5.0, 5)

    const postBox = new THREE.Box3().setFromObject(group)
    const center = postBox.getCenter(new THREE.Vector3())
    expect(postBox.min.y).toBeCloseTo(0, 5)
    expect(center.x).toBeCloseTo(0, 5)
    expect(center.z).toBeCloseTo(0, 5)
  })

  it('handles empty / degenerate groups gracefully without NaN', () => {
    const emptyGroup = new THREE.Group()
    const { dimensions, maxDim } = alignModelToFloor(emptyGroup)

    expect(dimensions).toEqual({ width: 0, height: 0, depth: 0 })
    expect(maxDim).toBe(1)

    const stats = computeModelStats(emptyGroup, dimensions, 0, false)
    expect(stats.triangleCount).toBe(0)
    expect(stats.meshCount).toBe(0)
    expect(stats.materialCount).toBe(0)
    expect(stats.partNames).toEqual([])
  })

  it('uses original WeakMap materials when counting materials under override shading', () => {
    const group = new THREE.Group()
    const orig1 = new THREE.MeshStandardMaterial()
    const orig2 = new THREE.MeshStandardMaterial()
    const clay = new THREE.MeshStandardMaterial()

    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), clay)
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), clay)
    group.add(m1, m2)

    const origMap = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>()
    origMap.set(m1, orig1)
    origMap.set(m2, orig2)

    const { dimensions } = alignModelToFloor(group)
    const stats = computeModelStats(group, dimensions, 512, false, origMap)
    expect(stats.materialCount).toBe(2)
  })
})

describe('scale alignment: True Scale (1:1) vs Normalized Fit (1.0m max)', () => {
  it('returns 1 in True Scale mode for any object size', () => {
    expect(computeScaleFactor(0.1, 'true')).toBe(1)
    expect(computeScaleFactor(0.62, 'true')).toBe(1)
    expect(computeScaleFactor(5.0, 'true')).toBe(1)
  })

  it('scales any object so max dimension becomes 1.0m in Normalized Fit mode', () => {
    expect(computeScaleFactor(0.1, 'normalized')).toBeCloseTo(10, 6)
    expect(computeScaleFactor(5.0, 'normalized')).toBeCloseTo(0.2, 6)
    expect(computeScaleFactor(0.5, 'normalized')).toBeCloseTo(2.0, 6)

    // Verify 0.1m * factor === 1.0m and 5.0m * factor === 1.0m
    expect(0.1 * computeScaleFactor(0.1, 'normalized')).toBeCloseTo(1.0, 6)
    expect(5.0 * computeScaleFactor(5.0, 'normalized')).toBeCloseTo(1.0, 6)

    // Degenerate tiny/zero maxDim is safely clamped
    expect(Number.isFinite(computeScaleFactor(0, 'normalized'))).toBe(true)
    expect(computeScaleFactor(0, 'normalized')).toBe(10000)
  })
})

describe('formatting helpers: file size, numbers, dimensions', () => {
  it('formats bytes across B, KB, and MB ranges', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(45_670)).toBe('44.6 KB')
    expect(formatBytes(420_000)).toBe('410 KB')
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB')
    expect(formatBytes(2.75 * 1024 * 1024)).toBe('2.75 MB')
  })

  it('formats integers with US thousands separators', () => {
    expect(formatNumber(820)).toBe('820')
    expect(formatNumber(18252)).toBe('18,252')
    expect(formatNumber(1_250_000)).toBe('1,250,000')
  })

  it('formats meter dimensions cleanly', () => {
    expect(formatDimensions({ width: 0.62, height: 0.56, depth: 0.54 })).toBe(
      '0.62 × 0.56 × 0.54 m'
    )
    expect(formatDimensions({ width: 12.34, height: 5.0, depth: 0.1 })).toBe(
      '12.3 × 5.00 × 0.10 m'
    )
  })
})

describe('metricDiff: ratioBadge and dimensionDelta', () => {
  it('detects ties cleanly', () => {
    expect(ratioBadge(100, 100, true)).toEqual({ winner: 'tie', text: 'Equal' })
    expect(ratioBadge(3, 3, false)).toEqual({ winner: 'tie', text: 'Equal' })
  })

  it('formats ratio badges for large diffs (>= 1.5x)', () => {
    expect(ratioBadge(820, 18252, true)).toEqual({
      winner: 'A',
      text: 'A · 22.3× lighter',
    })
    expect(ratioBadge(6, 1, false)).toEqual({
      winner: 'A',
      text: 'A · 6.0× more',
    })
    expect(ratioBadge(5000, 1000, true)).toEqual({
      winner: 'B',
      text: 'B · 5.0× lighter',
    })
  })

  it('formats percentage diffs for moderate differences (< 1.5x)', () => {
    expect(ratioBadge(800, 1000, true)).toEqual({
      winner: 'A',
      text: 'A −20%',
    })
    expect(ratioBadge(100, 125, false)).toEqual({
      winner: 'B',
      text: 'B +20%',
    })
  })

  it('handles zero minimum values without division by zero', () => {
    expect(ratioBadge(0, 5, true)).toEqual({ winner: 'A', text: 'A +5' })
    expect(ratioBadge(4, 0, false)).toEqual({ winner: 'A', text: 'A +4' })
  })

  it('computes dimensionDelta accurately for matched and mismatched scales', () => {
    const makeStats = (w: number, h: number, d: number): ModelStats => ({
      triangleCount: 100,
      vertexCount: 300,
      meshCount: 1,
      partNames: ['A'],
      materialCount: 1,
      dimensionsMeters: { width: w, height: h, depth: d },
      fileSizeBytes: 1024,
      isDemo: false,
    })

    expect(
      dimensionDelta(makeStats(1.0, 1.0, 1.0), makeStats(1.02, 0.99, 1.0))
    ).toBe('Matched scale')
    expect(
      dimensionDelta(makeStats(0.1, 0.1, 0.1), makeStats(5.0, 5.0, 5.0))
    ).toBe('50.00× scale diff')
  })
})

describe('procedural demo pair integrity', () => {
  it('builds Clean_Topology with 6 named parts, 3 materials, and ~0.6m scale', () => {
    const crate = buildCleanSciFiCrate()
    const { dimensions } = alignModelToFloor(crate)
    const stats = computeModelStats(crate, dimensions, 1000, true)

    expect(stats.meshCount).toBe(6)
    expect(stats.partNames).toEqual([
      'Base',
      'Frame',
      'Lid',
      'Latch_L',
      'Latch_R',
      'Core',
    ])
    expect(stats.materialCount).toBe(3)
    expect(stats.triangleCount).toBeGreaterThan(500)
    expect(stats.triangleCount).toBeLessThan(2000)
    expect(dimensions.height).toBeGreaterThan(0.5)
    expect(dimensions.height).toBeLessThan(0.7)
  })

  it('builds Melted_Blob with 1 dense mesh (~18k tris) and 1 material', () => {
    const blob = buildMeltedBlobCrate()
    const { dimensions } = alignModelToFloor(blob)
    const stats = computeModelStats(blob, dimensions, 1000, true)

    expect(stats.meshCount).toBe(1)
    expect(stats.materialCount).toBe(1)
    expect(stats.triangleCount).toBeGreaterThan(15000)
    expect(stats.triangleCount).toBeLessThan(22000)
  })
})
