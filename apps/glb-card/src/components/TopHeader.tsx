import type { ChangeEvent, RefObject } from 'react';
import {
  Box,
  Code2,
  Download,
  FileCode2,
  Film,
  HelpCircle,
  Loader2,
  Upload,
} from 'lucide-react';
import { MintHome } from './MintHome';

interface TopHeaderProps {
  filename: string;
  isDemo: boolean;
  isExporting: boolean;
  exportingType: 'png' | 'webm' | 'html' | null;
  webmProgress: number;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onUploadFile: (file: File) => void;
  onLoadDemo: () => void;
  onExportPng: () => void;
  onExportWebm: () => void;
  onExportHtml: () => void;
  onOpenHelp: () => void;
}

export function TopHeader({
  filename,
  isDemo,
  isExporting,
  exportingType,
  webmProgress,
  fileInputRef,
  onUploadFile,
  onLoadDemo,
  onExportPng,
  onExportWebm,
  onExportHtml,
  onOpenHelp,
}: TopHeaderProps) {
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-ink px-4">
      {/* Left: tool title (Mint logo links home) */}
      <div className="flex min-w-0 items-center gap-2.5">
        <MintHome />
        <h1 className="text-[15px] font-normal tracking-[-0.04em] text-white whitespace-nowrap">
          GLB Card
        </h1>
      </div>

      {/* Center: Active Filename Pill + Upload .GLB + Load Demo Model */}
      <div className="flex min-w-0 items-center gap-2">
        <div
          className="hidden lg:flex max-w-[200px] items-center gap-1.5 rounded-full border border-line-control bg-field px-3 py-1 text-xs text-light"
          title={filename}
        >
          <Box className="h-3.5 w-3.5 shrink-0 text-muted" />
          <span className="truncate font-mono text-[11px]">{filename}</span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".glb"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload .GLB file"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isExporting}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload .GLB</span>
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          disabled={isExporting}
          className={`btn btn-secondary h-8 px-3 text-xs ${
            isDemo ? 'text-muted hover:text-white' : 'text-white'
          }`}
          title="Load built-in procedural Demo_Aegis_Core.glb"
          aria-label="Load demo model"
        >
          <FileCode2 className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Load Demo Model</span>
        </button>
      </div>

      {/* Right: Export Quick-Action Button Group + Help (?) */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onExportPng}
          disabled={isExporting}
          className="btn btn-primary h-8 px-3.5 text-xs"
        >
          {exportingType === 'png' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>{exportingType === 'png' ? 'Exporting...' : 'Export PNG'}</span>
        </button>

        <button
          type="button"
          onClick={onExportWebm}
          disabled={isExporting}
          aria-label="Export WebM loop"
          title="Export WebM loop"
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          {exportingType === 'webm' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Film className="h-3.5 w-3.5" />
          )}
          {/* narrow windows: icon only, except while recording */}
          <span className={exportingType === 'webm' ? '' : 'hidden lg:inline'}>
            {exportingType === 'webm'
              ? `Recording ${webmProgress}%...`
              : 'WebM Loop'}
          </span>
        </button>

        <button
          type="button"
          onClick={onExportHtml}
          disabled={isExporting}
          aria-label="Export Holo HTML"
          title="Export Holo HTML"
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          {exportingType === 'html' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Code2 className="h-3.5 w-3.5" />
          )}
          <span className="hidden lg:inline">
            {exportingType === 'html' ? 'Building...' : 'Holo HTML'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="About GLB Card"
          title="About GLB Card"
          className="btn btn-secondary h-8 w-8 p-0 text-muted hover:text-white"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
