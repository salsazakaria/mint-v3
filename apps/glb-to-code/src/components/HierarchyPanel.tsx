import { useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  Search,
  X,
} from 'lucide-react';
import type { MaterialInfo, ParsedScene, SceneNode } from '../types/scene';

interface HierarchyPanelProps {
  parsedScene: ParsedScene | null;
  selectedMeshUuid: string | null;
  visibilityOverrides: Record<string, boolean>;
  onSelectMesh: (uuid: string | null) => void;
  onToggleVisibility: (uuid: string, nextVisible: boolean) => void;
}

function filterTree(node: SceneNode, query: string): SceneNode | null {
  const q = query.trim().toLowerCase();
  if (!q) return node;

  const selfMatches =
    node.name.toLowerCase().includes(q) ||
    (node.materialName?.toLowerCase().includes(q) ?? false);

  const filteredChildren: SceneNode[] = [];
  for (const child of node.children) {
    const matchedChild = filterTree(child, q);
    if (matchedChild) filteredChildren.push(matchedChild);
  }

  if (selfMatches || filteredChildren.length > 0) {
    return {
      ...node,
      children: filteredChildren,
    };
  }
  return null;
}

interface TreeRowProps {
  node: SceneNode;
  depth: number;
  selectedMeshUuid: string | null;
  visibilityOverrides: Record<string, boolean>;
  collapsedIds: Record<string, boolean>;
  forceExpand: boolean;
  parentHidden: boolean;
  onToggleCollapse: (uuid: string) => void;
  onSelectMesh: (uuid: string | null) => void;
  onToggleVisibility: (uuid: string, nextVisible: boolean) => void;
}

