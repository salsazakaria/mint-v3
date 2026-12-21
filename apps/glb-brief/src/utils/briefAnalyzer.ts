import * as THREE from 'three';
import type {
  AnimationClipInfo,
  DiagnosticItem,
  MaterialInfo,
  MaterialMapFlags,
  MeshNodeInfo,
  PolyBudget,
  SceneReport,
} from '../types/brief';

export interface AnalyzeSceneOptions {
  fileName: string;
  fileSizeBytes: number;
  animations?: THREE.AnimationClip[];
  polyBudget?: PolyBudget;
  isDemo?: boolean;
}

const GENERIC_NAME_PATTERN =
  /^(mesh|object|node|geometry|primitive|polysurface|default|shape|group|cube|box|sphere|cylinder|plane|model)([._ -]?\d+)?$/i;

export function isGenericOrBlankName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  return GENERIC_NAME_PATTERN.test(trimmed);
}

function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

function formatBudgetLabel(budget: PolyBudget): string {
  if (budget === 15000) return '15k (Web/Mobile)';
  if (budget === 50000) return '50k (Game)';
  return '100k (Hero)';
}

function extractMaterialInfo(
  mat: THREE.Material,
  fallbackIndex: number,
): MaterialInfo {
  const std = mat as THREE.MeshStandardMaterial & {
    color?: THREE.Color;
    roughness?: number;
    metalness?: number;
    map?: THREE.Texture | null;
    normalMap?: THREE.Texture | null;
    roughnessMap?: THREE.Texture | null;
    metalnessMap?: THREE.Texture | null;
    emissiveMap?: THREE.Texture | null;
    aoMap?: THREE.Texture | null;
  };

  const hasMaps: MaterialMapFlags = {
    map: Boolean(std.map),
    normalMap: Boolean(std.normalMap),
    roughnessMap: Boolean(std.roughnessMap),
    metalnessMap: Boolean(std.metalnessMap),
    emissiveMap: Boolean(std.emissiveMap),
    aoMap: Boolean(std.aoMap),
  };

  const cleanName = mat.name?.trim() || `Unnamed_Material_${String(fallbackIndex).padStart(2, '0')}`;

  return {
    name: cleanName,
    type: mat.type || 'Material',
    colorHex: std.color instanceof THREE.Color ? `#${std.color.getHexString()}` : null,
    roughness: typeof std.roughness === 'number' && Number.isFinite(std.roughness)
      ? round3(std.roughness)
      : null,
    metalness: typeof std.metalness === 'number' && Number.isFinite(std.metalness)
      ? round3(std.metalness)
      : null,
    opacity: round3(typeof mat.opacity === 'number' ? mat.opacity : 1),
    transparent: Boolean(mat.transparent),
    doubleSided: mat.side === THREE.DoubleSide,
    hasMaps,
  };
}

function computeMeshTriangles(geom: THREE.BufferGeometry): number {
  const pos = geom.getAttribute('position');
  if (!pos || pos.count === 0) return 0;
  if (geom.index) {
    return Math.floor(geom.index.count / 3);
  }
  return Math.floor(pos.count / 3);
}

/**
 * Pure diagnostic calculation so switching Poly Budget updates diagnostics
 * deterministically without needing to re-traverse the 3D scene graph.
 */
