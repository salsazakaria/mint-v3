import type {
  BriefOptions,
  DiagnosticItem,
  GeneratedBrief,
  MaterialInfo,
  OutputFormat,
  SceneReport,
  TargetPipeline,
} from '../types/brief';
import { formatBytes } from './threeHelpers';

/**
 * Escapes untrusted GLB strings (node/material/clip/file names) so they cannot
 * break Markdown tables, inline code spans, or fenced blocks.
 */
export function sanitizeMarkdown(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/`/g, "'")
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();
}

const PIPELINE_META: Record<
  TargetPipeline,
  {
    label: string;
    axisNote: string;
    integrationTip: string;
    revisionNote: string;
  }
> = {
  'three-r3f': {
    label: 'Three.js / R3F',
    axisNote: 'Y-up, right-handed, 1 unit = 1 meter (glTF native).',
    integrationTip:
      'Use `useGLTF` or `GLTFLoader`; dispose geometries/materials on unmount and enable shadows per mesh.',
    revisionNote:
      'Keep Y-up right-handed orientation, apply all transforms (scale = 1,1,1), and export binary `.glb` with embedded PBR maps.',
  },
  'game-engine': {
    label: 'Game Engine (Unity / Unreal / Godot)',
    axisNote: 'glTF is Y-up (1u = 1m); Unreal converts to Z-up (1u = 1cm) and Unity flips X.',
    integrationTip:
      'Verify collider bounds match the reported W×H×D footprint and keep draw calls/materials minimal for instancing.',
    revisionNote:
      'Freeze transforms, ensure outward-facing normals, pack ORM textures if applicable, and verify pivot aligns with prefab placement.',
  },
  'robotics-urdf': {
    label: 'Robotics / URDF (ROS / Isaac / MuJoCo)',
    axisNote: 'URDF/ROS uses Z-up, X-forward (meters); rotate glTF root +90° around X if importing raw.',
    integrationTip:
      'Use bounding dimensions for primitive collision hulls (box/cylinder) and keep visual meshes decimated for real-time sim.',
    revisionNote:
      'Set visual/collision origin cleanly at base center, separate articulated links into named rigid nodes, and ensure watertight scale in meters.',
  },
  'ar-3d-print': {
    label: 'AR (USDZ/WebXR) / 3D Print',
    axisNote: 'Real-world metric scale (1 unit = 1 meter) is mandatory for AR placement & slicer accuracy.',
    integrationTip:
      'Anchor pivot at base center (`Y = 0`) so hit-test placement sits flush on detected horizontal surfaces.',
    revisionNote:
      'Ground base flush to Y = 0, center X/Z pivot, verify manifold/watertight geometry without zero-thickness planes, and keep under mobile poly budget.',
  },
};

function getSuggestedFilename(format: OutputFormat): string {
  switch (format) {
    case 'agents':
      return 'CONTEXT.md';
    case 'cursor':
      return 'cursor-rules.md';
    case 'revision':
      return 'revision-prompt.txt';
    case 'json':
      return 'model-manifest.json';
  }
}

function getMeshLimit(detail: BriefOptions['detailLevel']): number {
  if (detail === 'ultra-lean') return 8;
  if (detail === 'standard') return 25;
  return Infinity;
}

function formatMapList(mat: MaterialInfo): string {
  const maps = Object.entries(mat.hasMaps)
    .filter(([, present]) => present)
    .map(([key]) => key.replace(/Map$/, ''));
  return maps.length > 0 ? maps.join(', ') : 'none';
}

function hasFloorOrPivotIssue(diagnostics: DiagnosticItem[]): boolean {
  return diagnostics.some(
    (d) => d.code === 'FLOOR_OFFSET' || d.code === 'OFF_CENTER_PIVOT',
  );
}

function buildCodeSnippet(report: SceneReport, pipeline: TargetPipeline): string {
  const dx = Number((-report.pivotOffset.x).toFixed(3));
  const dy = Number((-report.minY).toFixed(3));
  const dz = Number((-report.pivotOffset.z).toFixed(3));
  const safeFile = sanitizeMarkdown(report.fileName);

  if (pipeline === 'robotics-urdf') {
    return [
      '```xml',
      `<!-- URDF visual origin offset to ground & center ${safeFile} (glTF Y-up -> ROS Z-up) -->`,
      `<origin xyz="${dx} ${dz} ${dy}" rpy="1.5708 0 0" />`,
      '```',
    ].join('\n');
  }

  return [
    '```ts',
    `// Ground & center ${safeFile} on load (compensates minY=${report.minY.toFixed(3)}m, centerX=${report.pivotOffset.x.toFixed(3)}m, centerZ=${report.pivotOffset.z.toFixed(3)}m)`,
    'const wrapper = new THREE.Group();',
    `gltf.scene.position.set(${dx}, ${dy}, ${dz});`,
    'wrapper.add(gltf.scene);',
    '```',
  ].join('\n');
}

