import * as THREE from 'three';
import type { MaterialInfo, ParsedScene, SceneNode } from '../types/scene';

function round3(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function getGeometryTriangleCount(geometry: THREE.BufferGeometry): number {
  if (geometry.index) {
    return Math.floor(geometry.index.count / 3);
  }
  const position = geometry.getAttribute('position');
  if (!position) return 0;
  return Math.floor(position.count / 3);
}

function formatPad(n: number): string {
  return String(n).padStart(2, '0');
}

function extractMaterialMeta(
  mat: THREE.Material,
  fallbackIndex: number
): Omit<MaterialInfo, 'meshCount'> {
  const originalName = mat.name ?? '';
  const trimmed = originalName.trim();
  const isUnnamed = trimmed.length === 0;
  const name = isUnnamed ? `Material_${formatPad(fallbackIndex)}` : trimmed;

  let color = '#858585';
  let emissive: string | null = null;
  let roughness: number | null = null;
  let metalness: number | null = null;

  if ('color' in mat && mat.color instanceof THREE.Color) {
    color = `#${mat.color.getHexString()}`;
  }

  if ('emissive' in mat && mat.emissive instanceof THREE.Color) {
    const hex = mat.emissive.getHex();
    if (hex !== 0) {
      emissive = `#${mat.emissive.getHexString()}`;
    }
  }

  if ('roughness' in mat && typeof mat.roughness === 'number') {
    roughness = Math.round(mat.roughness * 100) / 100;
  }

  if ('metalness' in mat && typeof mat.metalness === 'number') {
    metalness = Math.round(mat.metalness * 100) / 100;
  }

  return {
    uuid: mat.uuid,
    name,
    originalName,
    isUnnamed,
    type: mat.type,
    color,
    emissive,
    roughness,
    metalness,
  };
}

export function parseThreeScene(
  rootObject: THREE.Object3D,
  fileName: string,
  isDemo: boolean
): ParsedScene {
  rootObject.updateMatrixWorld(true);

  let meshCounter = 0;
  let groupCounter = 0;
  let materialCounter = 0;
  let totalTriangles = 0;

  const meshes: SceneNode[] = [];
  const materialMap = new Map<string, MaterialInfo>();
  const meshBox = new THREE.Box3();
  const meshSize = new THREE.Vector3();

  function registerMaterial(mat: THREE.Material): MaterialInfo {
    const existing = materialMap.get(mat.uuid);
    if (existing) {
      existing.meshCount += 1;
      return existing;
    }
    materialCounter += 1;
    const meta = extractMaterialMeta(mat, materialCounter);
    const info: MaterialInfo = { ...meta, meshCount: 1 };
    materialMap.set(mat.uuid, info);
    return info;
  }

  function walk(obj: THREE.Object3D, isRoot: boolean): SceneNode {
    const originalName = obj.name ?? '';
    const trimmed = originalName.trim();
    const isUnnamed = trimmed.length === 0;

    let nodeType: SceneNode['type'] = 'Object3D';
    let displayName = trimmed;

    if (obj instanceof THREE.Mesh) {
      nodeType = 'Mesh';
      if (isUnnamed) {
        meshCounter += 1;
        displayName = `Mesh_${formatPad(meshCounter)}`;
      }
    } else if (obj instanceof THREE.Scene) {
      nodeType = 'Scene';
      if (isUnnamed) {
        displayName = isRoot ? 'Scene_Root' : `Group_${formatPad(++groupCounter)}`;
      }
    } else if (obj instanceof THREE.Group) {
      nodeType = 'Group';
      if (isUnnamed) {
        displayName = isRoot ? 'Scene_Root' : `Group_${formatPad(++groupCounter)}`;
      }
    } else {
      nodeType = 'Object3D';
      if (isUnnamed) {
        displayName = isRoot ? 'Scene_Root' : `Node_${formatPad(++groupCounter)}`;
      }
    }

    let materialName: string | null = null;
    const materialNames: string[] = [];
    let triangleCount = 0;
    let boundingSize: [number, number, number] = [0, 0, 0];

    if (obj instanceof THREE.Mesh) {
      triangleCount = getGeometryTriangleCount(obj.geometry);
      totalTriangles += triangleCount;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) {
          const info = registerMaterial(m);
          materialNames.push(info.name);
        }
      }
      materialName = materialNames.length > 0 ? materialNames.join(', ') : null;

      meshBox.setFromObject(obj);
      if (!meshBox.isEmpty()) {
        meshBox.getSize(meshSize);
        boundingSize = [round3(meshSize.x), round3(meshSize.y), round3(meshSize.z)];
      }
    }

    const children: SceneNode[] = [];
    for (const child of obj.children) {
      // Skip non-renderable helper/light/camera objects unless they hold mesh children
      if (
        child instanceof THREE.Mesh ||
        child instanceof THREE.Group ||
        child instanceof THREE.Scene ||
        child.children.length > 0
      ) {
        children.push(walk(child, false));
      }
    }

    const node: SceneNode = {
      uuid: obj.uuid,
      name: displayName,
      originalName,
      isUnnamed,
      type: nodeType,
      visible: obj.visible,
      materialName,
      materialNames,
      position: [round3(obj.position.x), round3(obj.position.y), round3(obj.position.z)],
      rotation: [round3(obj.rotation.x), round3(obj.rotation.y), round3(obj.rotation.z)],
      scale: [round3(obj.scale.x), round3(obj.scale.y), round3(obj.scale.z)],
      triangleCount,
      boundingSize,
      children,
    };

    if (nodeType === 'Mesh') {
      meshes.push(node);
    }

    return node;
  }

  const root = walk(rootObject, true);

  const wholeBox = new THREE.Box3().setFromObject(rootObject);
  const wholeSize = new THREE.Vector3();
  if (!wholeBox.isEmpty()) {
    wholeBox.getSize(wholeSize);
  }

  const materials = Array.from(materialMap.values());

  return {
    fileName,
    isDemo,
    root,
    meshes,
    materials,
    stats: {
      triangles: totalTriangles,
      meshes: meshes.length,
      materials: materials.length,
      dimensions: {
        width: round3(wholeSize.x),
        height: round3(wholeSize.y),
        depth: round3(wholeSize.z),
      },
    },
  };
}

export function disposeObject3D(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeometries.add(obj.geometry);
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !disposedMaterials.has(mat)) {
          // Dispose any bound textures on the material
          for (const value of Object.values(mat)) {
            if (value instanceof THREE.Texture && !disposedTextures.has(value)) {
              value.dispose();
              disposedTextures.add(value);
            }
          }
          mat.dispose();
          disposedMaterials.add(mat);
        }
      }
    }
  });
}
