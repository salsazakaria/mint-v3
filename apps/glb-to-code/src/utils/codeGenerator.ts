import type {
  CodeGenOptions,
  GeneratedCodeResult,
  LineRange,
  ParsedScene,
  SceneNode,
} from '../types/scene';

const RESERVED_WORDS = new Set([
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'new',
  'null',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'let',
  'static',
  'implements',
  'interface',
  'package',
  'private',
  'protected',
  'public',
]);

export function isValidJsIdentifier(name: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) && !RESERVED_WORDS.has(name);
}

function escapeSingleQuote(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function formatPropertyAccess(objectName: string, key: string): string {
  if (isValidJsIdentifier(key)) {
    return `${objectName}.${key}`;
  }
  return `${objectName}['${escapeSingleQuote(key)}']`;
}

function formatInterfaceKey(key: string): string {
  if (isValidJsIdentifier(key)) {
    return key;
  }
  return `'${escapeSingleQuote(key)}'`;
}

export function toComponentName(fileName: string): string {
  const base = fileName.replace(/\.(glb|gltf)$/i, '');
  const parts = base
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  const combined = parts.join('');
  if (!combined || /^[0-9]/.test(combined)) {
    return `Model${combined}`;
  }
  return combined;
}

function toCamelVarName(rawName: string, usedNames: Set<string>): string {
  const cleaned = rawName.replace(/[^A-Za-z0-9$]+/g, ' ').trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  let candidate = tokens
    .map((tok, i) => {
      if (i === 0) return tok.charAt(0).toLowerCase() + tok.slice(1);
      return tok.charAt(0).toUpperCase() + tok.slice(1);
    })
    .join('');

  if (!candidate || /^[0-9]/.test(candidate) || RESERVED_WORDS.has(candidate)) {
    candidate = `part${candidate ? candidate.charAt(0).toUpperCase() + candidate.slice(1) : 'Node'}`;
  }

  let unique = candidate;
  let counter = 2;
  while (usedNames.has(unique)) {
    unique = `${candidate}${counter}`;
    counter += 1;
  }
  usedNames.add(unique);
  return unique;
}

function isNear(a: number, b: number, eps = 1e-4): boolean {
  return Math.abs(a - b) <= eps;
}

function isZeroVec(v: [number, number, number]): boolean {
  return isNear(v[0], 0) && isNear(v[1], 0) && isNear(v[2], 0);
}

function isOneVec(v: [number, number, number]): boolean {
  return isNear(v[0], 1) && isNear(v[1], 1) && isNear(v[2], 1);
}

function formatNum(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function formatVecProp(v: [number, number, number]): string {
  return `[${formatNum(v[0])}, ${formatNum(v[1])}, ${formatNum(v[2])}]`;
}

function generateR3FCode(
  scene: ParsedScene,
  options: CodeGenOptions
): GeneratedCodeResult {
  const { typescript, shadows, interactive, selectedMeshUuid } = options;
  const componentName = toComponentName(scene.fileName);
  const modelPath = `/${scene.fileName}`;
  const lines: string[] = [];
  const meshLineRanges: Record<string, LineRange> = {};

  const push = (line = '') => {
    lines.push(line);
  };

  if (typescript) {
    push("import type * as THREE from 'three';");
    push("import type { ThreeElements, ThreeEvent } from '@react-three/fiber';");
    push("import type { GLTF } from 'three-stdlib';");
  }
  if (interactive) {
    push("import { useState } from 'react';");
  }
  push("import { useGLTF } from '@react-three/drei';");
  push('');

  if (typescript) {
    push('type GLTFResult = GLTF & {');
    push('  nodes: {');
    const seenNodeKeys = new Set<string>();
    for (const mesh of scene.meshes) {
      if (seenNodeKeys.has(mesh.name)) continue;
      seenNodeKeys.add(mesh.name);
      const comment = mesh.isUnnamed ? ' // original node was unnamed' : '';
      push(`    ${formatInterfaceKey(mesh.name)}: THREE.Mesh;${comment}`);
    }
    push('  };');
    push('  materials: {');
    const seenMatKeys = new Set<string>();
    for (const mat of scene.materials) {
      if (seenMatKeys.has(mat.name)) continue;
      seenMatKeys.add(mat.name);
      const tsType =
        mat.type === 'MeshPhysicalMaterial'
          ? 'THREE.MeshPhysicalMaterial'
          : mat.type === 'MeshBasicMaterial'
            ? 'THREE.MeshBasicMaterial'
            : 'THREE.MeshStandardMaterial';
      const comment = mat.isUnnamed ? ' // original material was unnamed' : '';
      push(`    ${formatInterfaceKey(mat.name)}: ${tsType};${comment}`);
    }
    push('  };');
    push('};');
    push('');
  }

  const propsSignature = typescript
    ? `props: ThreeElements['group']`
    : 'props';

  push(`export function ${componentName}(${propsSignature}) {`);
  if (typescript) {
    push(`  const { nodes, materials } = useGLTF('${escapeSingleQuote(modelPath)}') as unknown as GLTFResult;`);
  } else {
    push(`  const { nodes, materials } = useGLTF('${escapeSingleQuote(modelPath)}');`);
  }

  if (interactive) {
    if (typescript) {
      push('  const [hovered, setHovered] = useState<string | null>(null);');
      push('  const [activePart, setActivePart] = useState<string | null>(null);');
    } else {
      push('  const [hovered, setHovered] = useState(null);');
      push('  const [activePart, setActivePart] = useState(null);');
    }
    push('');
    const eventParam = typescript ? 'e: ThreeEvent<PointerEvent>, name: string' : 'e, name';
    const clickParam = typescript ? 'e: ThreeEvent<MouseEvent>, name: string' : 'e, name';
    push(`  const handlePointerOver = (${eventParam}) => {`);
    push('    e.stopPropagation();');
    push('    setHovered(name);');
    push("    document.body.style.cursor = 'pointer';");
    push('  };');
    push('');
    push('  const handlePointerOut = () => {');
    push('    setHovered(null);');
    push("    document.body.style.cursor = 'auto';");
    push('  };');
    push('');
    push(`  const handleClick = (${clickParam}) => {`);
    push('    e.stopPropagation();');
    push('    setActivePart((prev) => (prev === name ? null : name));');
    push('  };');
  }

  push('');
  push('  return (');
  push('    <group {...props} dispose={null}>');

  const shouldAddInteractive = (mesh: SceneNode): boolean => {
    if (!interactive) return false;
    if (selectedMeshUuid) {
      return mesh.uuid === selectedMeshUuid;
    }
    return !mesh.isUnnamed;
  };

  function emitNode(node: SceneNode, indentLevel: number) {
    const pad = '  '.repeat(indentLevel);

    if (node.type === 'Mesh') {
      const startLine = lines.length + 1;
      const attrs: string[] = [];

      if (node.isUnnamed) {
        push(`${pad}{/* Unnamed mesh in GLB — assigned ${node.name} */}`);
      } else {
        attrs.push(`name="${node.name}"`);
      }

      if (shadows) {
        attrs.push('castShadow');
        attrs.push('receiveShadow');
      }

      attrs.push(`geometry={${formatPropertyAccess('nodes', node.name)}.geometry}`);

      if (node.materialNames.length > 0) {
        attrs.push(
          `material={${formatPropertyAccess('materials', node.materialNames[0])}}`
        );
      }

      if (!isZeroVec(node.position)) {
        attrs.push(`position={${formatVecProp(node.position)}}`);
      }
      if (!isZeroVec(node.rotation)) {
        attrs.push(`rotation={${formatVecProp(node.rotation)}}`);
      }
      if (!isOneVec(node.scale)) {
        attrs.push(`scale={${formatVecProp(node.scale)}}`);
      }

      const isInteractiveMesh = shouldAddInteractive(node);
      if (isInteractiveMesh) {
        const escaped = escapeSingleQuote(node.name);
        attrs.push(`onClick={(e) => handleClick(e, '${escaped}')}`);
        attrs.push(`onPointerOver={(e) => handlePointerOver(e, '${escaped}')}`);
        attrs.push('onPointerOut={handlePointerOut}');
      }

      const isCompact = attrs.length <= 3 && !isInteractiveMesh;
      if (isCompact) {
        push(`${pad}<mesh ${attrs.join(' ')} />`);
      } else {
        push(`${pad}<mesh`);
        for (const attr of attrs) {
          push(`${pad}  ${attr}`);
        }
        if (isInteractiveMesh) {
          push(`${pad}  userData={{ hovered: hovered === '${escapeSingleQuote(node.name)}', active: activePart === '${escapeSingleQuote(node.name)}' }}`);
        }
        push(`${pad}/>`);
      }

      const endLine = lines.length;
      meshLineRanges[node.uuid] = { startLine, endLine };
      return;
    }

    // Group / Scene / Object3D
    const hasTransform =
      !isZeroVec(node.position) ||
      !isZeroVec(node.rotation) ||
      !isOneVec(node.scale);

    if (node.children.length === 0) return;

    const groupAttrs: string[] = [];
    if (!node.isUnnamed) {
      groupAttrs.push(`name="${node.name}"`);
    }
    if (!isZeroVec(node.position)) {
      groupAttrs.push(`position={${formatVecProp(node.position)}}`);
    }
    if (!isZeroVec(node.rotation)) {
      groupAttrs.push(`rotation={${formatVecProp(node.rotation)}}`);
    }
    if (!isOneVec(node.scale)) {
      groupAttrs.push(`scale={${formatVecProp(node.scale)}}`);
    }

    // Emit wrapper group when named or transformed
    if (groupAttrs.length > 0 || hasTransform) {
      push(`${pad}<group ${groupAttrs.join(' ')}>`);
      for (const child of node.children) {
        emitNode(child, indentLevel + 1);
      }
      push(`${pad}</group>`);
    } else {
      for (const child of node.children) {
        emitNode(child, indentLevel);
      }
    }
  }

  emitNode(scene.root, 3);

  push('    </group>');
  push('  );');
  push('}');
  push('');
  push(`useGLTF.preload('${escapeSingleQuote(modelPath)}');`);

  return {
    code: lines.join('\n'),
    extension: typescript ? '.tsx' : '.jsx',
    language: 'tsx',
    meshLineRanges,
  };
}

function generateThreeCode(
  scene: ParsedScene,
  options: CodeGenOptions
): GeneratedCodeResult {
  const { typescript, shadows, interactive, selectedMeshUuid } = options;
  const modelPath = `/${scene.fileName}`;
  const lines: string[] = [];
  const meshLineRanges: Record<string, LineRange> = {};
  const usedVars = new Set<string>(['scene', 'loader', 'gltf', 'model', 'raycaster', 'pointer']);

  const push = (line = '') => {
    lines.push(line);
  };

  push("import * as THREE from 'three';");
  push("import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';");
  push('');
  push(
    typescript
      ? 'export function loadModel(scene: THREE.Scene, camera?: THREE.Camera, domElement?: HTMLElement) {'
      : 'export function loadModel(scene, camera, domElement) {'
  );
  push('  const loader = new GLTFLoader();');
  push('');
  push(`  loader.load('${escapeSingleQuote(modelPath)}', (gltf) => {`);
  push('    const model = gltf.scene;');

  if (shadows) {
    push('    model.traverse((child) => {');
    push('      if (child instanceof THREE.Mesh) {');
    push('        child.castShadow = true;');
    push('        child.receiveShadow = true;');
    push('      }');
    push('    });');
  }

  push('    scene.add(model);');
  push('');
  push('    // Direct references to model parts');

  const varByUuid = new Map<string, string>();
  const meshCast = typescript ? ' as THREE.Mesh | undefined' : '';

  scene.meshes.forEach((mesh, idx) => {
    const varName = toCamelVarName(mesh.name, usedVars);
    varByUuid.set(mesh.uuid, varName);
    const startLine = lines.length + 1;

    if (mesh.isUnnamed) {
      push(
        `    // Unnamed mesh #${idx + 1} in GLB (shown as "${mesh.name}" in inspector)`
      );
      push(
        `    const ${varName} = model.children[${idx}]${meshCast};`
      );
    } else {
      push(
        `    const ${varName} = model.getObjectByName('${escapeSingleQuote(mesh.name)}')${meshCast};`
      );
    }

    const endLine = lines.length;
    meshLineRanges[mesh.uuid] = { startLine, endLine };
  });

  if (interactive && scene.meshes.length > 0) {
    const targetMeshes = selectedMeshUuid
      ? scene.meshes.filter((m) => m.uuid === selectedMeshUuid)
      : scene.meshes.filter((m) => !m.isUnnamed);
    const effectiveTargets = targetMeshes.length > 0 ? targetMeshes : [scene.meshes[0]];
    const targetVars = effectiveTargets
      .map((m) => varByUuid.get(m.uuid))
      .filter(Boolean)
      .join(', ');

    push('');
    push('    // Interactive click detection');
    push('    if (camera && domElement) {');
    push('      const raycaster = new THREE.Raycaster();');
    push('      const pointer = new THREE.Vector2();');
    push(
      `      const interactiveParts = [${targetVars}].filter((o)${typescript ? ': o is THREE.Mesh' : ''} => Boolean(o));`
    );
    push('');
    push(
      `      domElement.addEventListener('pointerdown', (event${typescript ? ': PointerEvent' : ''}) => {`
    );
    push('        const rect = domElement.getBoundingClientRect();');
    push('        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;');
    push('        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;');
    push('        raycaster.setFromCamera(pointer, camera);');
    push('        const [hit] = raycaster.intersectObjects(interactiveParts, false);');
    push('        if (hit) {');
    push("          console.log('Clicked part:', hit.object.name);");
    push('        }');
    push('      });');
    push('    }');
  }

  push('');
  push('    // Example: inspect or animate any named part above');
  const firstVar =
    (selectedMeshUuid && varByUuid.get(selectedMeshUuid)) ||
    (scene.meshes[0] && varByUuid.get(scene.meshes[0].uuid));
  if (firstVar) {
    push(`    if (${firstVar}) {`);
    push(`      console.log('Ready:', ${firstVar}.name, ${firstVar}.position);`);
    push('    }');
  }

  push('  });');
  push('}');

  return {
    code: lines.join('\n'),
    extension: typescript ? '.ts' : '.js',
    language: 'ts',
    meshLineRanges,
  };
}

function generateJsonNodeMap(scene: ParsedScene): GeneratedCodeResult {
  const payload = {
    fileName: scene.fileName,
    dimensionsMeters: {
      width: scene.stats.dimensions.width,
      height: scene.stats.dimensions.height,
      depth: scene.stats.dimensions.depth,
    },
    triangleCount: scene.stats.triangles,
    meshCount: scene.stats.meshes,
    materialCount: scene.stats.materials,
    meshes: scene.meshes.map((mesh) => ({
      name: mesh.name,
      ...(mesh.isUnnamed ? { originalName: '', unnamed: true } : {}),
      material: mesh.materialName,
      triangles: mesh.triangleCount,
      localPosition: mesh.position,
      boundingSizeMeters: {
        width: mesh.boundingSize[0],
        height: mesh.boundingSize[1],
        depth: mesh.boundingSize[2],
      },
    })),
    materials: scene.materials.map((mat) => ({
      name: mat.name,
      ...(mat.isUnnamed ? { originalName: '', unnamed: true } : {}),
      type: mat.type,
      color: mat.color,
      ...(mat.emissive ? { emissive: mat.emissive } : {}),
      roughness: mat.roughness,
      metalness: mat.metalness,
    })),
  };

  const code = JSON.stringify(payload, null, 2);
  const lines = code.split('\n');
  const meshLineRanges: Record<string, LineRange> = {};

  // Locate each mesh block inside the serialized "meshes": [ ... ] array
  let inMeshesArray = false;
  let meshIdx = 0;
  let blockStart = -1;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i] === '  "meshes": [') {
      inMeshesArray = true;
      continue;
    }
    if (inMeshesArray && (lines[i] === '  ],' || lines[i] === '  ]')) {
      inMeshesArray = false;
      continue;
    }
    if (inMeshesArray) {
      if (lines[i] === '    {') {
        blockStart = i + 1;
      } else if ((lines[i] === '    },' || lines[i] === '    }') && blockStart !== -1) {
        const mesh = scene.meshes[meshIdx];
        if (mesh) {
          meshLineRanges[mesh.uuid] = {
            startLine: blockStart,
            endLine: i + 1,
          };
        }
        meshIdx += 1;
        blockStart = -1;
      }
    }
  }

  return {
    code,
    extension: '.json',
    language: 'json',
    meshLineRanges,
  };
}

export function generateSceneCode(
  scene: ParsedScene,
  options: CodeGenOptions
): GeneratedCodeResult {
  if (options.format === 'r3f') {
    return generateR3FCode(scene, options);
  }
  if (options.format === 'three') {
    return generateThreeCode(scene, options);
  }
  return generateJsonNodeMap(scene);
}
