import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react';
import type { DiagnosticItem, DiagnosticSeverity, SceneReport } from '../types/brief';

interface DiagnosticsStripProps {
  report: SceneReport | null;
}

const SEVERITY_STYLES: Record<
  DiagnosticSeverity,
  {
    badge: string;
    label: string;
    icon: typeof AlertTriangle;
  }
> = {
  ok: {
    badge: 'border-ok/35 bg-ok/10 text-ok',
    label: 'OK',
    icon: CheckCircle2,
  },
  info: {
    badge: 'border-info/35 bg-info/10 text-info',
    label: 'INFO',
    icon: Info,
  },
  warn: {
    badge: 'border-warn/35 bg-warn/10 text-warn',
    label: 'WARN',
    icon: AlertTriangle,
  },
  error: {
    badge: 'border-err/40 bg-err/12 text-err',
    label: 'ERR',
    icon: XCircle,
  },
};

export function DiagnosticsStrip({ report }: DiagnosticsStripProps) {
  const diagnostics = report?.diagnostics ?? [];
  const issueCount = diagnostics.filter(
    (d) => d.severity === 'warn' || d.severity === 'error',
  ).length;

  return (
    <section
      aria-label="Auto-Audit Diagnostics"
      className="h-52 shrink-0 border-t border-line bg-panel flex flex-col min-h-0"
    >
      {/* Strip header */}
      <div className="h-8 shrink-0 border-b border-line px-3.5 flex items-center justify-between gap-2 whitespace-nowrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="mono-eyebrow truncate">Auto-Audit Diagnostics</span>
          <span className="font-mono text-[10.5px] text-muted shrink-0">
            ({diagnostics.length === 0 ? '0' : `${issueCount}`})
          </span>
        </div>
        {report && !report.isEmpty && (
          <div className="font-mono text-[10.5px] text-dim flex items-center gap-1.5 shrink-0">
            <span>
              minY{' '}
              <span className={Math.abs(report.minY) > 0.01 ? 'text-warn' : 'text-ok'}>
                {report.minY >= 0 ? '+' : ''}
                {report.minY.toFixed(2)}m
              </span>
            </span>
            <span className="hidden xl:inline">·</span>
            <span className="hidden xl:inline">{report.uniqueMaterialCount} mats</span>
          </div>
        )}
      </div>

      {/* Scrollable diagnostic cards */}
      <div className="flex-1 overflow-y-auto thin-scroll p-2.5 space-y-2">
        {diagnostics.length === 0 ? (
          <div className="corner-card rounded-lg border border-line bg-ink px-3.5 py-3 flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-ok/35 bg-ok/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-ok shrink-0">
              <CheckCircle2 className="h-3 w-3" />
              OK
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-white">No issues detected</p>
              <p className="mt-0.5 text-[11.5px] text-muted leading-4">
                Grounded near Y = 0, centered pivot, semantic mesh naming, and within the selected polygon budget.
              </p>
            </div>
          </div>
        ) : (
          diagnostics.map((item) => <DiagnosticCard key={item.code} item={item} />)
        )}
      </div>
    </section>
  );
}

function DiagnosticCard({ item }: { item: DiagnosticItem }) {
  const style = SEVERITY_STYLES[item.severity];
  const Icon = style.icon;

  return (
    <div className="corner-card rounded-lg border border-line bg-ink hover:bg-raised px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider shrink-0 ${style.badge}`}
          >
            <Icon className="h-3 w-3" />
            {style.label}
          </span>
          <span className="text-[12.5px] font-medium text-white truncate">
            {item.title}
          </span>
        </div>
        <span className="rounded-md border border-line-control bg-field px-1.5 py-0.5 font-mono text-[10.5px] text-light shrink-0">
          {item.reading}
        </span>
      </div>
      <p className="mt-1.5 text-[11.5px] text-muted leading-[1.35]">
        <span className="font-mono text-[10px] uppercase tracking-wider text-dim mr-1.5">
          {item.code}
        </span>
        {item.fixHint}
      </p>
    </div>
  );
}
