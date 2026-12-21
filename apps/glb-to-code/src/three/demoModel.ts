import * as THREE from 'three';

/**
 * Constructs a procedural Modern Architect Desk Lamp (~0.45m tall, true-to-scale meters)
 * with distinct named meshes and PBR materials so the app works immediately without
 * any external network requests.
 */
export function createDemoDeskLamp(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Architect_Desk_Lamp';

  // PBR Materials
  const matMatteBlack = new THREE.MeshStandardMaterial({
    name: 'Mat_MatteBlack',
    color: new THREE.Color('#1c1d20'),
    roughness: 0.76,
    metalness: 0.14,
  });

  const matBrushedBrass = new THREE.MeshStandardMaterial({
    name: 'Mat_BrushedBrass',
    color: new THREE.Color('#c8a25a'),
    roughness: 0.3,
    metalness: 0.88,
  });

  const matWarmEmissive = new THREE.MeshStandardMaterial({
    name: 'Mat_WarmEmissive',
    color: new THREE.Color('#fff3dc'),
    emissive: new THREE.Color('#ffd38c'),
    emissiveIntensity: 1.5,
    roughness: 0.22,
    metalness: 0.0,
  });

  // Stand group
  const standGroup = new THREE.Group();
  standGroup.name = 'Lamp_Stand';
  root.add(standGroup);

  // 1. Lamp_Base — stepped circular weighted base (~0.19m diameter, 0.024m tall)
  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.095, 0.0),
    new THREE.Vector2(0.095, 0.016),
    new THREE.Vector2(0.088, 0.022),
    new THREE.Vector2(0.026, 0.024),
    new THREE.Vector2(0.022, 0.032),
    new THREE.Vector2(0.0, 0.032),
  ];
  const baseGeo = new THREE.LatheGeometry(baseProfile, 48);
  const lampBase = new THREE.Mesh(baseGeo, matMatteBlack);
  lampBase.name = 'Lamp_Base';
  lampBase.position.set(0, 0, -0.02);
  lampBase.castShadow = true;
  lampBase.receiveShadow = true;
  standGroup.add(lampBase);

  // 2. Arm_Lower — tilted rear stem connecting base to pivot
  const lowerArmGeo = new THREE.CylinderGeometry(0.0085, 0.0105, 0.215, 24);
  const armLower = new THREE.Mesh(lowerArmGeo, matMatteBlack);
  armLower.name = 'Arm_Lower';
  armLower.position.set(0, 0.125, -0.052);
  armLower.rotation.set(-0.31, 0, 0);
  armLower.castShadow = true;
  armLower.receiveShadow = true;
  standGroup.add(armLower);

  // 3. Joint_Pivot — machined brass articulation cylinder
  const pivotGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.034, 32);
  const jointPivot = new THREE.Mesh(pivotGeo, matBrushedBrass);
  jointPivot.name = 'Joint_Pivot';
  jointPivot.position.set(0, 0.225, -0.085);
  jointPivot.rotation.set(0, 0, Math.PI / 2);
  jointPivot.castShadow = true;
  jointPivot.receiveShadow = true;
  standGroup.add(jointPivot);

  // 4. Arm_Upper — sleek brushed brass boom extending forward to lamp head
  const upperArmGeo = new THREE.CylinderGeometry(0.007, 0.008, 0.245, 24);
  const armUpper = new THREE.Mesh(upperArmGeo, matBrushedBrass);
  armUpper.name = 'Arm_Upper';
  armUpper.position.set(0, 0.322, -0.006);
  armUpper.rotation.set(0.68, 0, 0);
  armUpper.castShadow = true;
  armUpper.receiveShadow = true;
  standGroup.add(armUpper);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.name = 'Lamp_Head';
  headGroup.position.set(0, 0.398, 0.072);
  headGroup.rotation.set(0.24, 0, 0);
  root.add(headGroup);

  // 5. Lamp_Shade — hollow flared architect bell dome via LatheGeometry
  const shadeProfile = [
    new THREE.Vector2(0.004, 0.054),
    new THREE.Vector2(0.022, 0.054),
    new THREE.Vector2(0.028, 0.042),
    new THREE.Vector2(0.045, 0.022),
    new THREE.Vector2(0.074, -0.024),
    new THREE.Vector2(0.084, -0.052),
    new THREE.Vector2(0.08, -0.052),
    new THREE.Vector2(0.07, -0.024),
    new THREE.Vector2(0.041, 0.02),
    new THREE.Vector2(0.022, 0.044),
    new THREE.Vector2(0.004, 0.048),
  ];
  const shadeGeo = new THREE.LatheGeometry(shadeProfile, 48);
  const lampShade = new THREE.Mesh(shadeGeo, matMatteBlack);
  lampShade.name = 'Lamp_Shade';
  lampShade.castShadow = true;
  lampShade.receiveShadow = true;
  headGroup.add(lampShade);

  // 6. Bulb_Core — warm frosted diffuser bulb nestled inside the shade
  const bulbGeo = new THREE.SphereGeometry(0.027, 32, 24);
  const bulbCore = new THREE.Mesh(bulbGeo, matWarmEmissive);
  bulbCore.name = 'Bulb_Core';
  bulbCore.position.set(0, -0.016, 0);
  headGroup.add(bulbCore);

  root.updateMatrixWorld(true);
  return root;
}