function buildAgentsMarkdown(report: SceneReport, options: BriefOptions): string {
  const pipe = PIPELINE_META[options.pipeline];
  const safeFile = sanitizeMarkdown(report.fileName);
  const { x, y, z } = report.dimensionsMeters;
  const warnings = report.diagnostics.filter((d) => d.severity === 'warn' || d.severity === 'error');
  const lines: string[] = [];

  lines.push(`# 3D Asset Context: \`${safeFile}\``);
  lines.push('');

  if (report.isEmpty) {
    lines.push(`- **Status:** ERROR — \`EMPTY_SCENE\` (0 valid meshes, ${formatBytes(report.fileSizeBytes)})`);
    lines.push(`- **Action:** Do not integrate this asset; re-export with valid renderable geometry.`);
    return lines.join('\n');
  }

  const floorStatus =
    Math.abs(report.minY) > 0.01
      ? `OFFSET (\`minY = ${report.minY >= 0 ? '+' : ''}${report.minY.toFixed(3)}m\`)`
      : 'Grounded (`minY ≈ 0.00m`)';
  const pivotStatus = report.diagnostics.some((d) => d.code === 'OFF_CENTER_PIVOT')
    ? `OFF-CENTER (\`X ${report.pivotOffset.x >= 0 ? '+' : ''}${report.pivotOffset.x.toFixed(3)}m, Z ${report.pivotOffset.z >= 0 ? '+' : ''}${report.pivotOffset.z.toFixed(3)}m\`)`
    : 'Centered (`X ≈ 0, Z ≈ 0`)';

  lines.push('## Spatial & Geometry Summary');
  lines.push(`- **Dimensions (W×H×D):** ${x.toFixed(3)}m × ${y.toFixed(3)}m × ${z.toFixed(3)}m (radius ${report.boundingSphereRadius.toFixed(3)}m)`);
  lines.push(`- **Budget & Complexity:** ${report.triangleCount.toLocaleString()} tris · ${report.vertexCount.toLocaleString()} verts · ${report.meshCount} meshes · ${report.uniqueMaterialCount} materials · ~${report.estimatedDrawCalls} draw calls · ${formatBytes(report.fileSizeBytes)}`);
  lines.push(`- **Floor / Pivot:** ${floorStatus} | ${pivotStatus}`);
  lines.push(`- **Pipeline Target:** ${pipe.label} (budget ≤ ${(options.polyBudget / 1000).toFixed(0)}k tris) — ${pipe.axisNote}`);

  // Diagnostics
  lines.push('');
  lines.push(`## Diagnostics (${warnings.length === 0 ? 'Clean' : `${warnings.length} issue${warnings.length === 1 ? '' : 's'}`})`);
  if (report.diagnostics.length === 0) {
    lines.push('- `OK`: No spatial, naming, or polygon-budget issues detected.');
  } else {
    for (const d of report.diagnostics) {
      const hint = options.detailLevel === 'ultra-lean' ? '' : ` — ${d.fixHint}`;
      lines.push(`- **[${d.severity.toUpperCase()}] \`${d.code}\`** (${sanitizeMarkdown(d.reading)}): ${d.title}${hint}`);
    }
  }

  // Mesh / Node Map
  const limit = getMeshLimit(options.detailLevel);
  const shownMeshes = report.meshes.slice(0, limit);
  const remaining = report.meshes.length - shownMeshes.length;

  lines.push('');
  lines.push(`## Scene Nodes (${report.meshes.length})`);

  if (options.detailLevel === 'ultra-lean') {
    const compactList = shownMeshes
      .map((m) => `\`${sanitizeMarkdown(m.displayName)}\` (${m.materialNames.map(sanitizeMarkdown).join('/')})`)
      .join(', ');
    lines.push(`- ${compactList}${remaining > 0 ? ` ...+${remaining} more` : ''}`);
  } else if (options.detailLevel === 'standard') {
    lines.push('| Node | Material(s) | Tris | Size (W×H×D m) |');
    lines.push('| --- | --- | ---: | --- |');
    for (const m of shownMeshes) {
      const tag = m.isUnnamed ? ' *(unnamed)*' : '';
      lines.push(
        `| \`${sanitizeMarkdown(m.displayName)}\`${tag} | ${m.materialNames.map((n) => `\`${sanitizeMarkdown(n)}\``).join(', ')} | ${m.triangleCount.toLocaleString()} | ${m.boundingSize.map((v) => v.toFixed(2)).join('×')} |`,
      );
    }
    if (remaining > 0) {
      lines.push(`> ...+${remaining} more nodes omitted in Standard view (switch to Full Audit for complete list).`);
    }
  } else {
    // Full Audit
    lines.push('| Node | Raw Name | Material(s) | Tris | Local Pos (m) | Bounds (W×H×D m) |');
    lines.push('| --- | --- | --- | ---: | --- | --- |');
    for (const m of shownMeshes) {
      const rawLabel = m.rawName.trim() ? `\`${sanitizeMarkdown(m.rawName)}\`` : '*(blank)*';
      lines.push(
        `| \`${sanitizeMarkdown(m.displayName)}\` | ${rawLabel} | ${m.materialNames.map((n) => `\`${sanitizeMarkdown(n)}\``).join(', ')} | ${m.triangleCount.toLocaleString()} | (${m.localPosition.map((v) => v.toFixed(3)).join(', ')}) | ${m.boundingSize.map((v) => v.toFixed(3)).join('×')} |`,
      );
    }
  }

  // Materials
  const showMaterials = options.includeMaterialValues || options.detailLevel === 'full-audit';
  if (showMaterials && report.materials.length > 0) {
    lines.push('');
    lines.push(`## PBR Materials (${report.materials.length})`);
    lines.push('| Material | Color | Roughness | Metalness | Maps |');
    lines.push('| --- | --- | ---: | ---: | --- |');
    for (const mat of report.materials) {
      lines.push(
        `| \`${sanitizeMarkdown(mat.name)}\` | ${mat.colorHex ?? '—'} | ${mat.roughness !== null ? mat.roughness.toFixed(2) : '—'} | ${mat.metalness !== null ? mat.metalness.toFixed(2) : '—'} | ${formatMapList(mat)} |`,
      );
    }
  }

  // Animations
  if (report.animationClips.length > 0) {
    lines.push('');
    lines.push(`## Animation Clips (${report.animationClips.length})`);
    for (const clip of report.animationClips) {
      lines.push(`- \`${sanitizeMarkdown(clip.name)}\` — ${clip.durationSec.toFixed(2)}s (${clip.trackCount} tracks)`);
    }
  }

  // Integration notes (skip verbose note in ultra-lean if already lean)
  if (options.detailLevel !== 'ultra-lean') {
    lines.push('');
    lines.push('## Integration Notes');
    lines.push(`- ${pipe.integrationTip}`);
  }

  if (options.includeCodeSnippet && hasFloorOrPivotIssue(report.diagnostics)) {
    lines.push('');
    lines.push('## Suggested Normalization Snippet');
    lines.push(buildCodeSnippet(report, options.pipeline));
  }

  return lines.join('\n');
}

