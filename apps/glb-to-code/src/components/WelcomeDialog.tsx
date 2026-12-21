import { useEffect, useRef } from 'react';
import { ChevronRight, Upload, X } from 'lucide-react';

interface WelcomeDialogProps {
  open: boolean;
  onClose: () => void;
  onUploadFile: (file: File) => void;
}

const CAPABILITIES = [
  {
    step: '01',
    title: 'Drop or upload any .glb file',
    detail: 'Inspect your own models locally with Draco and Meshopt support, or start with the built-in desk lamp.',
  },
  {
    step: '02',
    title: 'Explore parts, materials & scale',
    detail: 'Click meshes in 3D or the scene tree to inspect PBR materials, toggle visibility, and check real-world meters.',
  },
  {
    step: '03',
    title: 'Copy production-ready code',
    detail: 'Export typed React Three Fiber components, Vanilla Three.js loaders, or a JSON node map in one click.',
  },
];

export function WelcomeDialog({
  open,
  onClose,
  onUploadFile,
}: WelcomeDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

    // Focus primary CTA for keyboard accessibility
    primaryBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      onClose();
    }
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-dialog-title"
      className="mint-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-[6px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mint-dialog-card relative w-[min(440px,calc(100vw-32px))] rounded-[12px] bg-panel border border-line-strong px-8 pt-10 pb-8 mint-popover">
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-dim hover:text-white hover:bg-raised transition-colors cursor-pointer"
          aria-label="Close welcome guide"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        {/* 48px Mint logo tile with signature red glow (exact SignInDialog spec) */}
        <div
          className="inline-flex h-12 w-12 items-center justify-center rounded-[12px] bg-mint shadow-mint-tile mb-6"
          aria-hidden="true"
        >
          <svg
            width="22"
            height="18"
            viewBox="0 0 15.2626 12.2101"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M0 9.15757H3.05252V12.2101H0V9.15757ZM0 6.10502H3.05252V9.15757H0V6.10502ZM0 3.05252H3.05252V6.10502H0V3.05252ZM0 0H3.05252V3.05252H0V0ZM3.05252 0H6.10505V3.05252H3.05252V0ZM6.10505 3.05252H9.15754V6.10502H6.10505V3.05252ZM6.10505 6.10502H9.15754V9.15757H6.10505V6.10502ZM6.10505 9.15757H9.15754V12.2101H6.10505V9.15757ZM9.15754 0H12.2101V3.05252H9.15754V0ZM12.2101 3.05252H15.2626V6.10502H12.2101V3.05252ZM12.2101 6.10502H15.2626V9.15757H12.2101V6.10502ZM12.2101 9.15757H15.2626V12.2101H12.2101V9.15757Z"
              fill="#ffffff"
            />
          </svg>
        </div>

        {/* Dialog Title & Intro (exact dialog-title 28px / body 15px tokens) */}
        <h2
          id="welcome-dialog-title"
          className="text-[28px] leading-[1.25] font-normal tracking-[-0.04em] text-white"
        >
          GLB to Code Inspector
        </h2>
        <p className="mt-2 text-[15px] leading-[22px] text-muted">
          Inspect named 3D meshes and copy pre-wired Three.js or R3F code straight from your browser.
        </p>

        {/* Capability rows separated by 1px line hairlines */}
        <ol className="mt-6 border-t border-line divide-y divide-line">
          {CAPABILITIES.map((item) => (
            <li key={item.step} className="py-3.5 flex items-start gap-3.5">
              <span className="mint-eyebrow pt-0.5 shrink-0">{item.step}</span>
              <div className="min-w-0">
                <p className="text-[14px] leading-[20px] text-white">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[13px] leading-[19px] text-muted">
                  {item.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* Actions (exact 44px full-width Mint pills: one primary, one secondary) */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            ref={primaryBtnRef}
            type="button"
            onClick={onClose}
            className="btn btn-primary h-11 w-full px-5 text-[14px]"
          >
            <span>Start inspecting</span>
            <ChevronRight className="btn-chevron w-4 h-4" strokeWidth={1.8} />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload GLB file from welcome dialog"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn btn-secondary h-11 w-full px-5 text-[14px]"
          >
            <Upload className="w-4 h-4" strokeWidth={1.6} />
            <span>Upload .GLB</span>
          </button>
        </div>

        {/* Fine print */}
        <p className="mt-5 text-center text-[12px] leading-[16px] text-dim">
          Press Esc to close · reopen anytime from the ? button
        </p>
      </div>
    </div>
  );
}
