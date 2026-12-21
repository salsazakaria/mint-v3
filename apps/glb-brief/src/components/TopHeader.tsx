import { useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileBox,
  HelpCircle,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import type { SceneReport } from '../types/brief';
import { formatBytes } from '../utils/threeHelpers';
import { MintHome } from './MintHome';

interface TopHeaderProps {
  report: SceneReport | null;
  approxTokens: number;
  onUploadFile: (file: File) => void;
  onLoadDemo: () => void;
  onOpenHelp: () => void;
  isLoading: boolean;
}

export function TopHeader({
  report,
  approxTokens,
  onUploadFile,
  onLoadDemo,
  onOpenHelp,
  isLoading,
}: TopHeaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const errorCount =
    report?.diagnostics.filter((d) => d.severity === 'error').length ?? 0;
  const warnCount =
    report?.diagnostics.filter((d) => d.severity === 'warn').length ?? 0;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <header className="h-12 shrink-0 border-b border-line nav-blur px-3.5 flex items-center justify-between gap-3 z-20">
      {/* Left: Official Mint 28px red tile + pixel mark + pixel wordmark + GLB → Brief */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <MintHome />
          <h1 className="text-[14.5px] font-normal tracking-[-0.02em] text-white whitespace-nowrap">
            GLB <span className="text-muted">→</span> Brief
          </h1>
        </div>
      </div>

      {/* Center: Active filename pill (lg+) + Upload .GLB + Load Demo Model */}
      <div className="flex items-center gap-2 min-w-0">
        {report && (
          <div
            className="hidden lg:flex items-center gap-1.5 rounded-full border border-line-control bg-panel px-2.5 py-1 text-xs text-light max-w-[230px]"
            title={`${report.fileName} (${formatBytes(report.fileSizeBytes)})`}
          >
            <FileBox className="h-3.5 w-3.5 text-muted shrink-0" />
            <span className="truncate font-mono text-[11.5px]">{report.fileName}</span>
            <span className="text-dim font-mono text-[10.5px] shrink-0">
              {formatBytes(report.fileSizeBytes)}
            </span>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".glb,model/gltf-binary"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload .GLB file"
        />

        <button
          type="button"
          disabled={isLoading}
          onClick={() => inputRef.current?.click()}
          className="btn-primary h-7.5 px-3 text-xs shrink-0 disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload .GLB</span>
        </button>

        <button
          type="button"
          disabled={isLoading}
          onClick={onLoadDemo}
          className="btn-secondary h-7.5 px-3 text-xs shrink-0 disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5 text-muted" />
          <span className="hidden lg:inline">Load Demo Model</span>
          <span className="lg:hidden">Demo</span>
        </button>
      </div>

      {/* Right: Live diagnostics pill + approximate token readout */}
      <div className="flex items-center gap-2 shrink-0">
        {errorCount > 0 ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-err/35 bg-err/10 px-2.5 py-1 font-mono text-[11px] font-medium text-err">
            <XCircle className="h-3.5 w-3.5" />
            <span title={`${errorCount} ${errorCount === 1 ? 'error' : 'errors'}`}>
              {errorCount}<span className="hidden lg:inline"> {errorCount === 1 ? 'error' : 'errors'}</span>
            </span>
          </div>
        ) : warnCount > 0 ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-warn/35 bg-warn/10 px-2.5 py-1 font-mono text-[11px] font-medium text-warn">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span title={`${warnCount} ${warnCount === 1 ? 'warning' : 'warnings'}`}>
              {warnCount}<span className="hidden lg:inline"> {warnCount === 1 ? 'warning' : 'warnings'}</span>
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-ok/35 bg-ok/10 px-2.5 py-1 font-mono text-[11px] font-medium text-ok">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Clean</span>
          </div>
        )}

        <div
          className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-line-control bg-field px-2.5 py-1 font-mono text-[11px] text-light"
          title="Estimated LLM token count (~chars / 4)"
        >
          <Cpu className="h-3 w-3 text-dim" />
          <span>~{approxTokens.toLocaleString()} tokens</span>
        </div>

        <button
          type="button"
          onClick={onOpenHelp}
          title="About GLB → Brief"
          aria-label="Open welcome guide"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-control bg-control text-muted hover:text-white hover:bg-control-hover hover:border-[#333333] transition-colors cursor-pointer"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
