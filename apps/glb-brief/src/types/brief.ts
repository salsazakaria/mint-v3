export type OutputFormat = 'agents' | 'cursor' | 'revision' | 'json';

export type DetailLevel = 'ultra-lean' | 'standard' | 'full-audit';

export type TargetPipeline =
  | 'three-r3f'
  | 'game-engine'
  | 'robotics-urdf'
  | 'ar-3d-print';

export type PolyBudget = 15000 | 50000 | 100000;

export type DiagnosticSeverity = 'ok' | 'info' | 'warn' | 'error';

export type DiagnosticCode =
  | 'FLOOR_OFFSET'
  | 'OFF_CENTER_PIVOT'
  | 'SCALE_ANOMALY'
  | 'UNNAMED_MESHES'
  | 'SINGLE_MESH_RISK'
  | 'HIGH_POLY_BUDGET'
  | 'ANIMATION_CLIPS'
  | 'EMPTY_SCENE';

export interface DiagnosticItem {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  title: string;
  reading: string;
  detail: string;
  fixHint: string;
}

export interface MeshNodeInfo {
  id: string;
  rawName: string;
  displayName: string;
  isUnnamed: boolean;
  materialNames: string[];
  triangleCount: number;
  vertexCount: number;
  localPosition: [number, number, number];
  boundingSize: [number, number, number];
  worldCenter: [number, number, number];
}

export interface MaterialMapFlags {
  map: boolean;
  normalMap: boolean;
  roughnessMap: boolean;
  metalnessMap: boolean;
  emissiveMap: boolean;
  aoMap: boolean;
}

export interface MaterialInfo {
  name: string;
  type: string;
  colorHex: string | null;
  roughness: number | null;
  metalness: number | null;
  opacity: number;
  transparent: boolean;
  doubleSided: boolean;
  hasMaps: MaterialMapFlags;
}

export interface AnimationClipInfo {
  name: string;
  durationSec: number;
  trackCount: number;
}

export interface SceneReport {
  fileName: string;
  fileSizeBytes: number;
  isDemo: boolean;
  isEmpty: boolean;
  triangleCount: number;
  vertexCount: number;
  meshCount: number;
  uniqueMaterialCount: number;
  estimatedDrawCalls: number;
  dimensionsMeters: { x: number; y: number; z: number };
  minY: number;
  maxY: number;
  boxMin: [number, number, number];
  boxMax: [number, number, number];
  boxCenter: [number, number, number];
  pivotOffset: { x: number; z: number; distance: number };
  boundingSphereRadius: number;
  hasTextures: boolean;
  animationClips: AnimationClipInfo[];
  meshes: MeshNodeInfo[];
  materials: MaterialInfo[];
  unnamedMeshNames: string[];
  diagnostics: DiagnosticItem[];
}

export interface BriefOptions {
  format: OutputFormat;
  detailLevel: DetailLevel;
  pipeline: TargetPipeline;
  polyBudget: PolyBudget;
  includeMaterialValues: boolean;
  includeCodeSnippet: boolean;
}

export interface GeneratedBrief {
  content: string;
  approxTokens: number;
  charCount: number;
  suggestedFilename: string;
}

export interface VisualAidsState {
  boundsBox: boolean;
  pivotAxes: boolean;
  grid: boolean;
  humanRef: boolean;
}

export interface ToastMessage {
  id: number;
  kind: 'error' | 'warn' | 'info';
  title: string;
  description: string;
}