function buildCursorRules(report: SceneReport, options: BriefOptions): string {
  const pipe = PIPELINE_META[options.pipeline];
  const safeFile = sanitizeMarkdown(report.fileName);
  const { x, y, z } = report.dimensionsMeters;
  const lines: string[] = [];

  lines.push('---');
  lines.push(`description: Integration rules and verified scene facts for ${safeFile}`);
  lines.push(`globs: ["**/*.tsx", "**/*.ts", "**/*.jsx", "**/*.js"]`);
  lines.push('---');
  lines.push('');
  lines.push(`# Agent Rules for \`${safeFile}\``);
  lines.push('');

  if (report.isEmpty) {
    lines.push('- **BLOCKED:** This `.glb` parsed with 0 valid meshes (`EMPTY_SCENE`). Ask the user for a re-exported asset before writing scene code.');
    return lines.join('\n');
  }

  lines.push('## Verified Facts (Do Not Guess)');
  lines.push(`- Footprint: **${x.toFixed(3)}m (W) × ${y.toFixed(3)}m (H) × ${z.toFixed(3)}m (D)** in native meters.`);
  lines.push(`- Geometry: **${report.triangleCount.toLocaleString()} tris**, **${report.meshCount} mesh(es)**, **${report.uniqueMaterialCount} material(s)**, textures: **${report.hasTextures ? 'yes' : 'no'}**.`);
  lines.push(`- Target pipeline: **${pipe.label}** — ${pipe.axisNote}`);

  const limit = getMeshLimit(options.detailLevel);
  const verifiedNamed = report.meshes.filter((m) => !m.isUnnamed);
  const shownNamed = verifiedNamed.slice(0, limit);
  const overflowNamed = verifiedNamed.length - shownNamed.length;

  lines.push('');
  lines.push('## Hard Constraints');

  if (report.meshCount === 1) {
    lines.push(`- **SINGLE_MESH_RISK:** This file contains ONLY ONE mesh (\`${sanitizeMarkdown(report.meshes[0].displayName)}\`). **NEVER** invent or query sub-part names like \`door\`, \`wheel\`, \`drawer\`, or \`handle\`.`);
  } else {
    const namesStr = shownNamed.map((m) => `\`${sanitizeMarkdown(m.displayName)}\``).join(', ');
    lines.push(`- **ONLY query verified node names:** ${namesStr || '*(none cleanly named)*'}${overflowNamed > 0 ? ` (+${overflowNamed} more)` : ''}. Do NOT invent unverified child names.`);
  }

  if (report.unnamedMeshNames.length > 0) {
    lines.push(`- **UNNAMED_MESHES:** ${report.unnamedMeshNames.length} mesh(es) lack semantic names (${report.unnamedMeshNames.slice(0, 4).map((n) => `\`${sanitizeMarkdown(n)}\``).join(', ')}). Do NOT reference them by blank string \`""\`; traverse by material or request an asset rename first.`);
  }

  if (Math.abs(report.minY) > 0.01 || report.diagnostics.some((d) => d.code === 'OFF_CENTER_PIVOT')) {
    const dx = (-report.pivotOffset.x).toFixed(3);
    const dy = (-report.minY).toFixed(3);
    const dz = (-report.pivotOffset.z).toFixed(3);
    lines.push(`- **Apply grounding/centering offset on load:** Wrap the loaded scene in a parent container and set child offset to \`(${dx}, ${dy}, ${dz})\` so the asset rests flush on \`Y = 0\` centered at \`(0, 0)\`.`);
  } else {
    lines.push('- **Origin verified:** Asset already rests near `Y = 0` and horizontal center `(0, 0)`. No compensating offset required.');
  }

  if (report.diagnostics.some((d) => d.code === 'HIGH_POLY_BUDGET')) {
    lines.push(`- **Polygon warning:** ${report.triangleCount.toLocaleString()} tris exceeds the ${(options.polyBudget / 1000).toFixed(0)}k budget. Avoid cloning without \`InstancedMesh\` or request a decimated LOD.`);
  }

  if (report.diagnostics.some((d) => d.code === 'SCALE_ANOMALY')) {
    lines.push('- **Scale warning:** Bounds are outside normal metric range (0.05m–20m). Confirm unit conversion before hardcoding camera distances or physics colliders.');
  }

  if (report.animationClips.length > 0) {
    const clips = report.animationClips
      .map((c) => `\`${sanitizeMarkdown(c.name)}\` (${c.durationSec.toFixed(2)}s)`)
      .join(', ');
    lines.push(`- **Verified animation clips:** ${clips}. Only invoke these exact clip names.`);
  } else if (options.detailLevel !== 'ultra-lean') {
    lines.push('- **No embedded animations:** Do not instantiate `AnimationMixer` expecting baked clips.');
  }

  if (options.includeMaterialValues || options.detailLevel === 'full-audit') {
    lines.push('');
    lines.push('## Verified Material Tokens');
    for (const mat of report.materials) {
      lines.push(
        `- \`${sanitizeMarkdown(mat.name)}\` (${mat.type}): color=${mat.colorHex ?? 'n/a'}, roughness=${mat.roughness ?? 'n/a'}, metalness=${mat.metalness ?? 'n/a'}, maps=[${formatMapList(mat)}]`,
      );
    }
  }

  if (options.detailLevel === 'full-audit') {
    lines.push('');
    lines.push('## Full Node Inventory');
    for (const m of report.meshes) {
      lines.push(
        `- \`${sanitizeMarkdown(m.displayName)}\` · mats=[${m.materialNames.map(sanitizeMarkdown).join(', ')}] · ${m.triangleCount} tris · pos=(${m.localPosition.join(', ')}) · size=(${m.boundingSize.join(' × ')}m)`,
      );
    }
  }

  if (options.includeCodeSnippet && hasFloorOrPivotIssue(report.diagnostics)) {
    lines.push('');
    lines.push('## Load Normalization Recipe');
    lines.push(buildCodeSnippet(report, options.pipeline));
  }

  return lines.join('\n');
}

