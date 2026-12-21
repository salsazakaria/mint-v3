import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ModelStats } from '../types/card';

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'envMap',
  'lightMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularMap',
  'specularColorMap',
  'specularIntensityMap',
  'transmissionMap',
  'thicknessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
] as const;

export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeometries.has(mesh.geometry)) {
      mesh.geometry.dispose();
      disposedGeometries.add(mesh.geometry);
    }

    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat || disposedMaterials.has(mat)) continue;
        const record = mat as unknown as Record<string, unknown>;
        for (const key of TEXTURE_KEYS) {
          const maybeTex = record[key];
          if (maybeTex instanceof THREE.Texture && !disposedTextures.has(maybeTex)) {
            maybeTex.dispose();
            disposedTextures.add(maybeTex);
          }
        }
        mat.dispose();
        disposedMaterials.add(mat);
      }
    }
  });
}

function inspectGlbHeader(buffer: ArrayBuffer): { valid: boolean; error?: string } {
  if (buffer.byteLength < 20) {
    return { valid: false, error: 'File is too small to be a valid binary .glb asset.' };
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  // "glTF" in ASCII little-endian is 0x46546C67
  if (magic !== 0x46546c67) {
    return {
      valid: false,
      error: 'Invalid file format. Please drop a binary .glb file (glTF 2.0).',
    };
  }

  const version = view.getUint32(4, true);
  if (version !== 2) {
    return {
      valid: false,
      error: `Unsupported glTF version (${version}). Only glTF 2.0 .glb files are supported.`,
    };
  }

  // Inspect first JSON chunk for unsupported offline compression extensions
  const chunk0Length = view.getUint32(12, true);
  const chunk0Type = view.getUint32(16, true);
  if (chunk0Type === 0x4e4f534a && 20 + chunk0Length <= buffer.byteLength) {
    try {
      const jsonBytes = new Uint8Array(buffer, 20, chunk0Length);
      const jsonText = new TextDecoder().decode(jsonBytes);
      const gltfJson = JSON.parse(jsonText) as {
        extensionsRequired?: string[];
        extensionsUsed?: string[];
      };
      const exts = new Set([
        ...(gltfJson.extensionsRequired ?? []),
        ...(gltfJson.extensionsUsed ?? []),
      ]);
      if (exts.has('KHR_draco_mesh_compression')) {
        return {
          valid: false,
          error:
            'This .glb uses Draco compression, which requires external decoders. Re-export uncompressed .glb to use offline.',
        };
      }
      if (exts.has('EXT_meshopt_compression')) {
        return {
          valid: false,
          error:
            'This .glb uses Meshopt compression, which requires external decoders. Re-export uncompressed .glb to use offline.',
        };
      }
    } catch {
      return {
        valid: false,
        error: 'Corrupted .glb JSON header. Could not parse model metadata.',
      };
    }
  }

  return { valid: true };
}

export async function parseGlbFile(file: File, timeoutMs = 4500): Promise<THREE.Group> {
  if (!file.name.toLowerCase().endsWith('.glb')) {
    throw new Error('Unsupported file type. Only binary .glb files are supported.');
  }

  const buffer = await file.arrayBuffer();
  const check = inspectGlbHeader(buffer);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid .glb file.');
  }

  const loader = new GLTFLoader();

  const parsePromise = loader.parseAsync(buffer, '').then((gltf) => {
    if (!gltf.scene) {
      throw new Error('This .glb contains no renderable scene.');
    }
    return gltf.scene;
  });

  let timeoutHandle: number | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = window.setTimeout(() => {
      reject(new Error('Parsing timed out. The .glb file may be invalid or too complex.'));
    }, timeoutMs);
  });

  try {
    return await Promise.race([parsePromise, timeoutPromise]);
  } catch (err) {
    if (err instanceof Error) {
      if (/DRACOLoader|draco/i.test(err.message)) {
        throw new Error(
          'This .glb uses Draco compression. Re-export as an uncompressed .glb for zero-upload offline rendering.'
        );
      }
      if (/MeshoptDecoder|meshopt/i.test(err.message)) {
        throw new Error(
          'This .glb uses Meshopt compression. Re-export as an uncompressed .glb for zero-upload offline rendering.'
        );
      }
      throw err;
    }
    throw new Error('Failed to load .glb model.');
  } finally {
    if (timeoutHandle !== undefined) {
      window.clearTimeout(timeoutHandle);
    }
  }
}

export interface NdcBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function computeNdcBounds(
  root: THREE.Object3D,
  camera: THREE.PerspectiveCamera
): NdcBounds {
  root.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
  }

  const { min, max } = box;
  const corners = [
    new THREE.Vector3(min.x, min.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(min.x, max.y, min.z),
    new THREE.Vector3(min.x, max.y, max.z),
    new THREE.Vector3(max.x, min.y, min.z),
    new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3(max.x, max.y, min.z),
    new THREE.Vector3(max.x, max.y, max.z),
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const c of corners) {
    c.project(camera);
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
  }

  return { minX, maxX, minY, maxY, minZ, maxZ };
}

export interface FramedModelResult {
  pivot: THREE.Group;
  stats: ModelStats;
  baseDistance: number;
  boundingRadius: number;
}

export function frameAndAnalyzeModel(
  source: THREE.Object3D,
  camera: THREE.PerspectiveCamera
): FramedModelResult {
  source.updateMatrixWorld(true);

  let triangleCount = 0;
  let meshCount = 0;

  source.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    meshCount += 1;
    const geo = mesh.geometry;
    if (geo.index) {
      triangleCount += Math.floor(geo.index.count / 3);
    } else if (geo.attributes.position) {
      triangleCount += Math.floor(geo.attributes.position.count / 3);
    }
  });

  const box = new THREE.Box3().setFromObject(source);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  if (box.isEmpty()) {
    size.set(1, 1, 1);
    center.set(0, 0, 0);
  } else {
    box.getSize(size);
    box.getCenter(center);
  }

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const sphere = new THREE.Sphere();
  if (box.isEmpty()) {
    sphere.radius = 0.75;
  } else {
    box.getBoundingSphere(sphere);
  }
  const radius = Math.max(sphere.radius, maxDim * 0.5, 0.001);

  // Wrap inside a clean pivot group centered on the geometry bounds
  const pivot = new THREE.Group();
  pivot.name = 'FramedModelPivot';
  source.position.sub(center);
  pivot.add(source);

  // Compute ideal camera distance to fit comfortably inside the card's 3D window
  const vFovRad = THREE.MathUtils.degToRad(camera.fov);
  const aspect = Math.max(camera.aspect, 0.5);
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);

  const distV = (size.y * 0.5) / Math.tan(vFovRad / 2);
  const distH = (size.x * 0.5) / Math.tan(hFovRad / 2);
  const distSphere = radius / Math.sin(Math.min(vFovRad, hFovRad) / 2);

  const baseDistance = Math.max(
    distV * 1.52,
    distH * 1.52,
    distSphere * 1.18,
    radius * 2.4
  );

  camera.near = Math.max(radius * 0.015, 0.0005);
  camera.far = Math.max(baseDistance * 18, radius * 60, 100);
  camera.position.set(0, radius * 0.14, baseDistance);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();

  return {
    pivot,
    stats: {
      triangleCount,
      meshCount: Math.max(meshCount, 1),
      dimensionsMeters: {
        x: size.x,
        y: size.y,
        z: size.z,
      },
      maxDimMeters: maxDim,
    },
    baseDistance,
    boundingRadius: radius,
  };
}
