import { useEffect, useRef } from 'react';
import { ChevronRight, Upload, X } from 'lucide-react';

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onUploadFile: (file: File) => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Drop or upload any .glb file',
    description:
      'Analyze models 100% locally in your browser with zero uploads, or start right away with the built-in Demo_Cabinet.',
  },
  {
    num: '02',
    title: 'Audit bounds, pivot & scale',
    description:
      'Auto-detect floor offsets, off-center pivots, unnamed meshes, and poly-budget warnings alongside a 1.75m human reference.',
  },
  {
    num: '03',
    title: 'Copy agent-ready briefs & fix prompts',
    description:
      'Export AGENTS.md, Cursor / Claude rules, a Mint MCP Revision Prompt, or a strict JSON manifest in one click.',
  },
] as const;

export function WelcomeModal({
  open,
  onClose,
  onUploadFile,
}: WelcomeModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      onClose();
      onUploadFile(file);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card relative w-full max-w-[440px] rounded-[12px] border border-line-strong bg-panel px-7 pt-9 pb-7 sm:px-8 sm:pt-10 sm:pb-8 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)]">
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close welcome dialog"
          className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-md text-dim hover:text-white hover:bg-raised transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Official Mint 48px red logo tile */}
        <div
          className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-mint shadow-[0_12px_32px_-12px_rgba(242,65,46,0.7)]"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 15.2626 12.2101"
            className="h-[19px] w-auto text-white"
            fill="currentColor"
          >
            <path d="M0 9.15757H3.05252V12.2101H0V9.15757ZM0 6.10502H3.05252V9.15757H0V6.10502ZM0 3.05252H3.05252V6.10502H0V3.05252ZM0 0H3.05252V3.05252H0V0ZM3.05252 0H6.10505V3.05252H3.05252V0ZM6.10505 3.05252H9.15754V6.10502H6.10505V3.05252ZM6.10505 6.10502H9.15754V9.15757H6.10505V6.10502ZM6.10505 9.15757H9.15754V12.2101H6.10505V9.15757ZM9.15754 0H12.2101V3.05252H9.15754V0ZM12.2101 3.05252H15.2626V6.10502H12.2101V3.05252ZM12.2101 6.10502H15.2626V9.15757H12.2101V6.10502ZM12.2101 9.15757H15.2626V12.2101H12.2101V9.15757Z" />
          </svg>
        </div>

        {/* Title & subtitle */}
        <h2
          id="welcome-modal-title"
          className="mt-6 text-[28px] leading-[1.15] font-normal tracking-[-0.04em] text-white"
        >
          GLB to Brief Generator
        </h2>
        <p className="mt-2.5 text-[14px] leading-[1.55] text-muted">
          Inspect any 3D model locally and compile token-lean engineering briefs
          and revision prompts straight from your browser.
        </p>

        {/* Numbered feature steps */}
        <div className="mt-6 border-t border-b border-line py-5 space-y-4">
          {STEPS.map((step) => (
            <div key={step.num} className="grid grid-cols-[26px_1fr] gap-3 items-start">
              <span className="font-mono text-[12px] leading-[20px] text-dim pt-[1px]">
                {step.num}
              </span>
              <div>
                <p className="text-[14px] leading-[20px] font-medium text-white tracking-[-0.01em]">
                  {step.title}
                </p>
                <p className="mt-0.5 text-[13px] leading-[1.45] text-muted">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Hidden file input for direct upload CTA */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,model/gltf-binary"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload .GLB file from welcome modal"
        />

        {/* Action buttons */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-primary h-11 w-full text-[14px]"
          >
            <span>Start auditing</span>
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary h-11 w-full text-[14px] font-semibold"
          >
            <Upload className="h-4 w-4" />
            <span>Upload .GLB</span>
          </button>
        </div>

        {/* Footer hint */}
        <p className="mt-5 text-center text-[12px] text-dim">
          Press Esc to close · reopen anytime from the ? button
        </p>
      </div>
    </div>
  );
}
