import { ArrowLeft, ArrowRight, Check, SkipForward } from 'lucide-react';
import { getHeartLayout, isHeartGuideAvailable } from '../templates/heartLayout';
import { getAvailablePhotoStyles } from '../templates/photoStyles';
import type { PhotoCount, PhotoStyleId } from '../types/photobooth';

interface PhotoStyleSelectorProps {
  selectedStyle: PhotoStyleId;
  photoCount: PhotoCount;
  onSelectStyle: (style: PhotoStyleId) => void;
  onBack: () => void;
  onContinue: () => void;
  onSkip: () => void;
}

function StyleVisualDiagram({
  styleId,
  photoCount,
}: {
  styleId: PhotoStyleId;
  photoCount: PhotoCount;
}) {
  const heartLayout = getHeartLayout(photoCount);

  if (styleId === 'together-heart') {
    return (
      <div className="relative flex h-48 w-full items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] p-5 sm:h-full sm:border-b-0 sm:border-r">
        <div
          className="relative grid h-36 w-36 grid-cols-2 gap-0.5 border border-[var(--color-ink)]/35 bg-[var(--color-strip-paper)] p-1"
          style={{
            gridTemplateRows: `repeat(${heartLayout.rows}, minmax(0, 1fr))`,
          }}
        >
          {heartLayout.slots.map((slot) => (
            <div
              key={slot.slotIndex}
              className="relative border border-[var(--color-ink)]/15"
              style={{
                backgroundColor:
                  slot.role === 'creator'
                    ? 'var(--color-strip-cam-a-1)'
                    : 'var(--color-strip-cam-b-1)',
              }}
            >
              <span className="absolute left-1 top-0.5 font-mono text-[8px] leading-none text-[var(--color-ink)]/75">
                {slot.shortLabel}
              </span>
            </div>
          ))}

          {/* Continuous heart gesture line spanning across all 4 or 6 slots */}
          <svg
            viewBox="0 0 100 90"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] text-[var(--color-ink)]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M50 80C50 80 14 55 14 29C14 16 23 8 34 8C41 8 47 13 50 20C53 13 59 8 66 8C77 8 86 16 86 29C86 55 50 80 50 80Z"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="4 3"
            />
          </svg>
        </div>
        <span className="absolute bottom-2.5 right-3 rounded bg-[var(--color-surface)]/90 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--color-ink-muted)]">
          {heartLayout.totalFrames} Frames
        </span>
      </div>
    );
  }

  // free-style
  return (
    <div className="relative flex h-48 w-full items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] p-5 sm:h-full sm:border-b-0 sm:border-r">
      <div className="relative flex h-32 w-36 items-center justify-center border border-[var(--color-ink)]/35 bg-[var(--color-strip-paper)]">
        <span className="absolute left-2.5 top-2.5 h-3 w-3 border-l border-t border-[var(--color-ink)]/60" />
        <span className="absolute right-2.5 top-2.5 h-3 w-3 border-r border-t border-[var(--color-ink)]/60" />
        <span className="absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-[var(--color-ink)]/60" />
        <span className="absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-[var(--color-ink)]/60" />
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
          Normal Camera
        </span>
      </div>
      <span className="absolute bottom-2.5 right-3 rounded bg-[var(--color-surface)]/90 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--color-ink-muted)]">
        {photoCount * 2} Frames
      </span>
    </div>
  );
}

export function PhotoStyleSelector({
  selectedStyle,
  photoCount,
  onSelectStyle,
  onBack,
  onContinue,
  onSkip,
}: PhotoStyleSelectorProps) {
  const availableStyles = getAvailablePhotoStyles(photoCount);
  const heartAvailable = isHeartGuideAvailable(photoCount);
  // For 2 or 3 photos, spotlight only "Together We Make a Heart" (Skip Style handles normal capture)
  const displayedStyles = heartAvailable
    ? availableStyles.filter((s) => s.id === 'together-heart')
    : availableStyles;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            Step 2 · Optional
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[var(--color-ink)] sm:text-4xl">
            Choose Your Photo Style
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-[var(--color-ink-muted)]">
            {heartAvailable
              ? `Optionally enable the collaborative heart pose guide for your ${photoCount}-photo session (${photoCount * 2} frames combined), or skip to capture normally.`
              : `Your 4-photo session (8 frames combined) uses standard full-frame capture with all Polaroid, strip, and landscape templates.`}
          </p>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
        >
          <SkipForward className="h-3.5 w-3.5" />
          <span>Skip Style</span>
        </button>
      </div>

      {/* Centered, full-width feature card */}
      <div className="mx-auto w-full">
        {displayedStyles.map((style) => {
          const isSelected = selectedStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() =>
                onSelectStyle(
                  style.id === 'together-heart' && isSelected
                    ? 'free-style'
                    : style.id
                )
              }
              aria-pressed={isSelected}
              className={`group grid w-full border text-left transition-all duration-200 sm:grid-cols-[240px_1fr] ${
                isSelected
                  ? 'border-[var(--color-ink)] bg-[var(--color-surface-subtle)] ring-1 ring-[var(--color-ink)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-ink-muted)]'
              }`}
            >
              <div className="relative w-full">
                <StyleVisualDiagram styleId={style.id} photoCount={photoCount} />
                {isSelected && (
                  <span
                    className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]"
                    aria-label="Selected photo style"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-6 sm:p-7">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif text-2xl leading-snug text-[var(--color-ink)] sm:text-3xl">
                      {style.name}
                    </h2>
                    <span className="shrink-0 rounded-full border border-[var(--color-hairline)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                      {style.badge}
                    </span>
                  </div>
                  <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--color-ink-muted)]">
                    {style.subtitle}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-hairline)] pt-4">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                    {photoCount * 2} Frames · {photoCount} Photos Each
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[var(--color-ink)]">
                    {isSelected ? 'Selected' : 'Click to select'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-hairline)] pt-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <button
          type="button"
          onClick={onContinue}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-7 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
        >
          <span>Continue to Camera</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
