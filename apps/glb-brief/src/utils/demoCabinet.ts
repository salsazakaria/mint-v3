import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface DemoModelResult {
  scene: THREE.Group;
  fileName: string;
  fileSizeBytes: number;
  animations: THREE.AnimationClip[];
}

function makePositionedBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const nonIndexed = g.index ? g.toNonIndexed() : g;
  if (g.index) g.dispose();
  return nonIndexed;
}

function makePositionedCylinder(
  rTop: number,
  rBottom: number,
  h: number,
  radialSegments: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, radialSegments);
  g.translate(x, y, z);
  const nonIndexed = g.index ? g.toNonIndexed() : g;
  if (g.index) g.dispose();
  return nonIndexed;
}

/**
 * Builds the built-in procedural Demo_Cabinet.glb (~0.95m tall) with
 * three deliberate, realistic geometry/naming quirks so diagnostics
 * and the Revision Prompt prove immediately useful on first load:
 *  1. Raised +0.12m above Y = 0          -> FLOOR_OFFSET
 *  2. Shifted +0.08m off-center on X     -> OFF_CENTER_PIVOT (width 0.74m -> 10% span = 0.074m < 0.08m)
 *  3. 1 unnamed mesh (hardware pulls)    -> UNNAMED_MESHES (displayed as Unnamed_Mesh_01)
 */
