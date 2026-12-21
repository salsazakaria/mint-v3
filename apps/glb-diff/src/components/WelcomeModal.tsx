import { useEffect, useRef } from 'react'
import { ChevronRight, Upload, X } from 'lucide-react'
import { MintLogoMark } from './MintLogo'

interface WelcomeModalProps {
  open: boolean
  onClose: () => void
  onUploadFiles: (files: File[]) => void
}

const STEPS = [
  {
    num: '01',
    title: 'Drop or upload two .glb files',
    description:
      'Inspect your own models locally side by side with synced orbit cameras, or start with the built-in demo pair.',
  },
  {
    num: '02',
    title: 'Reveal topology, scale & parts',
    description:
      'Switch between PBR, Clay, Normals, and Wireframe, toggle True Scale (1:1) vs. Normalized Fit, and compare exact mesh stats.',
  },
  {
    num: '03',
    title: 'Export a 1600×900 PNG card',
    description:
      'Rename either model label inline and download a branded side-by-side comparison card in one click.',
  },
] as const

export function WelcomeModal({
  open,
  onClose,
  onUploadFiles,
}: WelcomeModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!open) return
    cardRef.current?.focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length > 0) {
      onUploadFiles(files)
      onClose()
    }
  }

  return (
    <div
      className="mint-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="mint-modal-card relative w-full max-w-[440px] rounded-[14px] border border-line-strong bg-panel px-7 pb-7 pt-7 shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.92)] outline-none sm:px-8 sm:pb-8 sm:pt-8"
      >
        {/* Top-right subtle close icon */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close welcome guide"
          className="absolute right-5 top-5 inline-grid size-7 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-control hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>

        {/* Top-left 48px Mint logo mark tile */}
        <div className="inline-block rounded-[12px] shadow-[0_12px_32px_-12px_rgba(242,65,46,0.7)]">
          <MintLogoMark size={48} />
        </div>

        {/* Title + concise subtitle */}
        <h2
          id="welcome-modal-title"
          className="mt-6 text-[28px] font-normal leading-[1.15] tracking-[-0.04em] text-white"
        >
          GLB Comparator &amp; Diff
        </h2>
        <p className="mt-2.5 text-[15px] leading-[1.55] text-muted">
          Compare two 3D models side by side, reveal mesh topology, and export
          comparison cards straight from your browser.
        </p>

        {/* 3 numbered hairline rows */}
        <ol className="mt-6 divide-y divide-line border-t border-line">
          {STEPS.map((step) => (
            <li key={step.num} className="flex items-start gap-4 py-4">
              <span
                className="mt-0.5 shrink-0 font-mono text-[12px] leading-5 tracking-[0.04em] text-dim"
                style={{ fontVariantNumeric: 'slashed-zero tabular-nums' }}
              >
                {step.num}
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-medium leading-5 text-white">
                  {step.title}
                </p>
                <p className="mt-1 text-[13px] leading-[1.5] text-muted">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* Full-width stacked primary & secondary pill buttons */}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary h-11 w-full text-[14px]"
          >
            <span>Start inspecting</span>
            <ChevronRight className="size-4" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn btn-secondary h-11 w-full text-[14px]"
          >
            <Upload className="size-4" strokeWidth={1.7} />
            <span>Upload .GLB</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        {/* Centered subtle keyboard hint */}
        <p className="mt-5 text-center text-[12px] text-dim">
          Press Esc to close · reopen anytime from the ? button
        </p>
      </div>
    </div>
  )
}
