import { useEffect } from 'react';
import { ChevronRight, Upload, X } from 'lucide-react';
import { MintLogo } from './MintLogo';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadClick: () => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Drop or upload any .glb file',
    description:
      'Load your own 3D models locally with zero uploads, or start with the built-in Aegis Core.',
  },
  {
    num: '02',
    title: 'Style frames, foil & stats',
    description:
      'Customize 6 rarity frames including Lenticular prism, 5 dark backdrops, foil sheen, and auto-filled GLB stats.',
  },
  {
    num: '03',
    title: 'Export PNG, WebM, or Holo HTML',
    description:
      'Download a crisp 1000 × 1400 PNG card, a 3.5s looping WebM tilt video, or a single-file offline Holo HTML card.',
  },
] as const;

export function WelcomeModal({
  isOpen,
  onClose,
  onUploadClick,
}: WelcomeModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[460px] rounded-[14px] border border-line-strong bg-panel p-7 shadow-2xl sm:p-8">
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close welcome dialog"
          className="absolute top-5 right-5 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-control-hover hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Mint Logo Tile (48px / 12px radius per Mint v3 dialog spec) */}
        <div className="relative inline-flex">
          <div
            className="pointer-events-none absolute inset-0 rounded-[12px] bg-mint/35 blur-xl"
            aria-hidden="true"
          />
          <div className="relative">
            <MintLogo size={48} />
          </div>
        </div>

        {/* Title & Lead */}
        <h2
          id="welcome-modal-title"
          className="mt-6 text-[28px] font-normal leading-[1.2] tracking-[-0.04em] text-white"
        >
          GLB Card
        </h2>
        <p className="mt-2 text-[14.5px] leading-[1.55] text-muted">
          Frame any 3D .glb model inside an interactive 5:7 holographic
          collectible card straight from your browser.
        </p>

        {/* Numbered feature list */}
        <ol className="mt-6 divide-y divide-line border-t border-line">
          {STEPS.map((step) => (
            <li key={step.num} className="flex items-start gap-4 py-4">
              <span className="mt-0.5 shrink-0 font-mono text-xs text-dim">
                {step.num}
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-medium leading-snug text-white">
                  {step.title}
                </p>
                <p className="mt-1 text-[13px] leading-[1.5] text-muted">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* Stacked full-width Mint v3 pill CTAs */}
        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary h-11 w-full text-[14px]"
          >
            <span>Start creating</span>
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onUploadClick();
            }}
            className="btn btn-secondary h-11 w-full text-[14px]"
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