function buildRevisionPrompt(report: SceneReport, options: BriefOptions): string {
  const pipe = PIPELINE_META[options.pipeline];
  const safeFile = sanitizeMarkdown(report.fileName);
  const { x, y, z } = report.dimensionsMeters;
  const issues = report.diagnostics.filter((d) => d.severity === 'warn' || d.severity === 'error');
  const lines: string[] = [];

  lines.push(`Revise the 3D asset "${safeFile}" for a ${pipe.label} pipeline.`);
  lines.push('');

  if (report.isEmpty) {
    lines.push('CRITICAL ISSUE:');
    lines.push('- The uploaded .glb contains no valid mesh geometry (EMPTY_SCENE). Please re-generate or re-export the model with visible triangulated meshes and valid bounding geometry.');
    return lines.join('\n');
  }

  // What currently works
  const working: string[] = [];
  if (!report.diagnostics.some((d) => d.code === 'SCALE_ANOMALY')) {
    working.push(`overall scale (${x.toFixed(2)}m W × ${y.toFixed(2)}m H × ${z.toFixed(2)}m D)`);
  }
  const namedCount = report.meshes.filter((m) => !m.isUnnamed).length;
  if (namedCount > 0) {
    const sample = report.meshes
      .filter((m) => !m.isUnnamed)
      .slice(0, options.detailLevel === 'ultra-lean' ? 4 : 8)
      .map((m) => m.displayName)
      .join(', ');
    working.push(`${namedCount} cleanly named part(s) (${sample})`);
  }
  if (report.materials.length > 0) {
    working.push(
      `${report.materials.length} PBR material(s): ${report.materials.map((m) => m.name).join(', ')}`,
    );
  }
  if (!report.diagnostics.some((d) => d.code === 'HIGH_POLY_BUDGET')) {
    working.push(
      `polygon count (${report.triangleCount.toLocaleString()} tris, within ${(options.polyBudget / 1000).toFixed(0)}k budget)`,
    );
  }

  lines.push(`Keep intact: ${working.join('; ') || 'existing silhouette and material assignments'}.`);
  lines.push('');

  if (issues.length === 0) {
    lines.push('AUDIT RESULT: Clean — no blocking geometry, pivot, naming, or budget issues detected.');
    lines.push(`Optional polish for ${pipe.label}: ${pipe.revisionNote}`);
  } else {
    lines.push(`Please apply the following ${issues.length} revision(s):`);
    let step = 1;

    for (const d of issues) {
      if (d.code === 'FLOOR_OFFSET') {
        const dir = report.minY > 0 ? 'lower' : 'raise';
        lines.push(
          `${step}. Ground the asset to Y = 0: ${dir} the entire assembly by ${Math.abs(report.minY).toFixed(3)}m so its lowest contact point sits flush at Y = 0.000m (currently minY = ${report.minY >= 0 ? '+' : ''}${report.minY.toFixed(3)}m).`,
        );
        step += 1;
      } else if (d.code === 'OFF_CENTER_PIVOT') {
        lines.push(
          `${step}. Center the horizontal pivot at (X = 0, Z = 0): shift the geometry by X ${(-report.pivotOffset.x).toFixed(3)}m and Z ${(-report.pivotOffset.z).toFixed(3)}m so the bounding center aligns with world origin.`,
        );
        step += 1;
      } else if (d.code === 'UNNAMED_MESHES') {
        const unnamedNodes = report.meshes.filter((m) => m.isUnnamed);
        const detail = unnamedNodes
          .slice(0, options.detailLevel === 'ultra-lean' ? 3 : 10)
          .map((m) => `${m.displayName} (material: ${m.materialNames.join('/')})`)
          .join(', ');
        lines.push(
          `${step}. Assign semantic mesh names: rename ${unnamedNodes.length} unnamed/generic mesh(es) — ${detail} — using clear PascalCase or snake_case part names (e.g., Hardware_Pulls or Accent_Trim).`,
        );
        step += 1;
      } else if (d.code === 'SCALE_ANOMALY') {
        const maxDim = Math.max(x, y, z);
        lines.push(
          `${step}. Correct real-world metric scale: largest dimension is currently ${maxDim.toFixed(3)}m. Rescale to true real-world meters and freeze/apply transforms.`,
        );
        step += 1;
      } else if (d.code === 'HIGH_POLY_BUDGET') {
        lines.push(
          `${step}. Reduce triangle count: decimate from ${report.triangleCount.toLocaleString()} tris down to ≤ ${options.polyBudget.toLocaleString()} tris while preserving silhouette edges and UV seams.`,
        );
        step += 1;
      } else if (d.code === 'SINGLE_MESH_RISK') {
        lines.push(
          `${step}. Separate interactive sub-parts: split the single fused mesh into distinct named sub-meshes (e.g., frame vs. movable doors/drawers/wheels) so runtime code can animate or highlight parts independently.`,
        );
        step += 1;
      }
    }

    if (options.detailLevel !== 'ultra-lean') {
      lines.push('');
      lines.push(`Export requirements (${pipe.label}): ${pipe.revisionNote}`);
    }
  }

  if (options.includeMaterialValues && report.materials.length > 0) {
    lines.push('');
    lines.push('Preserve PBR material parameters:');
    for (const mat of report.materials) {
      lines.push(
        `- ${mat.name}: baseColor=${mat.colorHex ?? 'n/a'}, roughness=${mat.roughness ?? 'n/a'}, metalness=${mat.metalness ?? 'n/a'}`,
      );
    }
  }

  if (options.detailLevel === 'full-audit') {
    lines.push('');
    lines.push('Current node inventory for reference:');
    for (const m of report.meshes) {
      lines.push(
        `- ${m.displayName} (${m.materialNames.join('/')}, ${m.triangleCount} tris, size ${m.boundingSize.map((v) => v.toFixed(2)).join('×')}m)`,
      );
    }
  }

  return lines.join('\n');
}

