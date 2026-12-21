import { useRef } from 'react';
import { Upload, LampDesk, FileBox, HelpCircle } from 'lucide-react';
import type { ParsedScene } from '../types/scene';
import { MintHome } from './MintHome';

interface TopHeaderProps {
  parsedScene: ParsedScene | null;
  onUploadFile: (file: File) => void;
  onLoadDemo: () => void;
  onOpenHelp: () => void;
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function TopHeader({
  parsedScene,
  onUploadFile,
  onLoadDemo,
  onOpenHelp,
}: TopHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    // Reset input so re-uploading the same filename still triggers onChange
    e.target.value = '';
  };

  const stats = parsedScene?.stats;
  const dims = stats?.dimensions;

  return (
    <header className="h-12 shrink-0 w-full bg-panel border-b border-line px-3.5 flex items-center justify-between gap-3 z-20">
      {/* Left: tool title (Mint logo links home) */}
      <div className="flex items-center gap-3 min-w-0">
        <MintHome />
        <h1 className="text-[14px] text-white tracking-[-0.02em] font-normal whitespace-nowrap">
          GLB → Code
        </h1>
      </div>

      {/* Center: Active filename pill + Upload .GLB + Load Demo Model */}
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="hidden md:flex items-center gap-1.5 h-8 rounded-full bg-field border border-line-control px-3 max-w-[260px]"
          title={parsedScene?.fileName ?? 'No model loaded'}
        >
          <FileBox className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.5} />
          <span className="font-mono text-[12px] text-light truncate">
            {parsedScene?.fileName ?? 'Loading…'}
          </span>
          {parsedScene?.isDemo && (
            <span className="mint-tag text-dim shrink-0">Demo</span>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.gltf"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload GLB file"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn btn-secondary h-8 px-3.5 text-[12px]"
        >
          <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
          <span>Upload .GLB</span>
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          className="mint-chip h-8 px-3"
          title="Load built-in procedural Modern Architect Desk Lamp"
        >
          <LampDesk className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span className="hidden sm:inline">Load demo model</span>
          <span className="sm:hidden">Demo</span>
        </button>
      </div>

      {/* Right: Quick stats summary + Help guide button */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden lg:flex items-center gap-2.5 font-mono text-[11px] text-muted">
          {stats && dims ? (
            <>
              <span title="Total triangle count">
                <span className="text-white">{formatNumber(stats.triangles)}</span> tris
              </span>
              <span className="text-dim">·</span>
              <span title="Named and unnamed meshes">
                <span className="text-white">{stats.meshes}</span> meshes
              </span>
              <span className="text-dim">·</span>
              <span title="Unique PBR materials">
                <span className="text-white">{stats.materials}</span> mats
              </span>
              <span className="text-dim">·</span>
              <span
                className="rounded-full bg-raised border border-line px-2.5 py-0.5 text-light"
                title="True-to-scale bounding dimensions (Width × Height × Depth in meters)"
              >
                {dims.width.toFixed(2)} × {dims.height.toFixed(2)} × {dims.depth.toFixed(2)}m
              </span>
            </>
          ) : (
            <span className="text-dim">Preparing scene…</span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenHelp}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-field border border-line-control text-muted hover:bg-control-hover hover:border-line-hover hover:text-white transition-colors cursor-pointer"
          title="Quick guide"
          aria-label="Open quick guide"
        >
          <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>
      </div>
    </header>
  );
}