function TreeRow({
  node,
  depth,
  selectedMeshUuid,
  visibilityOverrides,
  collapsedIds,
  forceExpand,
  parentHidden,
  onToggleCollapse,
  onSelectMesh,
  onToggleVisibility,
}: TreeRowProps) {
  const hasChildren = node.children.length > 0;
  const isCollapsed = !forceExpand && Boolean(collapsedIds[node.uuid]);
  const isMesh = node.type === 'Mesh';
  const isSelected = isMesh && selectedMeshUuid === node.uuid;
  const isVisible =
    node.uuid in visibilityOverrides ? visibilityOverrides[node.uuid] : node.visible;
  const effectiveHidden = parentHidden || !isVisible;

  return (
    <div>
      <div
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={hasChildren ? !isCollapsed : undefined}
        className={`group flex items-center gap-1 rounded-[6px] pr-1.5 py-1 transition-colors duration-150 ${
          isSelected
            ? 'bg-control-strong text-white'
            : 'text-muted hover:bg-raised hover:text-light'
        } ${effectiveHidden ? 'opacity-45' : ''}`}
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
      >
        {/* Expand/Collapse Caret */}
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(node.uuid);
            }}
            className="inline-flex h-5 w-5 items-center justify-center rounded-[4px] text-dim hover:text-white shrink-0"
            aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} />
            )}
          </button>
        ) : (
          <span className="w-5 shrink-0" aria-hidden="true" />
        )}

        {/* Main clickable row button */}
        <button
          type="button"
          onClick={() => {
            if (isMesh) {
              onSelectMesh(isSelected ? null : node.uuid);
            } else if (hasChildren) {
              onToggleCollapse(node.uuid);
            }
          }}
          className="flex flex-1 items-center gap-1.5 min-w-0 text-left py-0.5 cursor-pointer"
        >
          {isMesh ? (
            <Box
              className={`w-3.5 h-3.5 shrink-0 ${
                isSelected ? 'text-white' : 'text-dim group-hover:text-muted'
              }`}
              strokeWidth={1.5}
            />
          ) : (
            <Folder
              className="w-3.5 h-3.5 shrink-0 text-dim group-hover:text-muted"
              strokeWidth={1.5}
            />
          )}

          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`font-mono text-[12px] truncate ${
                  isSelected ? 'text-white' : isMesh ? 'text-light' : 'text-muted'
                }`}
                title={node.name}
              >
                {node.name}
              </span>
              {node.isUnnamed && (
                <span className="mint-tag text-dim shrink-0">auto</span>
              )}
            </div>

            {isMesh && node.materialName && (
              <span
                className="font-mono text-[10px] text-dim truncate"
                title={node.materialName}
              >
                {node.materialName}
              </span>
            )}
          </div>
        </button>

        {/* Visibility Eye Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisibility(node.uuid, !isVisible);
          }}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-[5px] shrink-0 transition-opacity ${
            isVisible
              ? 'text-dim opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-white'
              : 'text-light opacity-100 hover:text-white'
          }`}
          title={isVisible ? `Hide ${node.name}` : `Show ${node.name}`}
          aria-label={isVisible ? `Hide ${node.name}` : `Show ${node.name}`}
        >
          {isVisible ? (
            <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
          ) : (
            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
          )}
        </button>
      </div>

      {hasChildren && !isCollapsed && (
        <div role="group">
          {node.children.map((child) => (
            <TreeRow
              key={child.uuid}
              node={child}
              depth={depth + 1}
              selectedMeshUuid={selectedMeshUuid}
              visibilityOverrides={visibilityOverrides}
              collapsedIds={collapsedIds}
              forceExpand={forceExpand}
              parentHidden={effectiveHidden}
              onToggleCollapse={onToggleCollapse}
              onSelectMesh={onSelectMesh}
              onToggleVisibility={onToggleVisibility}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function HierarchyPanel({
  parsedScene,
  selectedMeshUuid,
  visibilityOverrides,
  onSelectMesh,
  onToggleVisibility,
}: HierarchyPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const filteredRoot = useMemo(() => {
    if (!parsedScene) return null;
    return filterTree(parsedScene.root, searchQuery);
  }, [parsedScene, searchQuery]);

  const selectedMeshMaterialNames = useMemo(() => {
    if (!parsedScene || !selectedMeshUuid) return new Set<string>();
    const found = parsedScene.meshes.find((m) => m.uuid === selectedMeshUuid);
    return new Set(found?.materialNames ?? []);
  }, [parsedScene, selectedMeshUuid]);

  const handleToggleCollapse = (uuid: string) => {
    setCollapsedIds((prev) => ({ ...prev, [uuid]: !prev[uuid] }));
  };

  const handleSelectMaterial = (mat: MaterialInfo) => {
    if (!parsedScene) return;
    const matchingMeshes = parsedScene.meshes.filter((m) =>
      m.materialNames.includes(mat.name)
    );
    if (matchingMeshes.length === 0) return;

    // Cycle through meshes using this material if one is already selected
    const currentIdx = matchingMeshes.findIndex((m) => m.uuid === selectedMeshUuid);
    const nextMesh = matchingMeshes[(currentIdx + 1) % matchingMeshes.length];
    onSelectMesh(nextMesh.uuid);
  };

  return (
    <aside className="w-52 lg:w-60 xl:w-72 shrink-0 h-full bg-panel border-r border-line flex flex-col overflow-hidden">
      {/* Top Section: Scene Hierarchy */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-3.5 pt-3 pb-2.5 border-b border-line space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="mint-eyebrow">Scene hierarchy</span>
            {parsedScene && (
              <span className="font-mono text-[11px] text-dim">
                {parsedScene.stats.meshes} meshes
              </span>
            )}
          </div>

          {/* Filter Input */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dim"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter nodes or materials…"
              className="w-full h-8 rounded-[8px] bg-field border border-line-strong pl-8 pr-7 text-[12px] text-white placeholder:text-dim focus:bg-control focus:border-line-hover transition-colors"
              aria-label="Filter scene hierarchy nodes"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-dim hover:text-white"
                aria-label="Clear filter"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Tree */}
        <div
          className="flex-1 min-h-0 overflow-y-auto px-2 py-2"
          role="tree"
          aria-label="GLB scene graph"
        >
          {filteredRoot ? (
            <TreeRow
              node={filteredRoot}
              depth={0}
              selectedMeshUuid={selectedMeshUuid}
              visibilityOverrides={visibilityOverrides}
              collapsedIds={collapsedIds}
              forceExpand={searchQuery.trim().length > 0}
              parentHidden={false}
              onToggleCollapse={handleToggleCollapse}
              onSelectMesh={onSelectMesh}
              onToggleVisibility={onToggleVisibility}
            />
          ) : parsedScene ? (
            <div className="px-3 py-6 text-center text-[12px] text-dim">
              No nodes match “{searchQuery}”.
            </div>
          ) : (
            <div className="px-3 py-6 text-center text-[12px] text-dim">
              Loading scene graph…
            </div>
          )}
        </div>
      </div>

      {/* Bottom Section: Unique Materials */}
      <div className="max-h-[38%] shrink-0 border-t border-line flex flex-col bg-ink/50">
        <div className="px-3.5 py-2.5 border-b border-line flex items-center justify-between">
          <span className="mint-eyebrow">Materials</span>
          {parsedScene && (
            <span className="font-mono text-[11px] text-dim">
              {parsedScene.materials.length} unique
            </span>
          )}
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {parsedScene && parsedScene.materials.length > 0 ? (
            parsedScene.materials.map((mat) => {
              const isHighlighted = selectedMeshMaterialNames.has(mat.name);
              return (
                <button
                  key={mat.uuid}
                  type="button"
                  onClick={() => handleSelectMaterial(mat)}
                  className={`w-full flex items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-control-strong text-white'
                      : 'hover:bg-raised text-muted'
                  }`}
                  title={`Click to select mesh using ${mat.name}`}
                >
                  {/* Color Swatch */}
                  <span
                    className="h-5 w-5 rounded-[5px] border border-line-strong shrink-0 relative overflow-hidden"
                    style={{ backgroundColor: mat.color }}
                    aria-hidden="true"
                  >
                    {mat.emissive && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-1.5"
                        style={{ backgroundColor: mat.emissive }}
                      />
                    )}
                  </span>

                  {/* Material Name + PBR Readout */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[12px] truncate ${
                          isHighlighted ? 'text-white' : 'text-light'
                        }`}
                      >
                        {mat.name}
                      </span>
                      <span className="font-mono text-[10px] text-dim shrink-0">
                        {mat.meshCount}×
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-dim flex items-center gap-2">
                      <span>{mat.color.toUpperCase()}</span>
                      {mat.metalness !== null && (
                        <span>M {mat.metalness.toFixed(2)}</span>
                      )}
                      {mat.roughness !== null && (
                        <span>R {mat.roughness.toFixed(2)}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="px-2 py-4 text-center text-[12px] text-dim">
              No materials found
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
