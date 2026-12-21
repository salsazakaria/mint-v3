export type RarityId = 'common' | 'rare' | 'holo' | 'ultra' | 'mint' | 'lenticular';

export type BackdropId = 'obsidian' | 'solar' | 'cyber' | 'cosmos' | 'mintFrost';

export interface StatChip {
  label: string;
  value: string;
}

export interface ModelStats {
  triangleCount: number;
  meshCount: number;
  dimensionsMeters: {
    x: number;
    y: number;
    z: number;
  };
  maxDimMeters: number;
}

export interface CardState {
  rarity: RarityId;
  backdrop: BackdropId;
  foilIntensity: number; // 0 - 100
  tiltStrength: number; // 0 - 100
  modelZoom: number; // 0.6 - 1.6
  modelYOffset: number; // -0.5 - 0.5
  title: string;
  subtitle: string;
  serial: string;
  badge: string;
  stats: [StatChip, StatChip, StatChip];
  showWatermark: boolean;
}

export interface StageSettings {
  autoSway: boolean;
  orbitMode: boolean;
  foilSheen: boolean;
}

export interface ToastMessage {
  id: number;
  type: 'error' | 'info' | 'success';
  message: string;
}
