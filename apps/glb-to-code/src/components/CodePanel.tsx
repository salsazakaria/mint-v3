import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { generateSceneCode } from '../utils/codeGenerator';
import { highlightLine } from '../utils/syntaxHighlight';
import type { CodeFormat, ParsedScene } from '../types/scene';

interface CodePanelProps {
  parsedScene: ParsedScene | null;
  selectedMeshUuid: string | null;
}

const FORMAT_TABS: { id: CodeFormat; label: string }[] = [
  { id: 'r3f', label: 'R3F (TSX)' },
  { id: 'three', label: 'Vanilla Three.js' },
  { id: 'json', label: 'Node Map (JSON)' },
];

export function CodePanel({ parsedScene, selectedMeshUuid }: CodePanelProps) {
  const [format, setFormat] = useState<CodeFormat>('r3f');
  const [typescript, setTypescript] = useState(true);
  const [shadows, setShadows] = useState(true);
  const [interactive, setInteractive] = useState(false);
  const [copied, setCopied] = useState(false);
  const [panelWidth, setPanelWidth] = useState(420);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const effectiveWidth =
    viewportWidth >= 1280
      ? panelWidth
      : Math.min(panelWidth, Math.max(290, Math.floor(viewportWidth * 0.36)));

  // Sliding segmented toggle refs
  const tabRefs = useRef<Record<CodeFormat, HTMLButtonElement | null>>({
    r3f: null,
    three: null,
    json: null,
  });
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [thumbStyle, setThumbStyle] = useState({ width: 0, left: 0 });

  // Scroll-to-highlighted-line ref
  const firstHighlightedLineRef = useRef<HTMLDivElement | null>(null);

  const generated = useMemo(() => {
    if (!parsedScene) return null;
    return generateSceneCode(parsedScene, {
      format,
      typescript,
      shadows,
      interactive,
      selectedMeshUuid,
    });
  }, [parsedScene, format, typescript, shadows, interactive, selectedMeshUuid]);

  const codeLines = useMemo(() => {
    if (!generated) return [];
    return generated.code.split('\n');
  }, [generated]);

  const activeRange = useMemo(() => {
    if (!generated || !selectedMeshUuid) return null;
    return generated.meshLineRanges[selectedMeshUuid] ?? null;
  }, [generated, selectedMeshUuid]);

  // Measure segmented toggle thumb position cleanly
  useLayoutEffect(() => {
    const updateThumb = () => {
      const btn = tabRefs.current[format];
      const track = trackRef.current;
      if (!btn || !track) return;
      const trackRect = track.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setThumbStyle({
        width: btnRect.width,
        left: btnRect.left - trackRect.left,
      });
    };
    updateThumb();
    window.addEventListener('resize', updateThumb);
    return () => window.removeEventListener('resize', updateThumb);
  }, [format, effectiveWidth]);

  // Scroll to selected mesh snippet when selection changes
  useEffect(() => {
    if (activeRange && firstHighlightedLineRef.current) {
      firstHighlightedLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [selectedMeshUuid, format, activeRange]);

  const handleCopy = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = generated.code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    if (!generated || !parsedScene) return;
    const baseName = parsedScene.fileName.replace(/\.(glb|gltf)$/i, '');
    const suffix = format === 'json' ? '-nodemap' : format === 'three' ? '-loader' : '';
    const fileName = `${baseName}${suffix}${generated.extension}`;
    const blob = new Blob([generated.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Drag resize handle on left edge
  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panelWidth;

    const onMove = (moveEvent: PointerEvent) => {
      const delta = startX - moveEvent.clientX;
      const next = Math.min(680, Math.max(340, startWidth + delta));
      setPanelWidth(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
    };

    document.body.style.cursor = 'col-resize';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const isJson = format === 'json';

  return (
    <aside
      style={{ width: `${effectiveWidth}px` }}
      className="relative shrink-0 h-full bg-panel border-l border-line flex flex-col overflow-hidden"
    >
      {/* Subtle 4px left-edge resize handle */}
      <div
        onPointerDown={handleResizeStart}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize code panel"
        className="absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-col-resize z-20 hover:bg-line-hover/60 transition-colors"
      />

      {/* Panel Header: Tabs + Config Toggles */}
      <div className="px-3.5 pt-3 pb-3 border-b border-line space-y-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <span className="mint-eyebrow">Live code generator</span>
          {generated && (
            <span className="font-mono text-[11px] text-dim">
              {codeLines.length} lines · {generated.extension}
            </span>
          )}
        </div>

        {/* Mint Segmented Toggle */}
        <div
          ref={trackRef}
          role="tablist"
          aria-label="Output code format"
          className="seg-track w-full grid grid-cols-3"
        >
          <span
            className="seg-thumb"
            style={{
              width: `${thumbStyle.width}px`,
              transform: `translateX(${thumbStyle.left}px)`,
            }}
            aria-hidden="true"
          />
          {FORMAT_TABS.map((tab) => {
            const label =
              tab.id === 'r3f' && !typescript ? 'R3F (JSX)' : tab.label;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={format === tab.id}
                onClick={() => setFormat(tab.id)}
                className="seg-btn !text-[11px] xl:!text-[12px] truncate"
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Compact Configuration Toggles */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={isJson}
            onClick={() => setTypescript((v) => !v)}
            data-active={!isJson && typescript}
            aria-pressed={!isJson && typescript}
            className={`mint-chip h-7 px-2.5 ${
              isJson ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <span>TypeScript</span>
          </button>

          <button
            type="button"
            disabled={isJson}
            onClick={() => setShadows((v) => !v)}
            data-active={!isJson && shadows}
            aria-pressed={!isJson && shadows}
            className={`mint-chip h-7 px-2.5 ${
              isJson ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <span>Shadows</span>
          </button>

          <button
            type="button"
            disabled={isJson}
            onClick={() => setInteractive((v) => !v)}
            data-active={!isJson && interactive}
            aria-pressed={!isJson && interactive}
            className={`mint-chip h-7 px-2.5 ${
              isJson ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'
            }`}
            title="Add pointer hover and click boilerplate for the selected mesh or all named meshes"
          >
            <span>Interactive</span>
          </button>
        </div>
      </div>

      {/* Scrollable Code Preview with Line Numbers */}
      <div className="flex-1 min-h-0 overflow-auto bg-ink font-mono text-[12px] leading-[19px]">
        {generated ? (
          <div className="py-3 min-w-max">
            {codeLines.map((line, idx) => {
              const lineNum = idx + 1;
              const isHighlighted =
                activeRange !== null &&
                lineNum >= activeRange.startLine &&
                lineNum <= activeRange.endLine;
              const isFirstHighlighted =
                activeRange !== null && lineNum === activeRange.startLine;
              const tokens = highlightLine(line, generated.language);

              return (
                <div
                  key={lineNum}
                  ref={isFirstHighlighted ? firstHighlightedLineRef : undefined}
                  className={`flex pr-4 transition-colors duration-150 ${
                    isHighlighted
                      ? 'bg-control-strong/90 border-l-2 border-white'
                      : 'border-l-2 border-transparent hover:bg-raised/60'
                  }`}
                >
                  <span
                    className={`w-10 shrink-0 pr-3 text-right select-none ${
                      isHighlighted ? 'text-light' : 'text-dim'
                    }`}
                  >
                    {lineNum}
                  </span>
                  <span className="whitespace-pre">
                    {tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={tok.className}>
                        {tok.text}
                      </span>
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 text-center text-[12px] text-dim">
            Generating code…
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="shrink-0 border-t border-line bg-panel px-3.5 py-3 flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          disabled={!generated}
          className="btn btn-primary h-9 flex-1 px-4"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Copy code</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!generated}
          className="btn btn-secondary h-9 px-4"
        >
          <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
          <span>Download {generated?.extension ?? ''}</span>
        </button>
      </div>
    </aside>
  );
}
