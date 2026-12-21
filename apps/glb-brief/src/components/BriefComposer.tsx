import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileJson2,
  FileText,
  Palette,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  BriefOptions,
  DetailLevel,
  GeneratedBrief,
  OutputFormat,
  PolyBudget,
  TargetPipeline,
} from '../types/brief';

interface BriefComposerProps {
  options: BriefOptions;
  brief: GeneratedBrief;
  onChangeOptions: (patch: Partial<BriefOptions>) => void;
}

const FORMAT_TABS: {
  id: OutputFormat;
  label: string;
  icon: typeof FileText;
}[] = [
  { id: 'agents', label: 'AGENTS.md', icon: FileText },
  { id: 'cursor', label: 'Cursor / Claude', icon: Sparkles },
  { id: 'revision', label: 'Revision Prompt', icon: Wrench },
  { id: 'json', label: 'JSON Manifest', icon: FileJson2 },
];

const DETAIL_OPTIONS: { id: DetailLevel; label: string; hint: string }[] = [
  { id: 'ultra-lean', label: 'Ultra-Lean', hint: '~150–300 tok' },
  { id: 'standard', label: 'Standard', hint: '~400–800 tok' },
  { id: 'full-audit', label: 'Full Audit', hint: 'Every node' },
];

const PIPELINE_OPTIONS: { id: TargetPipeline; label: string }[] = [
  { id: 'three-r3f', label: 'Three.js / R3F' },
  { id: 'game-engine', label: 'Game Engine' },
  { id: 'robotics-urdf', label: 'Robotics / URDF' },
  { id: 'ar-3d-print', label: 'AR / 3D Print' },
];

const BUDGET_OPTIONS: { value: PolyBudget; label: string }[] = [
  { value: 15000, label: 'Web/Mobile (15k)' },
  { value: 50000, label: 'Game (50k)' },
  { value: 100000, label: 'Hero (100k)' },
];

