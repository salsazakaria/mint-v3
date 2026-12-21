export type LightingPreset = 'Studio' | 'Soft' | 'High Contrast';

export type CodeFormat = 'r3f' | 'three' | 'json';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface SceneNode {
  uuid: string;
  name: string;
  originalName: string;
  isUnnamed: boolean;
  type: 'Mesh' | 'Group' | 'Scene' | 'Object3D';
  visible: boolean;
  materialName: string | null;
  materialNames: string[];
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  triangleCount: number;
  boundingSize: [number, number, number];
  children: SceneNode[];
}

export interface MaterialInfo {
  uuid: string;
  name: string;
  originalName: string;
  isUnnamed: boolean;
  type: string;
  color: string;
  emissive: string | null;
  roughness: number | null;
  metalness: number | null;
  meshCount: number;
}

export interface SceneDimensions {
  width: number;
  height: number;
  depth: number;
}

export interface SceneStats {
  triangles: number;
  meshes: number;
  materials: number;
  dimensions: SceneDimensions;
}

export interface ParsedScene {
  fileName: string;
  isDemo: boolean;
  root: SceneNode;
  meshes: SceneNode[];
  materials: MaterialInfo[];
  stats: SceneStats;
}

export interface CodeGenOptions {
  format: CodeFormat;
  typescript: boolean;
  shadows: boolean;
  interactive: boolean;
  selectedMeshUuid: string | null;
}

export interface LineRange {
  startLine: number;
  endLine: number;
}

export interface GeneratedCodeResult {
  code: string;
  extension: '.tsx' | '.jsx' | '.ts' | '.js' | '.json';
  language: 'tsx' | 'ts' | 'json';
  meshLineRanges: Record<string, LineRange>;
}