export function computeDiagnostics(
  report: Omit<SceneReport, 'diagnostics'>,
  polyBudget: PolyBudget,
): DiagnosticItem[] {
  const diagnostics: DiagnosticItem[] = [];

  // 1. EMPTY_SCENE
  if (
    report.isEmpty ||
    report.meshCount === 0 ||
    !Number.isFinite(report.dimensionsMeters.x) ||
    !Number.isFinite(report.dimensionsMeters.y) ||
    !Number.isFinite(report.dimensionsMeters.z) ||
    (report.dimensionsMeters.x === 0 &&
      report.dimensionsMeters.y === 0 &&
      report.dimensionsMeters.z === 0)
  ) {
    diagnostics.push({
      code: 'EMPTY_SCENE',
      severity: 'error',
      title: 'Empty or degenerate scene',
      reading: `${report.meshCount} valid meshes`,
      detail: 'No valid renderable mesh geometry or finite bounding volume was detected.',
      fixHint: 'Verify the .glb export includes visible mesh geometry with valid position buffers.',
    });
    return diagnostics;
  }

  // 2. FLOOR_OFFSET (|minY| > 0.01m)
  if (Math.abs(report.minY) > 0.01) {
    const floating = report.minY > 0;
    const sign = floating ? '+' : '';
    const shiftY = -report.minY;
    const shiftSign = shiftY >= 0 ? '+' : '';
    diagnostics.push({
      code: 'FLOOR_OFFSET',
      severity: 'warn',
      title: floating ? 'Model floats above floor plane' : 'Model sinks below floor plane',
      reading: `minY = ${sign}${report.minY.toFixed(2)}m`,
      detail: floating
        ? `Lowest vertex rests ${report.minY.toFixed(3)}m above Y = 0.`
        : `Lowest vertex extends ${Math.abs(report.minY).toFixed(3)}m below Y = 0.`,
      fixHint: `Offset root Y by ${shiftSign}${shiftY.toFixed(3)}m on load (or re-ground origin to bottom).`,
    });
  }

  // 3. OFF_CENTER_PIVOT: horizontal center offset > max(0.05m, 0.1 * maxHorizontalSpan)
  const maxHorizontalSpan = Math.max(report.dimensionsMeters.x, report.dimensionsMeters.z);
  const pivotThreshold = Math.max(0.05, 0.1 * maxHorizontalSpan);
  if (report.pivotOffset.distance > pivotThreshold) {
    const cx = report.pivotOffset.x;
    const cz = report.pivotOffset.z;
    const cxStr = `${cx >= 0 ? '+' : ''}${cx.toFixed(2)}m`;
    const czStr = `${cz >= 0 ? '+' : ''}${cz.toFixed(2)}m`;
    diagnostics.push({
      code: 'OFF_CENTER_PIVOT',
      severity: 'warn',
      title: 'Off-center horizontal pivot',
      reading: `X ${cxStr}, Z ${czStr}`,
      detail: `Bounding center is ${report.pivotOffset.distance.toFixed(3)}m from (0, 0) (threshold ${pivotThreshold.toFixed(3)}m).`,
      fixHint: `Translate root by X ${(-cx).toFixed(3)}m, Z ${(-cz).toFixed(3)}m to center pivot.`,
    });
  }

  // 4. SCALE_ANOMALY: maxDim < 0.05m or > 20m
  const maxDim = Math.max(
    report.dimensionsMeters.x,
    report.dimensionsMeters.y,
    report.dimensionsMeters.z,
  );
  if (maxDim < 0.05) {
    diagnostics.push({
      code: 'SCALE_ANOMALY',
      severity: 'warn',
      title: 'Unusually small asset scale',
      reading: `max = ${maxDim.toFixed(4)}m`,
      detail: 'Largest dimension is under 5cm — likely exported in millimeters instead of meters.',
      fixHint: 'Verify unit scale in DCC tool or apply an explicit unit scale multiplier on load.',
    });
  } else if (maxDim > 20) {
    diagnostics.push({
      code: 'SCALE_ANOMALY',
      severity: 'warn',
      title: 'Unusually large asset scale',
      reading: `max = ${maxDim.toFixed(2)}m`,
      detail: 'Largest dimension exceeds 20m — likely exported in centimeters as meters (100×).',
      fixHint: 'Check export unit conversion (e.g., scale by 0.01 if authored in centimeters).',
    });
  }

  // 5. UNNAMED_MESHES
  if (report.unnamedMeshNames.length > 0) {
    const count = report.unnamedMeshNames.length;
    const preview = report.unnamedMeshNames.slice(0, 3).join(', ');
    const overflow = count > 3 ? ` +${count - 3} more` : '';
    diagnostics.push({
      code: 'UNNAMED_MESHES',
      severity: 'warn',
      title: count === 1 ? '1 unnamed or generic mesh' : `${count} unnamed or generic meshes`,
      reading: `${preview}${overflow}`,
      detail: 'Blank or generic mesh names make deterministic scene queries fragile for coding agents.',
      fixHint: 'Rename meshes to semantic identifiers before querying via getObjectByName().',
    });
  }

  // 6. SINGLE_MESH_RISK
  if (report.meshCount === 1) {
    diagnostics.push({
      code: 'SINGLE_MESH_RISK',
      severity: 'warn',
      title: 'Single merged mesh',
      reading: '1 mesh node',
      detail: 'Entire asset is fused into one mesh; sub-parts cannot be animated or toggled independently.',
      fixHint: 'Do not assume named child parts exist; split movable components in DCC if interactivity is needed.',
    });
  }

  // 7. HIGH_POLY_BUDGET
  if (report.triangleCount > polyBudget) {
    diagnostics.push({
      code: 'HIGH_POLY_BUDGET',
      severity: 'warn',
      title: 'Triangle count exceeds budget',
      reading: `${report.triangleCount.toLocaleString()} / ${formatBudgetLabel(polyBudget)}`,
      detail: `Geometry exceeds the selected ${polyBudget.toLocaleString()} triangle target by ${(report.triangleCount - polyBudget).toLocaleString()} tris.`,
      fixHint: `Decimate or create LODs targeting ≤ ${polyBudget.toLocaleString()} triangles for this pipeline.`,
    });
  }

  // 8. ANIMATION_CLIPS (info)
  if (report.animationClips.length > 0) {
    const totalClips = report.animationClips.length;
    const names = report.animationClips
      .slice(0, 3)
      .map((c) => `${c.name} (${c.durationSec.toFixed(2)}s)`)
      .join(', ');
    diagnostics.push({
      code: 'ANIMATION_CLIPS',
      severity: 'info',
      title: totalClips === 1 ? '1 embedded animation clip' : `${totalClips} embedded animation clips`,
      reading: names + (totalClips > 3 ? ` +${totalClips - 3} more` : ''),
      detail: 'Asset carries baked keyframe clips that can be driven via AnimationMixer.',
      fixHint: 'Use the exact listed clip names when creating AnimationMixer actions.',
    });
  }

  return diagnostics;
}