function buildJsonManifest(report: SceneReport, options: BriefOptions): string {
  const limit = getMeshLimit(options.detailLevel);
  const shownMeshes = report.meshes.slice(0, limit);
  const truncatedMeshes = Math.max(0, report.meshes.length - shownMeshes.length);

  const manifest = {
    meta: {
      generator: 'Mint.gg GLB -> Brief',
      fileName: report.fileName,
      fileSizeBytes: report.fileSizeBytes,
      isDemo: report.isDemo,
      targetPipeline: options.pipeline,
      detailLevel: options.detailLevel,
      polyBudget: options.polyBudget,
    },
    metrics: {
      triangleCount: report.triangleCount,
      vertexCount: report.vertexCount,
      meshCount: report.meshCount,
      uniqueMaterialCount: report.uniqueMaterialCount,
      estimatedDrawCalls: report.estimatedDrawCalls,
      hasTextures: report.hasTextures,
    },
    bounds: {
      unit: 'meters',
      dimensions: report.dimensionsMeters,
      minY: report.minY,
      maxY: report.maxY,
      min: report.boxMin,
      max: report.boxMax,
      center: report.boxCenter,
      pivotOffset: report.pivotOffset,
      boundingSphereRadius: report.boundingSphereRadius,
    },
    diagnostics: report.diagnostics.map((d) => ({
      code: d.code,
      severity: d.severity,
      title: d.title,
      reading: d.reading,
      detail: d.detail,
      fixHint: d.fixHint,
    })),
    meshes: shownMeshes.map((m) =>
      options.detailLevel === 'full-audit'
        ? {
            name: m.displayName,
            rawName: m.rawName,
            isUnnamed: m.isUnnamed,
            materials: m.materialNames,
            triangleCount: m.triangleCount,
            vertexCount: m.vertexCount,
            localPosition: m.localPosition,
            boundingSize: m.boundingSize,
            worldCenter: m.worldCenter,
          }
        : {
            name: m.displayName,
            isUnnamed: m.isUnnamed,
            materials: m.materialNames,
            triangleCount: m.triangleCount,
          },
    ),
    ...(truncatedMeshes > 0 ? { omittedMeshCount: truncatedMeshes } : {}),
    materials:
      options.includeMaterialValues || options.detailLevel === 'full-audit'
        ? report.materials
        : report.materials.map((m) => ({ name: m.name, type: m.type })),
    animations: report.animationClips,
  };

  return JSON.stringify(manifest, null, 2);
}

/**
 * Pure brief generation engine supporting 4 output formats, 3 detail levels,
 * 4 target pipelines, poly budget tuning, Markdown sanitization, and token estimation.
 */
export function generateBrief(
  report: SceneReport,
  options: BriefOptions,
): GeneratedBrief {
  let content: string;
  switch (options.format) {
    case 'agents':
      content = buildAgentsMarkdown(report, options);
      break;
    case 'cursor':
      content = buildCursorRules(report, options);
      break;
    case 'revision':
      content = buildRevisionPrompt(report, options);
      break;
    case 'json':
      content = buildJsonManifest(report, options);
      break;
  }

  const charCount = content.length;
  const approxTokens = Math.ceil(charCount / 4);

  return {
    content,
    approxTokens,
    charCount,
    suggestedFilename: getSuggestedFilename(options.format),
  };
}