export function buildDemoCabinet(): DemoModelResult {
  const root = new THREE.Group();
  root.name = 'Demo_Cabinet_Root';

  // Intentional quirks per PRD §4.1
  const FLOOR_OFFSET_Y = 0.12;
  const PIVOT_OFFSET_X = 0.08;

  // Dimensions: 0.74m (W) × 0.95m (H) × 0.40m (D)
  const W = 0.74;
  const H = 0.95;
  const D = 0.40;
  const legH = 0.16;
  const bodyH = H - legH; // 0.79m
  const panelT = 0.024;

  // Distinct PBR materials per PRD §4.1
  const matOak = new THREE.MeshStandardMaterial({
    name: 'Mat_Oak',
    color: new THREE.Color('#b68b5d'),
    roughness: 0.64,
    metalness: 0.02,
  });

  const matCharcoal = new THREE.MeshStandardMaterial({
    name: 'Mat_MatteCharcoal',
    color: new THREE.Color('#23252a'),
    roughness: 0.84,
    metalness: 0.06,
  });

  const matBrass = new THREE.MeshStandardMaterial({
    name: 'Mat_BrushedBrass',
    color: new THREE.Color('#d6b269'),
    roughness: 0.28,
    metalness: 0.92,
  });

  // 1. Cabinet_Body (Oak carcass + 4 tapered legs + inner divider/shelf)
  const bodyParts: THREE.BufferGeometry[] = [
    // Top panel (reaches y = H = 0.95)
    makePositionedBox(W, panelT, D, 0, H - panelT / 2, 0),
    // Bottom panel (starts at y = legH = 0.16)
    makePositionedBox(W, panelT, D, 0, legH + panelT / 2, 0),
    // Left side wall
    makePositionedBox(panelT, bodyH - panelT * 2, D, -W / 2 + panelT / 2, legH + bodyH / 2, 0),
    // Right side wall
    makePositionedBox(panelT, bodyH - panelT * 2, D, W / 2 - panelT / 2, legH + bodyH / 2, 0),
    // Back panel
    makePositionedBox(W - panelT * 2, bodyH - panelT * 2, 0.014, 0, legH + bodyH / 2, -D / 2 + 0.007),
    // Horizontal divider below top drawer
    makePositionedBox(W - panelT * 2, 0.018, D - 0.02, 0, H - 0.21, -0.005),
    // Subtle center vertical stile
    makePositionedBox(0.016, bodyH - 0.23, D - 0.04, 0, legH + (bodyH - 0.21) / 2, -0.01),
    // 4 tapered oak legs (y = 0 to y = legH = 0.16)
    makePositionedCylinder(0.024, 0.015, legH, 16, -W / 2 + 0.065, legH / 2, D / 2 - 0.055),
    makePositionedCylinder(0.024, 0.015, legH, 16, W / 2 - 0.065, legH / 2, D / 2 - 0.055),
    makePositionedCylinder(0.024, 0.015, legH, 16, -W / 2 + 0.065, legH / 2, -D / 2 + 0.055),
    makePositionedCylinder(0.024, 0.015, legH, 16, W / 2 - 0.065, legH / 2, -D / 2 + 0.055),
  ];

  const bodyGeom = mergeGeometries(bodyParts, false);
  bodyParts.forEach((g) => g.dispose());
  if (!bodyGeom) {
    throw new Error('Failed to build Demo_Cabinet body geometry');
  }
  const cabinetBody = new THREE.Mesh(bodyGeom, matOak);
  cabinetBody.name = 'Cabinet_Body';
  cabinetBody.castShadow = true;
  cabinetBody.receiveShadow = true;

  // Front face z coordinate (flush inset style)
  const frontZ = D / 2 - 0.01;
  const innerW = W - panelT * 2 - 0.012;
  const doorW = innerW / 2 - 0.004;
  const doorH = bodyH - 0.24; // ~0.55m
  const doorCenterY = legH + panelT + doorH / 2 + 0.004;

  // 2. Door_Left (Mat_MatteCharcoal)
  const doorLeftGeom = new THREE.BoxGeometry(doorW, doorH, 0.022);
  const doorLeft = new THREE.Mesh(doorLeftGeom, matCharcoal);
  doorLeft.name = 'Door_Left';
  doorLeft.position.set(-doorW / 2 - 0.004, doorCenterY, frontZ);
  doorLeft.castShadow = true;
  doorLeft.receiveShadow = true;

  // 3. Door_Right (Mat_MatteCharcoal)
  const doorRightGeom = new THREE.BoxGeometry(doorW, doorH, 0.022);
  const doorRight = new THREE.Mesh(doorRightGeom, matCharcoal);
  doorRight.name = 'Door_Right';
  doorRight.position.set(doorW / 2 + 0.004, doorCenterY, frontZ);
  doorRight.castShadow = true;
  doorRight.receiveShadow = true;

  // 4. Drawer_Top (Mat_MatteCharcoal)
  const drawerH = 0.165;
  const drawerCenterY = H - panelT - drawerH / 2 - 0.008;
  const drawerTopGeom = new THREE.BoxGeometry(innerW, drawerH, 0.022);
  const drawerTop = new THREE.Mesh(drawerTopGeom, matCharcoal);
  drawerTop.name = 'Drawer_Top';
  drawerTop.position.set(0, drawerCenterY, frontZ);
  drawerTop.castShadow = true;
  drawerTop.receiveShadow = true;

  // 5. Unnamed mesh (brushed brass pulls + lower trim accent — intentionally blank name!)
  const brassZ = frontZ + 0.022;
  const brassParts: THREE.BufferGeometry[] = [
    // Drawer horizontal bar pull
    makePositionedBox(0.18, 0.012, 0.012, 0, drawerCenterY, brassZ),
    makePositionedBox(0.01, 0.01, 0.016, -0.075, drawerCenterY, brassZ - 0.01),
    makePositionedBox(0.01, 0.01, 0.016, 0.075, drawerCenterY, brassZ - 0.01),
    // Left door vertical pull
    makePositionedBox(0.012, 0.13, 0.012, -0.032, doorCenterY + 0.08, brassZ),
    makePositionedBox(0.01, 0.01, 0.016, -0.032, doorCenterY + 0.13, brassZ - 0.01),
    makePositionedBox(0.01, 0.01, 0.016, -0.032, doorCenterY + 0.03, brassZ - 0.01),
    // Right door vertical pull
    makePositionedBox(0.012, 0.13, 0.012, 0.032, doorCenterY + 0.08, brassZ),
    makePositionedBox(0.01, 0.01, 0.016, 0.032, doorCenterY + 0.13, brassZ - 0.01),
    makePositionedBox(0.01, 0.01, 0.016, 0.032, doorCenterY + 0.03, brassZ - 0.01),
    // Brass foot ferrules (bottom of each leg at y = 0..0.032)
    makePositionedCylinder(0.0175, 0.0155, 0.032, 16, -W / 2 + 0.065, 0.016, D / 2 - 0.055),
    makePositionedCylinder(0.0175, 0.0155, 0.032, 16, W / 2 - 0.065, 0.016, D / 2 - 0.055),
    makePositionedCylinder(0.0175, 0.0155, 0.032, 16, -W / 2 + 0.065, 0.016, -D / 2 + 0.055),
    makePositionedCylinder(0.0175, 0.0155, 0.032, 16, W / 2 - 0.065, 0.016, -D / 2 + 0.055),
  ];

  const brassGeom = mergeGeometries(brassParts, false);
  brassParts.forEach((g) => g.dispose());
  if (!brassGeom) {
    throw new Error('Failed to build Demo_Cabinet brass hardware geometry');
  }
  const unnamedHardware = new THREE.Mesh(brassGeom, matBrass);
  unnamedHardware.name = ''; // Intentional UNNAMED_MESHES quirk -> Unnamed_Mesh_01
  unnamedHardware.castShadow = true;
  unnamedHardware.receiveShadow = true;

  const cabinetGroup = new THREE.Group();
  cabinetGroup.name = 'Cabinet_Assembly';
  cabinetGroup.position.set(PIVOT_OFFSET_X, FLOOR_OFFSET_Y, 0);
  cabinetGroup.add(cabinetBody, doorLeft, doorRight, drawerTop, unnamedHardware);

  root.add(cabinetGroup);
  root.updateMatrixWorld(true);

  return {
    scene: root,
    fileName: 'Demo_Cabinet.glb',
    fileSizeBytes: 48640, // Realistic procedural GLB byte size (~47.5 KB)
    animations: [],
  };
}
