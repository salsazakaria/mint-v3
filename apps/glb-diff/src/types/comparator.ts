export type ShadingMode = 'pbr' | 'clay' | 'normals'

export type ScaleMode = 'true' | 'normalized'

export type SlotId = 'A' | 'B'

export interface DimensionsMeters {
  width: number
  height: number
  depth: number
}

export interface ModelStats {
  triangleCount: number
  vertexCount: number
  meshCount: number
  partNames: string[]
  materialCount: number
  dimensionsMeters: DimensionsMeters
  fileSizeBytes: number
  isDemo: boolean
}

export interface SlotState {
  id: SlotId
  label: string
  fileName: string
  stats: ModelStats | null
  loading: boolean
}

export interface ToastMessage {
  id: number
  kind: 'error' | 'info'
  title: string
  detail?: string
}

export interface DebugCameraInfo {
  position: [number, number, number]
  target: [number, number, number]
  aspect: number
  near: number
  far: number
}

export interface DebugSlotModelInfo {
  minY: number
  sizeMeters: DimensionsMeters
  scale: number
  triangleCount: number
  meshCount: number
  materialCount: number
}

export interface GlbDiffDebugAPI {
  getCamera: () => DebugCameraInfo
  setCamera: (
    pos: [number, number, number],
    target: [number, number, number]
  ) => void
  getModelInfo: () => {
    A: DebugSlotModelInfo | null
    B: DebugSlotModelInfo | null
  }
  getMemory: () => { geometries: number; textures: number }
  getOriginalMaterialsRestored: () => boolean
}

declare global {
  interface Window {
    __glbDiffDebug?: GlbDiffDebugAPI
  }
}
