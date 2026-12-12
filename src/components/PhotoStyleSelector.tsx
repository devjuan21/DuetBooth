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
  continueLabel?: string;
  isSubmitting?: boolean;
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
      <div className="relative flex h-44 w-full items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] p-4">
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

  // free-style: clean Polaroid/strip multi-frame preview matching photoCount * 2
  const rows = Array.from({ length: photoCount }, (_, i) => i);
  return (
    <div className="relative flex h-44 w-full items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] p-4">
      <div className="relative flex h-36 w-36 flex-col justify-between border border-[var(--color-ink)]/35 bg-[var(--color-strip-paper)] p-1.5">
        <div
          className="grid flex-1 grid-cols-2 gap-1"
          style={{ gridTemplateRows: `repeat(${photoCount}, minmax(0, 1fr))` }}
        >
          {rows.map((r) => (
            <div key={r} className="contents">
              <div
                className="border border-[var(--color-ink)]/15"
                style={{ backgroundColor: 'var(--color-strip-cam-a-1)' }}
              />
              <div
                className="border border-[var(--color-ink)]/15"
                style={{ backgroundColor: 'var(--color-strip-cam-b-1)' }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-[var(--color-ink)]/15 pt-1 font-mono text-[7px] uppercase tracking-wider text-[var(--color-ink-muted)]">
          <span>Polaroid</span>
          <span>4×6 / 2×6</span>
        </div>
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
  continueLabel = 'Continue to Camera',
  isSubmitting = false,
}: PhotoStyleSelectorProps) {
  const availableStyles = getAvailablePhotoStyles(photoCount);
  const heartAvailable = isHeartGuideAvailable(photoCount);
  const totalFrames = photoCount * 2;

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
              ? `Choose a collaborative heart guide or flexible free-style capture for your ${photoCount}-photo session (${totalFrames} frames combined).`
              : `Your 4-photo session (${totalFrames} frames combined) uses Free Style with full access to all Polaroid, strip, portrait, and landscape layouts.`}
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

      {/* Equal-width, equal-height selection cards (2 side-by-side for 2/3 photos; single centered for 4 photos) */}
      <div
        className={`grid gap-5 ${
          availableStyles.length === 1
            ? 'mx-auto max-w-md grid-cols-1'
            : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {availableStyles.map((style) => {
          const isSelected = selectedStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onSelectStyle(style.id)}
              aria-pressed={isSelected}
              className={`group flex h-full w-full flex-col border text-left transition-all duration-200 hover:-translate-y-0.5 ${
                isSelected
                  ? 'border-[var(--color-ink)] bg-[var(--color-surface-subtle)] ring-1 ring-[var(--color-ink)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-ink-muted)]'
              }`}
            >
              <div className="relative w-full shrink-0">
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

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-serif text-2xl leading-snug text-[var(--color-ink)]">
                    {style.name}
                  </h2>
                  <span className="shrink-0 rounded-full border border-[var(--color-hairline)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                    {style.badge}
                  </span>
                </div>

                <p className="mt-2.5 min-h-[3.75rem] text-xs leading-relaxed text-[var(--color-ink-muted)] sm:text-sm">
                  {style.subtitle}
                </p>

                <div className="mt-auto flex items-center justify-between border-t border-[var(--color-hairline)] pt-3.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                    {totalFrames} Frames · {photoCount} Photos Each
                  </span>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                    {isSelected ? 'Selected' : 'Select'}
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
          disabled={isSubmitting}
          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] px-5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <button
          type="button"
          onClick={onContinue}
          disabled={isSubmitting}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-7 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <span>{continueLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
