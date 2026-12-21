import { describe, it, expect } from 'vitest';
import {
  formatPropertyAccess,
  generateSceneCode,
  isValidJsIdentifier,
  toComponentName,
} from './codeGenerator';
import type { ParsedScene, SceneNode } from '../types/scene';

function makeFixtureScene(): ParsedScene {
  const frontDoor: SceneNode = {
    uuid: 'mesh-front-door',
    name: 'Front-Door',
    originalName: 'Front-Door',
    isUnnamed: false,
    type: 'Mesh',
    visible: true,
    materialName: 'Brushed Steel 01',
    materialNames: ['Brushed Steel 01'],
    position: [0.25, 1.0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    triangleCount: 240,
    boundingSize: [0.9, 2.1, 0.05],
    children: [],
  };

  const leadingDigitWheel: SceneNode = {
    uuid: 'mesh-01-wheel',
    name: '01_Wheel',
    originalName: '01_Wheel',
    isUnnamed: false,
    type: 'Mesh',
    visible: true,
    materialName: '01-Rubber',
    materialNames: ['01-Rubber'],
    position: [0, 0, 0],
    rotation: [0, 1.571, 0],
    scale: [1.2, 1.2, 1.2],
    triangleCount: 512,
    boundingSize: [0.65, 0.65, 0.24],
    children: [],
  };

  const spacedMesh: SceneNode = {
    uuid: 'mesh-spaced',
    name: 'Glass Panel Left',
    originalName: 'Glass Panel Left',
    isUnnamed: false,
    type: 'Mesh',
    visible: true,
    materialName: 'Mat_ClearGlass',
    materialNames: ['Mat_ClearGlass'],
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    triangleCount: 12,
    boundingSize: [0.5, 0.5, 0.01],
    children: [],
  };

  const unnamedMesh: SceneNode = {
    uuid: 'mesh-unnamed',
    name: 'Mesh_01',
    originalName: '',
    isUnnamed: true,
    type: 'Mesh',
    visible: true,
    materialName: 'Material_01',
    materialNames: ['Material_01'],
    position: [0, 0.5, -0.2],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    triangleCount: 64,
    boundingSize: [0.2, 0.2, 0.2],
    children: [],
  };

  const root: SceneNode = {
    uuid: 'root-scene',
    name: 'Test_Assembly',
    originalName: 'Test_Assembly',
    isUnnamed: false,
    type: 'Group',
    visible: true,
    materialName: null,
    materialNames: [],
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    triangleCount: 0,
    boundingSize: [0, 0, 0],
    children: [frontDoor, leadingDigitWheel, spacedMesh, unnamedMesh],
  };

  return {
    fileName: 'custom-car-door.glb',
    isDemo: false,
    root,
    meshes: [frontDoor, leadingDigitWheel, spacedMesh, unnamedMesh],
    materials: [
      {
        uuid: 'mat-1',
        name: 'Brushed Steel 01',
        originalName: 'Brushed Steel 01',
        isUnnamed: false,
        type: 'MeshStandardMaterial',
        color: '#b0b5ba',
        emissive: null,
        roughness: 0.35,
        metalness: 0.9,
        meshCount: 1,
      },
      {
        uuid: 'mat-2',
        name: '01-Rubber',
        originalName: '01-Rubber',
        isUnnamed: false,
        type: 'MeshStandardMaterial',
        color: '#181818',
        emissive: null,
        roughness: 0.85,
        metalness: 0.05,
        meshCount: 1,
      },
      {
        uuid: 'mat-3',
        name: 'Mat_ClearGlass',
        originalName: 'Mat_ClearGlass',
        isUnnamed: false,
        type: 'MeshPhysicalMaterial',
        color: '#ffffff',
        emissive: null,
        roughness: 0.05,
        metalness: 0.0,
        meshCount: 1,
      },
      {
        uuid: 'mat-4',
        name: 'Material_01',
        originalName: '',
        isUnnamed: true,
        type: 'MeshStandardMaterial',
        color: '#858585',
        emissive: null,
        roughness: 0.5,
        metalness: 0.0,
        meshCount: 1,
      },
    ],
    stats: {
      triangles: 828,
      meshes: 4,
      materials: 4,
      dimensions: { width: 1.5, height: 2.1, depth: 0.8 },
    },
  };
}

describe('identifier sanitization helpers', () => {
  it('validates JS identifiers and rejects hyphens, spaces, leading digits, and reserved words', () => {
    expect(isValidJsIdentifier('Lamp_Base')).toBe(true);
    expect(isValidJsIdentifier('Front-Door')).toBe(false);
    expect(isValidJsIdentifier('Glass Panel Left')).toBe(false);
    expect(isValidJsIdentifier('01_Wheel')).toBe(false);
    expect(isValidJsIdentifier('default')).toBe(false);
  });

  it('uses dot notation for valid identifiers and bracket notation otherwise', () => {
    expect(formatPropertyAccess('nodes', 'Lamp_Base')).toBe('nodes.Lamp_Base');
    expect(formatPropertyAccess('nodes', 'Front-Door')).toBe("nodes['Front-Door']");
    expect(formatPropertyAccess('nodes', 'Glass Panel Left')).toBe("nodes['Glass Panel Left']");
    expect(formatPropertyAccess('nodes', '01_Wheel')).toBe("nodes['01_Wheel']");
    expect(formatPropertyAccess('materials', 'Brushed Steel 01')).toBe("materials['Brushed Steel 01']");
    expect(formatPropertyAccess('materials', '01-Rubber')).toBe("materials['01-Rubber']");
  });

  it('generates clean PascalCase component names from filenames', () => {
    expect(toComponentName('architect-desk-lamp.glb')).toBe('ArchitectDeskLamp');
    expect(toComponentName('01-chair.glb')).toBe('Model01Chair');
  });
});

describe('generateSceneCode — R3F (TSX / JSX)', () => {
  const scene = makeFixtureScene();

  it('generates TypeScript R3F component with bracket notation, GLTFResult types, shadows, and preload', () => {
    const result = generateSceneCode(scene, {
      format: 'r3f',
      typescript: true,
      shadows: true,
      interactive: false,
      selectedMeshUuid: null,
    });

    expect(result.extension).toBe('.tsx');
    expect(result.language).toBe('tsx');

    // TypeScript interface with quoted invalid keys
    expect(result.code).toContain('type GLTFResult = GLTF & {');
    expect(result.code).toContain("'Front-Door': THREE.Mesh;");
    expect(result.code).toContain("'01_Wheel': THREE.Mesh;");
    expect(result.code).toContain("'Glass Panel Left': THREE.Mesh;");
    expect(result.code).toContain('Mesh_01: THREE.Mesh; // original node was unnamed');
    expect(result.code).toContain("'Brushed Steel 01': THREE.MeshStandardMaterial;");
    expect(result.code).toContain("'01-Rubber': THREE.MeshStandardMaterial;");
    expect(result.code).toContain('Mat_ClearGlass: THREE.MeshPhysicalMaterial;');
    expect(result.code).toContain('Material_01: THREE.MeshStandardMaterial; // original material was unnamed');

    // Bracket notation on mesh geometry & material bindings
    expect(result.code).toContain("geometry={nodes['Front-Door'].geometry}");
    expect(result.code).toContain("material={materials['Brushed Steel 01']}");
    expect(result.code).toContain("geometry={nodes['01_Wheel'].geometry}");
    expect(result.code).toContain("material={materials['01-Rubber']}");
    expect(result.code).toContain("geometry={nodes['Glass Panel Left'].geometry}");
    expect(result.code).toContain('material={materials.Mat_ClearGlass}');

    // Unnamed mesh comment fallback
    expect(result.code).toContain('{/* Unnamed mesh in GLB — assigned Mesh_01 */}');
    expect(result.code).toContain('geometry={nodes.Mesh_01.geometry}');

    // Non-default transforms emitted, default transforms omitted
    expect(result.code).toContain('position={[0.25, 1, 0]}');
    expect(result.code).toContain('rotation={[0, 1.571, 0]}');
    expect(result.code).toContain('scale={[1.2, 1.2, 1.2]}');
    expect(result.code).not.toContain('position={[0, 0, 0]}');
    expect(result.code).not.toContain('scale={[1, 1, 1]}');

    // Shadows & preload
    expect(result.code).toContain('castShadow');
    expect(result.code).toContain('receiveShadow');
    expect(result.code).toContain("useGLTF.preload('/custom-car-door.glb');");

    // Interactive off
    expect(result.code).not.toContain('onPointerOver');
    expect(result.code).not.toContain('onClick=');

    // Line ranges recorded for every mesh
    for (const mesh of scene.meshes) {
      const range = result.meshLineRanges[mesh.uuid];
      expect(range).toBeDefined();
      expect(range.startLine).toBeGreaterThan(0);
      expect(range.endLine).toBeGreaterThanOrEqual(range.startLine);
    }
  });

  it('omits TypeScript types and shadows when disabled, and emits JSX extension', () => {
    const result = generateSceneCode(scene, {
      format: 'r3f',
      typescript: false,
      shadows: false,
      interactive: false,
      selectedMeshUuid: null,
    });

    expect(result.extension).toBe('.jsx');
    expect(result.code).not.toContain('type GLTFResult');
    expect(result.code).not.toContain('as unknown as GLTFResult');
    expect(result.code).toContain('export function CustomCarDoor(props) {');
    expect(result.code).not.toContain('castShadow');
    expect(result.code).not.toContain('receiveShadow');
  });

  it('adds interactive handlers only to selected mesh when selectedMeshUuid is set, or all named meshes otherwise', () => {
    const single = generateSceneCode(scene, {
      format: 'r3f',
      typescript: true,
      shadows: false,
      interactive: true,
      selectedMeshUuid: 'mesh-front-door',
    });

    expect(single.code).toContain("onClick={(e) => handleClick(e, 'Front-Door')}");
    expect(single.code).toContain("onPointerOver={(e) => handlePointerOver(e, 'Front-Door')}");
    expect(single.code).not.toContain("handleClick(e, '01_Wheel')");

    const allNamed = generateSceneCode(scene, {
      format: 'r3f',
      typescript: false,
      shadows: false,
      interactive: true,
      selectedMeshUuid: null,
    });

    expect(allNamed.code).toContain("handleClick(e, 'Front-Door')");
    expect(allNamed.code).toContain("handleClick(e, '01_Wheel')");
    expect(allNamed.code).toContain("handleClick(e, 'Glass Panel Left')");
    // Unnamed mesh is skipped when targeting all named meshes
    expect(allNamed.code).not.toContain("handleClick(e, 'Mesh_01')");
  });
});

describe('generateSceneCode — Vanilla Three.js', () => {
  const scene = makeFixtureScene();

  it('sanitizes variable names, handles unnamed fallback, and respects TS/Shadows/Interactive toggles', () => {
    const tsFull = generateSceneCode(scene, {
      format: 'three',
      typescript: true,
      shadows: true,
      interactive: true,
      selectedMeshUuid: 'mesh-front-door',
    });

    expect(tsFull.extension).toBe('.ts');
    expect(tsFull.code).toContain("const frontDoor = model.getObjectByName('Front-Door') as THREE.Mesh | undefined;");
    expect(tsFull.code).toContain("const part01Wheel = model.getObjectByName('01_Wheel') as THREE.Mesh | undefined;");
    expect(tsFull.code).toContain("const glassPanelLeft = model.getObjectByName('Glass Panel Left') as THREE.Mesh | undefined;");
    expect(tsFull.code).toContain('// Unnamed mesh #4 in GLB (shown as "Mesh_01" in inspector)');
    expect(tsFull.code).toContain('const mesh01 = model.children[3] as THREE.Mesh | undefined;');
    expect(tsFull.code).toContain('child.castShadow = true;');
    expect(tsFull.code).toContain('const raycaster = new THREE.Raycaster();');
    expect(tsFull.code).toContain('const interactiveParts = [frontDoor]');

    for (const mesh of scene.meshes) {
      expect(tsFull.meshLineRanges[mesh.uuid]).toBeDefined();
    }

    const jsMinimal = generateSceneCode(scene, {
      format: 'three',
      typescript: false,
      shadows: false,
      interactive: false,
      selectedMeshUuid: null,
    });

    expect(jsMinimal.extension).toBe('.js');
    expect(jsMinimal.code).toContain('export function loadModel(scene, camera, domElement) {');
    expect(jsMinimal.code).not.toContain('as THREE.Mesh');
    expect(jsMinimal.code).not.toContain('castShadow');
    expect(jsMinimal.code).not.toContain('Raycaster');
  });
});

describe('generateSceneCode — Node Map (JSON)', () => {
  const scene = makeFixtureScene();

  it('outputs valid JSON with dimensions, counts, meshes, unnamed flags, materials, and accurate line ranges', () => {
    const result = generateSceneCode(scene, {
      format: 'json',
      typescript: true,
      shadows: true,
      interactive: true,
      selectedMeshUuid: 'mesh-unnamed',
    });

    expect(result.extension).toBe('.json');
    expect(result.language).toBe('json');

    const parsed = JSON.parse(result.code);
    expect(parsed.fileName).toBe('custom-car-door.glb');
    expect(parsed.dimensionsMeters).toEqual({ width: 1.5, height: 2.1, depth: 0.8 });
    expect(parsed.triangleCount).toBe(828);
    expect(parsed.meshes).toHaveLength(4);
    expect(parsed.materials).toHaveLength(4);

    // Unnamed mesh metadata
    const unnamedEntry = parsed.meshes.find((m: { name: string }) => m.name === 'Mesh_01');
    expect(unnamedEntry.unnamed).toBe(true);
    expect(unnamedEntry.originalName).toBe('');

    // Line ranges must accurately cover every mesh's JSON block
    const lines = result.code.split('\n');
    for (const mesh of scene.meshes) {
      const range = result.meshLineRanges[mesh.uuid];
      expect(range).toBeDefined();
      const slice = lines.slice(range.startLine - 1, range.endLine).join('\n');
      expect(slice).toContain(`"name": "${mesh.name}"`);
    }
  });
});
