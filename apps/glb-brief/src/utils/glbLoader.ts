import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class GlbLoadError extends Error {
  public readonly code: 'INVALID_FORMAT' | 'COMPRESSED_UNSUPPORTED' | 'PARSE_FAILED' | 'TIMEOUT';

  constructor(
    code: 'INVALID_FORMAT' | 'COMPRESSED_UNSUPPORTED' | 'PARSE_FAILED' | 'TIMEOUT',
    message: string,
  ) {
    super(message);
    this.name = 'GlbLoadError';
    this.code = code;
  }
}

export interface ParsedGlbResult {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  fileName: string;
  fileSizeBytes: number;
}

const GLB_MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK_TYPE = 0x4e4f534a; // "JSON"
const PARSE_TIMEOUT_MS = 5000;

/**
 * Inspects the GLB binary header & JSON chunk before invoking Three.js GLTFLoader
 * to fail fast on non-GLB files or Draco / Meshopt compressed assets (zero external decoders).
 */
function inspectGlbHeader(buffer: ArrayBuffer): void {
  if (buffer.byteLength < 20) {
    throw new GlbLoadError(
      'INVALID_FORMAT',
      'File is too small to be a valid binary .glb asset.',
    );
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    throw new GlbLoadError(
      'INVALID_FORMAT',
      'Invalid binary header. Please drop a valid binary .glb file (glTF 2.0).',
    );
  }

  const version = view.getUint32(4, true);
  if (version !== 2) {
    throw new GlbLoadError(
      'INVALID_FORMAT',
      `Unsupported glTF binary version (${version}). Only glTF 2.0 .glb files are supported.`,
    );
  }

  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType === JSON_CHUNK_TYPE && 20 + chunkLength <= buffer.byteLength) {
    try {
      const jsonBytes = new Uint8Array(buffer, 20, chunkLength);
      const jsonText = new TextDecoder('utf-8').decode(jsonBytes);
      const parsed = JSON.parse(jsonText) as {
        extensionsRequired?: string[];
        extensionsUsed?: string[];
      };

      const required = parsed.extensionsRequired ?? [];
      const used = parsed.extensionsUsed ?? [];
      const hasDraco =
        required.includes('KHR_draco_mesh_compression') ||
        used.includes('KHR_draco_mesh_compression');
      const hasMeshopt =
        required.includes('EXT_meshopt_compression') ||
        used.includes('EXT_meshopt_compression');

      if (hasDraco || hasMeshopt) {
        const codecs = [
          hasDraco ? 'Draco (KHR_draco_mesh_compression)' : null,
          hasMeshopt ? 'Meshopt (EXT_meshopt_compression)' : null,
        ]
          .filter(Boolean)
          .join(' & ');

        throw new GlbLoadError(
          'COMPRESSED_UNSUPPORTED',
          `This .glb uses ${codecs}. Because GLB → Brief runs 100% offline with zero external decoder fetches, please re-export uncompressed or decompress locally (e.g., gltf-transform copy) and try again.`,
        );
      }
    } catch (err) {
      if (err instanceof GlbLoadError) throw err;
      // Fall through to GLTFLoader if JSON peek had trailing padding quirks
    }
  }
}

export async function parseGlbFile(file: File): Promise<ParsedGlbResult> {
  if (!file.name.toLowerCase().endsWith('.glb')) {
    throw new GlbLoadError(
      'INVALID_FORMAT',
      `"${file.name}" is not a .glb file. Please upload a binary glTF (.glb) model.`,
    );
  }

  const buffer = await file.arrayBuffer();
  inspectGlbHeader(buffer);

  const loader = new GLTFLoader();

  const parsePromise = loader.parseAsync(buffer, '');
  const timeoutPromise = new Promise<never>((_, reject) => {
    window.setTimeout(() => {
      reject(
        new GlbLoadError(
          'TIMEOUT',
          'Parsing timed out after 5s. If this .glb uses Draco/Meshopt compression or external URI dependencies, export as a self-contained uncompressed .glb.',
        ),
      );
    }, PARSE_TIMEOUT_MS);
  });

  try {
    const gltf = await Promise.race([parsePromise, timeoutPromise]);
    return {
      scene: gltf.scene,
      animations: gltf.animations ?? [],
      fileName: file.name,
      fileSizeBytes: file.size,
    };
  } catch (err) {
    if (err instanceof GlbLoadError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (/draco|meshopt/i.test(msg)) {
      throw new GlbLoadError(
        'COMPRESSED_UNSUPPORTED',
        `Compressed .glb detected (${msg}). Export without Draco/Meshopt compression to inspect offline.`,
      );
    }
    throw new GlbLoadError(
      'PARSE_FAILED',
      `Could not parse "${file.name}": ${msg || 'corrupt or unsupported .glb payload.'}`,
    );
  }
}
