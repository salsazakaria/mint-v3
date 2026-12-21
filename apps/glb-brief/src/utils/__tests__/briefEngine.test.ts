import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildDemoCabinet } from '../demoCabinet';
import { analyzeScene, withPolyBudget } from '../briefAnalyzer';
import { generateBrief, sanitizeMarkdown } from '../briefGenerator';
import type { TargetPipeline } from '../../types/brief';

function makeGroundedCleanModel(): THREE.Group {
  const root = new THREE.Group();
  const matWood = new THREE.MeshStandardMaterial({
    name: 'Mat_Walnut',
    color: '#7a5234',
    roughness: 0.65,
    metalness: 0.02,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    name: 'Mat_BrushedSteel',
    color: '#c0c4cc',
    roughness: 0.3,
    metalness: 0.9,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.4), matWood);
  base.name = 'Base_Plinth';
  base.position.set(0, 0.1, 0);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.4), matWood);
  upper.name = 'Main_Cabinet';
  upper.position.set(0, 0.7, 0);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02), matSteel);
  handle.name = 'Handle_Front';
  handle.position.set(0, 0.85, 0.21);

  root.add(base, upper, handle);
  root.updateMatrixWorld(true);
  return root;
}

describe('briefAnalyzer.ts — deterministic diagnostics', () => {
  it('flags FLOOR_OFFSET (floating), OFF_CENTER_PIVOT, and UNNAMED_MESHES on Demo_Cabinet', () => {
    const demo = buildDemoCabinet();
    const report = analyzeScene(demo.scene, {
      fileName: demo.fileName,
      fileSizeBytes: demo.fileSizeBytes,
      animations: demo.animations,
      polyBudget: 15000,
      isDemo: true,
    });

    expect(report.isEmpty).toBe(false);
    expect(report.meshCount).toBe(5);
    expect(report.uniqueMaterialCount).toBe(3);
    expect(report.dimensionsMeters.y).toBeCloseTo(0.95, 2);
    expect(report.minY).toBeCloseTo(0.12, 2);
    expect(report.pivotOffset.x).toBeCloseTo(0.08, 2);

    const meshNames = report.meshes.map((m) => m.displayName);
    expect(meshNames).toEqual(
      expect.arrayContaining([
        'Cabinet_Body',
        'Door_Left',
        'Door_Right',
        'Drawer_Top',
        'Unnamed_Mesh_01',
      ]),
    );

    const codes = report.diagnostics.map((d) => d.code);
    expect(codes).toContain('FLOOR_OFFSET');
    expect(codes).toContain('OFF_CENTER_PIVOT');
    expect(codes).toContain('UNNAMED_MESHES');
    expect(codes).not.toContain('EMPTY_SCENE');
    expect(codes).not.toContain('SINGLE_MESH_RISK');
  });

  it('reports zero warnings/errors on a clean grounded centered multi-part model', () => {
    const clean = makeGroundedCleanModel();
    const report = analyzeScene(clean, {
      fileName: 'Clean_Cabinet.glb',
      fileSizeBytes: 12000,
      polyBudget: 15000,
    });

    const warnOrErr = report.diagnostics.filter(
      (d) => d.severity === 'warn' || d.severity === 'error',
    );
    expect(warnOrErr).toHaveLength(0);
    expect(report.minY).toBeCloseTo(0, 3);
    expect(report.pivotOffset.distance).toBeLessThan(0.02);
  });

  it('detects sunken FLOOR_OFFSET (negative minY)', () => {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ name: 'Mat_Stone' });
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat);
    a.name = 'Base_A';
    a.position.set(0, 0.05, 0); // minY = -0.20m (sunken)
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), mat);
    b.name = 'Top_B';
    b.position.set(0, 0.5, 0);
    group.add(a, b);

    const report = analyzeScene(group, {
      fileName: 'Sunken.glb',
      fileSizeBytes: 4096,
    });

    const floorDiag = report.diagnostics.find((d) => d.code === 'FLOOR_OFFSET');
    expect(floorDiag).toBeDefined();
    expect(floorDiag?.title).toMatch(/sinks/i);
    expect(report.minY).toBeCloseTo(-0.2, 2);
  });

  it('detects SCALE_ANOMALY for both tiny (< 0.05m) and huge (> 20m) assets', () => {
    const mat = new THREE.MeshStandardMaterial({ name: 'Mat_Test' });

    const tinyGroup = new THREE.Group();
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), mat);
    t1.name = 'Micro_A';
    t1.position.set(0, 0.01, 0);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), mat);
    t2.name = 'Micro_B';
    t2.position.set(0, 0.015, 0);
    tinyGroup.add(t1, t2);
    const tinyReport = analyzeScene(tinyGroup, {
      fileName: 'Tiny.glb',
      fileSizeBytes: 2048,
    });
    expect(tinyReport.diagnostics.some((d) => d.code === 'SCALE_ANOMALY')).toBe(true);

    const hugeGroup = new THREE.Group();
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(30, 12, 10), mat);
    h1.name = 'Hall_Shell';
    h1.position.set(0, 6, 0);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), mat);
    h2.name = 'Hall_Roof';
    h2.position.set(0, 14, 0);
    hugeGroup.add(h1, h2);
    const hugeReport = analyzeScene(hugeGroup, {
      fileName: 'Huge.glb',
      fileSizeBytes: 8192,
    });
    expect(hugeReport.diagnostics.some((d) => d.code === 'SCALE_ANOMALY')).toBe(true);
  });

  it('detects SINGLE_MESH_RISK, HIGH_POLY_BUDGET, and ANIMATION_CLIPS (and reacts to budget changes)', () => {
    const group = new THREE.Group();
    const geom = new THREE.SphereGeometry(0.6, 110, 110); // > 20k tris
    const mesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ name: 'Mat_Hull' }),
    );
    mesh.name = 'Hull_Main';
    mesh.position.set(0, 0.6, 0);
    group.add(mesh);

    const clip = new THREE.AnimationClip('Door_Open', 1.5, []);
    const report = analyzeScene(group, {
      fileName: 'Heavy.glb',
      fileSizeBytes: 250000,
      animations: [clip],
      polyBudget: 15000,
    });

    expect(report.triangleCount).toBeGreaterThan(20000);
    const codes = report.diagnostics.map((d) => d.code);
    expect(codes).toContain('SINGLE_MESH_RISK');
    expect(codes).toContain('HIGH_POLY_BUDGET');
    expect(codes).toContain('ANIMATION_CLIPS');
    expect(report.animationClips[0]).toMatchObject({
      name: 'Door_Open',
      durationSec: 1.5,
    });

    const relaxed = withPolyBudget(report, 50000);
    expect(relaxed.diagnostics.map((d) => d.code)).not.toContain('HIGH_POLY_BUDGET');
    expect(relaxed.diagnostics.map((d) => d.code)).toContain('SINGLE_MESH_RISK');
    geom.dispose();
  });

  it('flags EMPTY_SCENE on empty Group and zero-vertex BufferGeometry without crashing', () => {
    const empty = new THREE.Group();
    const emptyReport = analyzeScene(empty, {
      fileName: 'Empty.glb',
      fileSizeBytes: 512,
    });
    expect(emptyReport.isEmpty).toBe(true);
    expect(emptyReport.diagnostics.map((d) => d.code)).toEqual(['EMPTY_SCENE']);
    expect(emptyReport.diagnostics[0].severity).toBe('error');

    const zeroVertGroup = new THREE.Group();
    const emptyGeom = new THREE.BufferGeometry();
    emptyGeom.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    zeroVertGroup.add(new THREE.Mesh(emptyGeom, new THREE.MeshStandardMaterial()));
    const zeroVertReport = analyzeScene(zeroVertGroup, {
      fileName: 'ZeroVert.glb',
      fileSizeBytes: 512,
    });
    expect(zeroVertReport.isEmpty).toBe(true);
    expect(zeroVertReport.diagnostics[0].code).toBe('EMPTY_SCENE');
  });

  it('excludes external scene helpers / human silhouettes from model analysis', () => {
    const scene = new THREE.Scene();
    const model = makeGroundedCleanModel();
    scene.add(model);

    // Add unrelated helpers to the outer scene (just like Viewport3D does)
    const grid = new THREE.GridHelper(16, 16);
    const fakeHuman = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 1.4, 4, 8),
      new THREE.MeshStandardMaterial({ name: 'Human_Silhouette' }),
    );
    fakeHuman.position.set(1.2, 0.875, 0);
    scene.add(grid, fakeHuman);

    // Analyzer receives ONLY the model root, never helpers
    const report = analyzeScene(model, {
      fileName: 'Clean_Cabinet.glb',
      fileSizeBytes: 12000,
    });
    expect(report.meshCount).toBe(3);
    expect(report.dimensionsMeters.y).toBeCloseTo(1.2, 2);
    expect(report.materials.map((m) => m.name)).not.toContain('Human_Silhouette');
  });
});

