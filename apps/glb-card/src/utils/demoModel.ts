import * as THREE from 'three';

export const DEMO_MODEL_FILENAME = 'Demo_Aegis_Core.glb';

/**
 * Procedurally builds Demo_Aegis_Core with sharp PBR contrast and named meshes:
 * Base_Pedestal, Ring_Outer, Ring_Inner, Core_Crystal, Fin_Left, Fin_Right
 * Materials: Mat_ObsidianMetal, Mat_BrushedGold, Mat_MintEmissive (#10B981)
 */
export function buildDemoAegisCore(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Demo_Aegis_Core';

  const matObsidian = new THREE.MeshStandardMaterial({
    name: 'Mat_ObsidianMetal',
    color: new THREE.Color('#181b22'),
    metalness: 0.9,
    roughness: 0.24,
    envMapIntensity: 1.35,
  });

  const matGold = new THREE.MeshStandardMaterial({
    name: 'Mat_BrushedGold',
    color: new THREE.Color('#d8ab54'),
    metalness: 0.94,
    roughness: 0.22,
    envMapIntensity: 1.45,
  });

  const matMintEmissive = new THREE.MeshStandardMaterial({
    name: 'Mat_MintEmissive',
    color: new THREE.Color('#10B981'),
    emissive: new THREE.Color('#10B981'),
    emissiveIntensity: 1.25,
    metalness: 0.25,
    roughness: 0.14,
    envMapIntensity: 1.6,
  });

  // 1. Base_Pedestal — stepped machined octagonal pedestal
  const pedestalPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.66, 0.0),
    new THREE.Vector2(0.68, 0.05),
    new THREE.Vector2(0.58, 0.14),
    new THREE.Vector2(0.46, 0.16),
    new THREE.Vector2(0.42, 0.26),
    new THREE.Vector2(0.30, 0.30),
    new THREE.Vector2(0.0, 0.30),
  ];
  const pedestalGeo = new THREE.LatheGeometry(pedestalPoints, 8);
  pedestalGeo.computeVertexNormals();
  const basePedestal = new THREE.Mesh(pedestalGeo, matObsidian);
  basePedestal.name = 'Base_Pedestal';
  basePedestal.position.y = -0.92;
  root.add(basePedestal);

  // Accent collar integrated as child of pedestal for sharp gold contrast
  const collarGeo = new THREE.CylinderGeometry(0.47, 0.53, 0.05, 8);
  const collar = new THREE.Mesh(collarGeo, matGold);
  collar.name = 'Pedestal_Trim';
  collar.position.y = 0.16;
  basePedestal.add(collar);

  // 2. Ring_Outer — faceted obsidian gyro shield ring
  const ringOuterGeo = new THREE.TorusGeometry(0.76, 0.072, 16, 48);
  const ringOuter = new THREE.Mesh(ringOuterGeo, matObsidian);
  ringOuter.name = 'Ring_Outer';
  ringOuter.position.y = 0.14;
  ringOuter.rotation.set(0.24, 0.18, 0.08);
  root.add(ringOuter);

  // Subtle gold anchor nodes along Ring_Outer
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const nodeGeo = new THREE.BoxGeometry(0.11, 0.11, 0.16);
    const node = new THREE.Mesh(nodeGeo, matGold);
    node.name = `Ring_Outer_Clamp_${i + 1}`;
    node.position.set(Math.cos(angle) * 0.76, Math.sin(angle) * 0.76, 0);
    node.rotation.z = angle;
    ringOuter.add(node);
  }

  // 3. Ring_Inner — brushed gold gimbal ring
  const ringInnerGeo = new THREE.TorusGeometry(0.54, 0.048, 16, 48);
  const ringInner = new THREE.Mesh(ringInnerGeo, matGold);
  ringInner.name = 'Ring_Inner';
  ringInner.position.y = 0.14;
  ringInner.rotation.set(-0.55, 0.62, 0.35);
  root.add(ringInner);

  // 4. Core_Crystal — double-ended faceted emerald-mint energy crystal
  const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
  crystalGeo.scale(0.84, 1.48, 0.84);
  crystalGeo.computeVertexNormals();
  const coreCrystal = new THREE.Mesh(crystalGeo, matMintEmissive);
  coreCrystal.name = 'Core_Crystal';
  coreCrystal.position.y = 0.14;
  root.add(coreCrystal);

  // 5 & 6. Fin_Left & Fin_Right — swept angular obsidian blades with gold spine accents
  const finShape = new THREE.Shape();
  finShape.moveTo(0, -0.58);
  finShape.lineTo(0.26, -0.26);
  finShape.lineTo(0.34, 0.34);
  finShape.lineTo(0.08, 0.68);
  finShape.lineTo(-0.04, 0.42);
  finShape.lineTo(0.06, 0.0);
  finShape.lineTo(-0.06, -0.38);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  finGeo.center();

  const finRight = new THREE.Mesh(finGeo, matObsidian);
  finRight.name = 'Fin_Right';
  finRight.position.set(0.92, 0.16, 0);
  finRight.rotation.set(0, -0.32, -0.14);
  root.add(finRight);

  const finLeft = new THREE.Mesh(finGeo.clone(), matObsidian);
  finLeft.name = 'Fin_Left';
  finLeft.scale.x = -1;
  finLeft.position.set(-0.92, 0.16, 0);
  finLeft.rotation.set(0, 0.32, 0.14);
  root.add(finLeft);

  // Gold crest accents on fins
  const crestGeo = new THREE.BoxGeometry(0.045, 0.54, 0.125);
  const rightCrest = new THREE.Mesh(crestGeo, matGold);
  rightCrest.name = 'Fin_Right_Spine';
  rightCrest.position.set(0.07, 0.06, 0);
  rightCrest.rotation.z = -0.12;
  finRight.add(rightCrest);

  const leftCrest = new THREE.Mesh(crestGeo.clone(), matGold);
  leftCrest.name = 'Fin_Left_Spine';
  leftCrest.position.set(0.07, 0.06, 0);
  leftCrest.rotation.z = -0.12;
  finLeft.add(leftCrest);

  return root;
}
