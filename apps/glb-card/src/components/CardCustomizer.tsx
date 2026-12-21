import { Sparkles } from 'lucide-react';
import type { BackdropId, CardState, RarityId } from '../types/card';
import {
  BACKDROP_ORDER,
  BACKDROP_PRESETS,
  RARITY_ORDER,
  RARITY_PRESETS,
} from '../utils/cardPresets';

interface CardCustomizerProps {
  state: CardState;
  onChange: (patch: Partial<CardState>) => void;
  onSelectRarity: (rarity: RarityId) => void;
  onSelectBackdrop: (backdrop: BackdropId) => void;
  onUpdateStat: (index: 0 | 1 | 2, field: 'label' | 'value', value: string) => void;
  onAutoFillStats: () => void;
}

export function CardCustomizer({
  state,
  onChange,
  onSelectRarity,
  onSelectBackdrop,
  onUpdateStat,
  onAutoFillStats,
}: CardCustomizerProps) {
  return (
    <aside
      className="custom-scroll flex h-full w-[320px] xl:w-[380px] shrink-0 flex-col overflow-y-auto border-l border-line bg-panel"
      aria-label="Card Customizer"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div>
          <p className="font-mono text-[11px] tracking-[0.12em] uppercase text-dim">
            Card Customizer
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Frame, foil optics, metadata, and asset stats
          </p>
        </div>
      </div>

      <div className="flex flex-col divide-y divide-line">
        {/* 1. Rarity & Frame Presets */}
        <section className="px-5 py-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="font-mono text-[11px] tracking-[0.12em] uppercase text-dim">
              Rarity &amp; Frame
            </h2>
            <span className="font-mono text-[11px] text-light">
              {RARITY_PRESETS[state.rarity].name}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {RARITY_ORDER.map((id) => {
              const preset = RARITY_PRESETS[id];
              const active = state.rarity === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectRarity(id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-2 text-left transition-colors cursor-pointer xl:gap-2 xl:px-2.5 ${
                    active
                      ? 'border-white bg-raised text-white'
                      : 'border-line-control bg-field text-muted hover:border-line-hover hover:text-white'
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white/25 xl:h-3.5 xl:w-3.5"
                    style={{
                      background: preset.isLenticular
                        ? 'repeating-linear-gradient(90deg, #38bdf8 0px, #a78bfa 2px, #f472b6 4px, #facc15 6px)'
                        : `linear-gradient(135deg, ${preset.borderStops[0]}, ${preset.borderStops[1]}, ${preset.borderStops[3]})`,
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium tracking-[-0.02em]">
                    {preset.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Backdrop Presets */}
        <section className="px-5 py-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="font-mono text-[11px] tracking-[0.12em] uppercase text-dim">
              Backdrop
            </h2>
            <span className="font-mono text-[11px] text-light">
              {BACKDROP_PRESETS[state.backdrop].name}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {BACKDROP_ORDER.map((id) => {
              const preset = BACKDROP_PRESETS[id];
              const active = state.backdrop === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectBackdrop(id)}
                  aria-pressed={active}
                  title={preset.name}
                  className={`group flex flex-col items-center gap-1.5 rounded-lg border p-1 transition-colors cursor-pointer xl:p-1.5 ${
                    active
                      ? 'border-white bg-raised text-white'
                      : 'border-line-control bg-field text-muted hover:border-line-hover hover:text-white'
                  }`}
                >
                  <span
                    className="h-7 w-full rounded-md border border-white/10"
                    style={{ background: preset.previewCss }}
                  />
                  <span className="w-full truncate text-center text-[10px] tracking-[-0.03em]">
                    {preset.name.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Foil & Lighting Sliders */}
        <section className="space-y-3.5 px-5 py-4">
          <h2 className="font-mono text-[11px] tracking-[0.12em] uppercase text-dim">
            Foil &amp; Framing
          </h2>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="slider-foil" className="text-light">
                Foil Intensity
              </label>
              <span className="font-mono text-[11px] text-muted">
                {state.foilIntensity}%
              </span>
            </div>
            <input
              id="slider-foil"
              type="range"
              min={0}
              max={100}
              step={1}
              value={state.foilIntensity}
              onChange={(e) => onChange({ foilIntensity: Number(e.target.value) })}
              className="mint-slider"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="slider-tilt" className="text-light">
                Tilt Strength
              </label>
              <span className="font-mono text-[11px] text-muted">
                {state.tiltStrength}%
              </span>
            </div>
            <input
              id="slider-tilt"
              type="range"
              min={0}
              max={100}
              step={1}
              value={state.tiltStrength}
              onChange={(e) => onChange({ tiltStrength: Number(e.target.value) })}
              className="mint-slider"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="slider-zoom" className="text-light">
                Model Zoom
              </label>
              <span className="font-mono text-[11px] text-muted">
                {state.modelZoom.toFixed(2)}x
              </span>
            </div>
            <input
              id="slider-zoom"
              type="range"
              min={0.6}
              max={1.6}
              step={0.02}
              value={state.modelZoom}
              onChange={(e) => onChange({ modelZoom: Number(e.target.value) })}
              className="mint-slider"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="slider-yoffset" className="text-light">
                Model Y-Offset
              </label>
              <span className="font-mono text-[11px] text-muted">
                {state.modelYOffset >= 0 ? '+' : ''}
                {state.modelYOffset.toFixed(2)}
              </span>
            </div>
            <input
              id="slider-yoffset"
              type="range"
              min={-0.5}
              max={0.5}
              step={0.02}
              value={state.modelYOffset}
              onChange={(e) => onChange({ modelYOffset: Number(e.target.value) })}
              className="mint-slider"
            />
          </div>
        </section>

        {/* 4. Card Text & Metadata */}
        <section className="space-y-3 px-5 py-4">
          <h2 className="font-mono text-[11px] tracking-[0.12em] uppercase text-dim">
            Card Text &amp; Metadata
          </h2>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="input-title" className="text-xs text-light">
                Card Title
              </label>
              <span className="font-mono text-[10px] text-dim">
                {state.title.length}/32
              </span>
            </div>
            <input
              id="input-title"
              type="text"
              maxLength={32}
              value={state.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="Aegis Core"
              className="h-9 w-full rounded-lg border border-line-strong bg-field px-3 text-[13px] text-white placeholder:text-dim focus:border-white focus:bg-control focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="input-subtitle" className="text-xs text-light">
                Subtitle / Tag
              </label>
              <span className="font-mono text-[10px] text-dim">
                {state.subtitle.length}/36
              </span>
            </div>
            <input
              id="input-subtitle"
              type="text"
              maxLength={36}
              value={state.subtitle}
              onChange={(e) => onChange({ subtitle: e.target.value })}
              placeholder="3D Artifact"
              className="h-9 w-full rounded-lg border border-line-strong bg-field px-3 text-[13px] text-white placeholder:text-dim focus:border-white focus:bg-control focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="input-serial" className="text-xs text-light">
                  Serial Number
                </label>
                <span className="font-mono text-[10px] text-dim">
                  {state.serial.length}/16
                </span>
              </div>
              <input
                id="input-serial"
                type="text"
                maxLength={16}
                value={state.serial}
                onChange={(e) => onChange({ serial: e.target.value })}
                placeholder="#001 / 100"
                className="h-9 w-full rounded-lg border border-line-strong bg-field px-3 font-mono text-xs text-white placeholder:text-dim focus:border-white focus:bg-control focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="input-badge" className="text-xs text-light">
                  Badge Label
                </label>
                <span className="font-mono text-[10px] text-dim">
                  {state.badge.length}/20
                </span>
              </div>
              <input
                id="input-badge"
                type="text"
                maxLength={20}
                value={state.badge}
                onChange={(e) => onChange({ badge: e.target.value })}
                placeholder={RARITY_PRESETS[state.rarity].name}
                className="h-9 w-full rounded-lg border border-line-strong bg-field px-3 font-mono text-xs text-white placeholder:text-dim focus:border-white focus:bg-control focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 5. Stat Chips (3 slots + Auto-Fill from GLB) */}
        <section className="space-y-2.5 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] tracking-[0.12em] uppercase text-dim">
              Stat Chips
            </h2>
            <button
              type="button"
              onClick={onAutoFillStats}
              className="btn btn-secondary h-7 px-2.5 text-[11px]"
            >
              <Sparkles className="h-3 w-3" />
              <span>Auto-Fill from GLB</span>
            </button>
          </div>

          <div className="space-y-2">
            {([0, 1, 2] as const).map((idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1.3fr] gap-2">
                <input
                  type="text"
                  maxLength={10}
                  value={state.stats[idx].label}
                  onChange={(e) => onUpdateStat(idx, 'label', e.target.value)}
                  placeholder="LABEL"
                  aria-label={`Stat ${idx + 1} label`}
                  className="h-8 rounded-lg border border-line-strong bg-field px-2.5 font-mono text-[11px] uppercase text-light placeholder:text-dim focus:border-white focus:bg-control focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={14}
                  value={state.stats[idx].value}
                  onChange={(e) => onUpdateStat(idx, 'value', e.target.value)}
                  placeholder="Value"
                  aria-label={`Stat ${idx + 1} value`}
                  className="h-8 rounded-lg border border-line-strong bg-field px-2.5 text-xs font-medium text-white placeholder:text-dim focus:border-white focus:bg-control focus:outline-none"
                />
              </div>
            ))}
          </div>
        </section>

        {/* 6. Branding Toggle */}
        <section className="px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-white">
                Show Mint.gg watermark
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Footer emblem on live card and exports
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.showWatermark}
              aria-label="Show Mint.gg watermark"
              onClick={() => onChange({ showWatermark: !state.showWatermark })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                state.showWatermark
                  ? 'border-white bg-white'
                  : 'border-line-strong bg-raised'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform ${
                  state.showWatermark
                    ? 'translate-x-5.5 bg-black'
                    : 'translate-x-1 bg-muted'
                }`}
              />
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
}