describe('briefGenerator.ts — formats, token scaling, pipelines, and Markdown safety', () => {
  it('sanitizes hostile backticks, pipes, and newlines across nodes, materials, and clips', () => {
    expect(sanitizeMarkdown('Part`A|Test\n## Injected\r\nRow')).toBe(
      "Part'A\\|Test ## Injected Row",
    );

    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      name: 'Mat`Bad|Name\nBreak',
      color: '#cccccc',
      roughness: 0.5,
      metalness: 0.1,
    });
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat);
    m1.name = 'Part`A|Test';
    m1.position.set(0, 0.25, 0);
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
    m2.name = 'Safe_Base';
    m2.position.set(0, 0.1, 0);
    group.add(m1, m2);

    const report = analyzeScene(group, {
      fileName: 'Hostile`File|Name.glb',
      fileSizeBytes: 4096,
      animations: [new THREE.AnimationClip('Clip`One|Two\nLine', 1.2, [])],
    });

    const md = generateBrief(report, {
      format: 'agents',
      detailLevel: 'full-audit',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: true,
      includeCodeSnippet: false,
    });

    // No unescaped raw pipe or backtick from hostile node name breaks table rows
    expect(md.content).toContain("Part'A\\|Test");
    expect(md.content).toContain("Mat'Bad\\|Name Break");
    expect(md.content).toContain("Clip'One\\|Two Line");

    const json = generateBrief(report, {
      format: 'json',
      detailLevel: 'full-audit',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: true,
      includeCodeSnippet: false,
    });
    const parsed = JSON.parse(json.content);
    expect(parsed.meshes.map((m: { name: string }) => m.name)).toContain('Part`A|Test');
  });

  it('enforces strict detail-level token monotonicity on a 30+ mesh scene', () => {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      name: 'Mat_Modular',
      color: '#999999',
      roughness: 0.5,
      metalness: 0.2,
    });
    for (let i = 0; i < 34; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat);
      m.name = `Module_Unit_${String(i + 1).padStart(2, '0')}`;
      m.position.set((i % 6) * 0.12 - 0.3, 0.05 + Math.floor(i / 6) * 0.12, 0);
      group.add(m);
    }

    const report = analyzeScene(group, {
      fileName: 'Modular_Rack.glb',
      fileSizeBytes: 64000,
    });

    const ultra = generateBrief(report, {
      format: 'agents',
      detailLevel: 'ultra-lean',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: false,
      includeCodeSnippet: false,
    });
    const standard = generateBrief(report, {
      format: 'agents',
      detailLevel: 'standard',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: false,
      includeCodeSnippet: false,
    });
    const full = generateBrief(report, {
      format: 'agents',
      detailLevel: 'full-audit',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: true,
      includeCodeSnippet: false,
    });

    expect(ultra.approxTokens).toBe(Math.ceil(ultra.content.length / 4));
    expect(standard.approxTokens).toBe(Math.ceil(standard.content.length / 4));
    expect(full.approxTokens).toBe(Math.ceil(full.content.length / 4));

    expect(ultra.approxTokens).toBeLessThan(standard.approxTokens);
    expect(standard.approxTokens).toBeLessThan(full.approxTokens);
    expect(ultra.content).toContain('+26 more');
    expect(standard.content).toContain('+9 more');
    expect(full.content).toContain('Module_Unit_34');
  });

  it('updates pipeline-specific guidance across all 4 Target Pipelines', () => {
    const demo = buildDemoCabinet();
    const report = analyzeScene(demo.scene, {
      fileName: demo.fileName,
      fileSizeBytes: demo.fileSizeBytes,
      polyBudget: 15000,
      isDemo: true,
    });

    const expectations: Record<TargetPipeline, RegExp> = {
      'three-r3f': /useGLTF|GLTFLoader/i,
      'game-engine': /Unity|Unreal|Godot/i,
      'robotics-urdf': /URDF|Z-up/i,
      'ar-3d-print': /USDZ|WebXR|AR/i,
    };

    (Object.keys(expectations) as TargetPipeline[]).forEach((pipeline) => {
      const out = generateBrief(report, {
        format: 'agents',
        detailLevel: 'standard',
        pipeline,
        polyBudget: 15000,
        includeMaterialValues: false,
        includeCodeSnippet: true,
      });
      expect(out.content).toMatch(expectations[pipeline]);
    });
  });

  it('generates all 4 output formats cleanly with accurate filenames and valid JSON', () => {
    const demo = buildDemoCabinet();
    const report = analyzeScene(demo.scene, {
      fileName: demo.fileName,
      fileSizeBytes: demo.fileSizeBytes,
      polyBudget: 15000,
      isDemo: true,
    });

    const agents = generateBrief(report, {
      format: 'agents',
      detailLevel: 'standard',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: false,
      includeCodeSnippet: true,
    });
    expect(agents.suggestedFilename).toBe('CONTEXT.md');
    expect(agents.content.length).toBeGreaterThan(200);

    const cursor = generateBrief(report, {
      format: 'cursor',
      detailLevel: 'standard',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: true,
      includeCodeSnippet: true,
    });
    expect(cursor.suggestedFilename).toBe('cursor-rules.md');
    expect(cursor.content).toContain('Verified Facts');

    const revision = generateBrief(report, {
      format: 'revision',
      detailLevel: 'standard',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: false,
      includeCodeSnippet: false,
    });
    expect(revision.suggestedFilename).toBe('revision-prompt.txt');
    expect(revision.content).toContain('Ground the asset to Y = 0');

    const json = generateBrief(report, {
      format: 'json',
      detailLevel: 'full-audit',
      pipeline: 'three-r3f',
      polyBudget: 15000,
      includeMaterialValues: true,
      includeCodeSnippet: false,
    });
    expect(json.suggestedFilename).toBe('model-manifest.json');
    const parsed = JSON.parse(json.content);
    expect(parsed.meta.fileName).toBe('Demo_Cabinet.glb');
    expect(parsed.meshes).toHaveLength(5);
    expect(parsed.materials).toHaveLength(3);
  });
});
