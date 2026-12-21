import * as THREE from 'three';

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
] as const;

export function disposeMaterial(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const tex = matRecord[key];
    if (tex instanceof THREE.Texture) {
      tex.dispose();
    }
  }
  material.dispose();
}

export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  const disposedGeoms = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (renderable.geometry && !disposedGeoms.has(renderable.geometry)) {
      disposedGeoms.add(renderable.geometry);
      renderable.geometry.dispose();
    }

    if (renderable.material) {
      const mats = Array.isArray(renderable.material)
        ? renderable.material
        : [renderable.material];
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          disposeMaterial(m);
        }
      }
    }
  });
}

/**
 * Lightweight 1.75m procedural human silhouette positioned on Y = 0
 * strictly as a visual scale reference (excluded from Box3 & SceneReport).
 */
export function createHumanRefGroup(): THREE.Group {
  const group = new THREE.Group();
  group.name = '__Helper_HumanRef_1_75m__';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.78,
    metalness: 0.08,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const rimMat = new THREE.LineBasicMaterial({
    color: 0x9ca3af,
    transparent: true,
    opacity: 0.55,
  });

  // Legs (two subtle capsules from y=0 to y=0.84)
  const legGeom = new THREE.CapsuleGeometry(0.062, 0.72, 6, 12);
  const leftLeg = new THREE.Mesh(legGeom, bodyMat);
  leftLeg.position.set(-0.095, 0.42, 0);
  const rightLeg = new THREE.Mesh(legGeom, bodyMat);
  rightLeg.position.set(0.095, 0.42, 0);

  // Pelvis / Torso (y=0.80 to y=1.44)
  const torsoGeom = new THREE.CapsuleGeometry(0.16, 0.38, 6, 14);
  torsoGeom.scale(1.08, 1, 0.65);
  const torso = new THREE.Mesh(torsoGeom, bodyMat);
  torso.position.set(0, 1.13, 0);

  // Arms
  const armGeom = new THREE.CapsuleGeometry(0.045, 0.48, 6, 10);
  const leftArm = new THREE.Mesh(armGeom, bodyMat);
  leftArm.position.set(-0.23, 1.1, 0);
  leftArm.rotation.z = 0.08;
  const rightArm = new THREE.Mesh(armGeom, bodyMat);
  rightArm.position.set(0.23, 1.1, 0);
  rightArm.rotation.z = -0.08;

  // Neck
  const neckGeom = new THREE.CylinderGeometry(0.048, 0.055, 0.09, 10);
  const neck = new THREE.Mesh(neckGeom, bodyMat);
  neck.position.set(0, 1.485, 0);

  // Head (top at exactly y = 1.75m: center 1.635 + radius 0.115 = 1.75)
  const headGeom = new THREE.SphereGeometry(0.115, 14, 12);
  headGeom.scale(0.88, 1.0, 0.94);
  const head = new THREE.Mesh(headGeom, bodyMat);
  head.position.set(0, 1.635, 0);

  // Base footprint ring at Y = 0.002 + vertical 1.75m height tick
  const ringPts: THREE.Vector3[] = [];
  const segs = 32;
  const radius = 0.28;
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(theta) * radius, 0.002, Math.sin(theta) * radius));
  }
  const footprintRing = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    rimMat,
  );

  // 1.75m ruler ticks beside the figure
  const rulerPts = [
    new THREE.Vector3(0.32, 0, 0),
    new THREE.Vector3(0.32, 1.75, 0),
    new THREE.Vector3(0.26, 1.75, 0),
    new THREE.Vector3(0.38, 1.75, 0),
  ];
  const rulerLine = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints([
      rulerPts[0],
      rulerPts[1],
      rulerPts[2],
      rulerPts[3],
    ]),
    rimMat,
  );

  // Crisp canvas sprite label "1.75m" at base
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(13, 13, 13, 0.88)';
    ctx.strokeStyle = 'rgba(64, 64, 64, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(4, 6, 152, 36, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d9d9d9';
    ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1.75m REF', 80, 25);
  }
  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const labelSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
    }),
  );
  labelSprite.scale.set(0.42, 0.126, 1);
  labelSprite.position.set(0, 1.88, 0);

  group.add(
    leftLeg,
    rightLeg,
    torso,
    leftArm,
    rightArm,
    neck,
    head,
    footprintRing,
    rulerLine,
    labelSprite,
  );

  return group;
}

/**
 * Origin marker at (0, 0, 0) + crisp RGB AxesHelper.
 */
export function createPivotAxesGroup(axisLength: number): THREE.Group {
  const group = new THREE.Group();
  group.name = '__Helper_PivotAxes__';

  const safeLen = Math.max(0.005, Math.min(axisLength, 16));
  const axes = new THREE.AxesHelper(safeLen);
  group.add(axes);

  const markerRadius = Math.max(0.0005, Math.min(safeLen * 0.036, 0.22));
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(markerRadius, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xf2412e }),
  );
  group.add(sphere);

  return group;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