/**
 * Pure, testable scene analyzer. Inspects a parsed THREE.Object3D (excluding any viewport helpers)
 * and extracts spatial bounds, counts, PBR material summaries, and deterministic diagnostics.
 */
export function analyzeScene(
  root: THREE.Object3D,
  options: AnalyzeSceneOptions,
): SceneReport {
  const {
    fileName,
    fileSizeBytes,
    animations = [],
    polyBudget = 15000,
    isDemo = false,
  } = options;

  root.updateMatrixWorld(true);

  const sceneBox = new THREE.Box3();
  const meshInfos: MeshNodeInfo[] = [];
  const unnamedMeshNames: string[] = [];
  const materialMap = new Map<THREE.Material, MaterialInfo>();

  let triangleCount = 0;
  let vertexCount = 0;
  let estimatedDrawCalls = 0;
  let unnamedCounter = 0;
  let materialFallbackCounter = 0;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry;
    if (!geom) return;

    const posAttr = geom.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;

    const meshTris = computeMeshTriangles(geom);
    const meshVerts = posAttr.count;
    triangleCount += meshTris;
    vertexCount += meshVerts;

    // Bounding box for this mesh in world space
    geom.computeBoundingBox();
    const meshBox = new THREE.Box3();
    if (geom.boundingBox && !geom.boundingBox.isEmpty()) {
      meshBox.copy(geom.boundingBox).applyMatrix4(obj.matrixWorld);
      if (
        Number.isFinite(meshBox.min.x) &&
        Number.isFinite(meshBox.min.y) &&
        Number.isFinite(meshBox.min.z) &&
        Number.isFinite(meshBox.max.x) &&
        Number.isFinite(meshBox.max.y) &&
        Number.isFinite(meshBox.max.z)
      ) {
        sceneBox.union(meshBox);
      }
    }

    const meshSize = new THREE.Vector3();
    const meshCenter = new THREE.Vector3();
    if (!meshBox.isEmpty()) {
      meshBox.getSize(meshSize);
      meshBox.getCenter(meshCenter);
    }

    // Materials & draw calls
    const rawMats = Array.isArray(obj.material)
      ? obj.material
      : obj.material
        ? [obj.material]
        : [];
    const validMats = rawMats.filter(Boolean);
    estimatedDrawCalls += Math.max(1, validMats.length);

    const meshMaterialNames: string[] = [];
    for (const mat of validMats) {
      let info = materialMap.get(mat);
      if (!info) {
        materialFallbackCounter += 1;
        info = extractMaterialInfo(mat, materialFallbackCounter);
        materialMap.set(mat, info);
      }
      meshMaterialNames.push(info.name);
    }

    // Naming check
    const rawName = obj.name ?? '';
    const unnamed = isGenericOrBlankName(rawName);
    let displayName = rawName.trim();
    if (!displayName) {
      unnamedCounter += 1;
      displayName = `Unnamed_Mesh_${String(unnamedCounter).padStart(2, '0')}`;
    }
    if (unnamed) {
      unnamedMeshNames.push(displayName);
    }

    meshInfos.push({
      id: obj.uuid,
      rawName,
      displayName,
      isUnnamed: unnamed,
      materialNames: meshMaterialNames.length > 0 ? meshMaterialNames : ['(none)'],
      triangleCount: meshTris,
      vertexCount: meshVerts,
      localPosition: [
        round3(obj.position.x),
        round3(obj.position.y),
        round3(obj.position.z),
      ],
      boundingSize: [round3(meshSize.x), round3(meshSize.y), round3(meshSize.z)],
      worldCenter: [round3(meshCenter.x), round3(meshCenter.y), round3(meshCenter.z)],
    });
  });

  const isEmpty =
    meshInfos.length === 0 ||
    sceneBox.isEmpty() ||
    !Number.isFinite(sceneBox.min.x) ||
    !Number.isFinite(sceneBox.max.x);

  const dimsVec = new THREE.Vector3();
  const centerVec = new THREE.Vector3();
  const sphere = new THREE.Sphere();

  if (!isEmpty) {
    sceneBox.getSize(dimsVec);
    sceneBox.getCenter(centerVec);
    sceneBox.getBoundingSphere(sphere);
  }

  const materials = Array.from(materialMap.values());
  const hasTextures = materials.some((m) =>
    Object.values(m.hasMaps).some(Boolean),
  );

  const animationClips: AnimationClipInfo[] = animations.map((clip, i) => ({
    name: clip.name?.trim() || `Clip_${String(i + 1).padStart(2, '0')}`,
    durationSec: round3(clip.duration ?? 0),
    trackCount: clip.tracks?.length ?? 0,
  }));

  const pivotX = isEmpty ? 0 : round3(centerVec.x);
  const pivotZ = isEmpty ? 0 : round3(centerVec.z);
  const pivotDistance = round3(Math.hypot(pivotX, pivotZ));

  const baseReport: Omit<SceneReport, 'diagnostics'> = {
    fileName,
    fileSizeBytes,
    isDemo,
    isEmpty,
    triangleCount,
    vertexCount,
    meshCount: meshInfos.length,
    uniqueMaterialCount: materials.length,
    estimatedDrawCalls,
    dimensionsMeters: {
      x: isEmpty ? 0 : round3(dimsVec.x),
      y: isEmpty ? 0 : round3(dimsVec.y),
      z: isEmpty ? 0 : round3(dimsVec.z),
    },
    minY: isEmpty ? 0 : round3(sceneBox.min.y),
    maxY: isEmpty ? 0 : round3(sceneBox.max.y),
    boxMin: isEmpty
      ? [0, 0, 0]
      : [round3(sceneBox.min.x), round3(sceneBox.min.y), round3(sceneBox.min.z)],
    boxMax: isEmpty
      ? [0, 0, 0]
      : [round3(sceneBox.max.x), round3(sceneBox.max.y), round3(sceneBox.max.z)],
    boxCenter: isEmpty
      ? [0, 0, 0]
      : [round3(centerVec.x), round3(centerVec.y), round3(centerVec.z)],
    pivotOffset: {
      x: pivotX,
      z: pivotZ,
      distance: pivotDistance,
    },
    boundingSphereRadius: isEmpty ? 0 : round3(sphere.radius),
    hasTextures,
    animationClips,
    meshes: meshInfos,
    materials,
    unnamedMeshNames,
  };

  return {
    ...baseReport,
    diagnostics: computeDiagnostics(baseReport, polyBudget),
  };
}

export function withPolyBudget(
  report: SceneReport,
  polyBudget: PolyBudget,
): SceneReport {
  return {
    ...report,
    diagnostics: computeDiagnostics(report, polyBudget),
  };
}