export function BriefComposer({
  options,
  brief,
  onChangeOptions,
}: BriefComposerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [brief.content]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(brief.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for non-secure clipboard contexts
      const area = document.createElement('textarea');
      area.value = brief.content;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const mime =
      options.format === 'json'
        ? 'application/json;charset=utf-8'
        : options.format === 'revision'
          ? 'text/plain;charset=utf-8'
          : 'text/markdown;charset=utf-8';
    const blob = new Blob([brief.content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = brief.suggestedFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const lines = brief.content.split('\n');

  return (
    <section
      aria-label="Brief Composer & Preview"
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-ink"
    >
      {/* Control Bar 1 — Output Format Tabs */}
      <div className="shrink-0 border-b border-line bg-panel px-3.5 py-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="seg max-w-full overflow-x-auto" role="tablist" aria-label="Output format">
          {FORMAT_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = options.format === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                onClick={() => onChangeOptions({ format: tab.id })}
                className="seg-item font-medium"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden xl:flex font-mono text-[11px] text-dim items-center gap-1.5 shrink-0">
          <FileCode2 className="h-3.5 w-3.5" />
          {brief.suggestedFilename}
        </span>
      </div>

      {/* Control Bar 2 — Tuning Options */}
      <div className="shrink-0 border-b border-line bg-ink px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* Detail Level */}
        <div className="flex items-center gap-2">
          <span className="mono-eyebrow">Detail</span>
          <div className="seg">
            {DETAIL_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-active={options.detailLevel === opt.id}
                title={opt.hint}
                onClick={() => onChangeOptions({ detailLevel: opt.id })}
                className="seg-item"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Target Pipeline */}
        <label className="flex items-center gap-2">
          <span className="mono-eyebrow">Pipeline</span>
          <span className="relative inline-flex items-center">
            <select
              value={options.pipeline}
              onChange={(e) =>
                onChangeOptions({ pipeline: e.target.value as TargetPipeline })
              }
              className="mint-select h-7 rounded-full border border-line-control bg-field pl-2.5 pr-7 text-[12px] text-light outline-none hover:border-[#363636] focus:border-dim cursor-pointer"
            >
              {PIPELINE_OPTIONS.map((p) => (
                <option key={p.id} value={p.id} className="bg-panel text-white">
                  {p.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-dim" />
          </span>
        </label>

        {/* Poly Budget */}
        <label className="flex items-center gap-2">
          <span className="mono-eyebrow">Budget</span>
          <span className="relative inline-flex items-center">
            <select
              value={options.polyBudget}
              onChange={(e) =>
                onChangeOptions({
                  polyBudget: Number(e.target.value) as PolyBudget,
                })
              }
              className="mint-select h-7 rounded-full border border-line-control bg-field pl-2.5 pr-7 text-[12px] text-light outline-none hover:border-[#363636] focus:border-dim cursor-pointer"
            >
              {BUDGET_OPTIONS.map((b) => (
                <option key={b.value} value={b.value} className="bg-panel text-white">
                  {b.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-dim" />
          </span>
        </label>

        {/* Optional Toggles */}
        <div className="flex items-center gap-1.5 ml-auto">
          <ToggleChip
            icon={<Palette className="h-3 w-3" />}
            label="Material Values"
            checked={options.includeMaterialValues}
            onToggle={() =>
              onChangeOptions({
                includeMaterialValues: !options.includeMaterialValues,
              })
            }
          />
          <ToggleChip
            icon={<Code2 className="h-3 w-3" />}
            label="Code Snippet"
            checked={options.includeCodeSnippet}
            onToggle={() =>
              onChangeOptions({
                includeCodeSnippet: !options.includeCodeSnippet,
              })
            }
          />
        </div>
      </div>

      {/* Preview Area (Monospace with crisp line numbers) */}
      <div className="flex-1 min-h-0 overflow-auto thin-scroll bg-[#090909]">
        <pre className="m-0 py-4 px-2 font-mono text-[12.5px] leading-[1.6] text-light">
          <code>
            {lines.map((line, index) => (
              <div
                key={index}
                className="flex hover:bg-raised/70 px-2 rounded-xs"
              >
                <span className="w-9 shrink-0 select-none pr-3 text-right text-[11px] text-dim/75">
                  {index + 1}
                </span>
                <span className="whitespace-pre-wrap break-words flex-1 min-w-0">
                  {renderStyledLine(line, options.format)}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>

      {/* Sticky Footer Action Bar */}
      <footer className="h-12 shrink-0 border-t border-line bg-panel px-3.5 flex items-center justify-between gap-2 whitespace-nowrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center rounded-full border border-line-control bg-field px-2.5 py-0.5 font-mono text-[11px] text-white shrink-0">
            ~{brief.approxTokens.toLocaleString()} tokens
          </span>
          <span className="font-mono text-[11px] text-dim hidden xl:inline">
            {brief.charCount.toLocaleString()} chars · {lines.length} lines
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            className="btn-secondary h-8 px-3 text-xs whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Download {brief.suggestedFilename}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className={`btn-primary h-8 px-3.5 text-xs min-w-[100px] whitespace-nowrap ${
              copied ? '!bg-ok !text-black' : ''
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" />
                <span>Copy Brief</span>
              </>
            )}
          </button>
        </div>
      </footer>
    </section>
  );
}

interface ToggleChipProps {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onToggle: () => void;
}

function ToggleChip({ icon, label, checked, onToggle }: ToggleChipProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 h-7 rounded-full border px-2.5 text-[11.5px] transition-colors cursor-pointer whitespace-nowrap ${
        checked
          ? 'border-ok/45 bg-ok/10 text-ok'
          : 'border-line-control bg-field text-muted hover:border-[#363636] hover:text-light'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

/**
 * Lightweight monochrome + semantic line styling for readability without heavy syntax highlighters.
 */
function renderStyledLine(line: string, format: OutputFormat): React.ReactNode {
  if (format === 'json') {
    const keyMatch = line.match(/^(\s*)"([^"]+)":(.*)$/);
    if (keyMatch) {
      return (
        <>
          <span>{keyMatch[1]}</span>
          <span className="text-white">&quot;{keyMatch[2]}&quot;</span>
          <span className="text-dim">:</span>
          <span className="text-muted">{keyMatch[3]}</span>
        </>
      );
    }
    return <span className="text-muted">{line || ' '}</span>;
  }

  if (line.startsWith('#')) {
    return <span className="text-white font-semibold">{line}</span>;
  }
  if (line.startsWith('---')) {
    return <span className="text-dim">{line}</span>;
  }
  if (line.startsWith('|')) {
    return <span className="text-light">{line}</span>;
  }
  if (line.startsWith('```')) {
    return <span className="text-dim">{line}</span>;
  }
  if (line.includes('[WARN]') || line.includes('FLOOR_OFFSET') || line.includes('OFF_CENTER_PIVOT') || line.includes('UNNAMED_MESHES') || line.includes('HIGH_POLY_BUDGET') || line.includes('SCALE_ANOMALY') || line.includes('SINGLE_MESH_RISK')) {
    return <span className="text-[#f5c87a]">{line}</span>;
  }
  if (line.includes('[ERROR]') || line.includes('EMPTY_SCENE') || line.includes('CRITICAL ISSUE')) {
    return <span className="text-err">{line}</span>;
  }
  if (line.includes('`OK`') || line.includes('AUDIT RESULT: Clean')) {
    return <span className="text-ok">{line}</span>;
  }
  return line || ' ';
}
