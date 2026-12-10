import { ArrowLeft, ArrowRight, Check, SkipForward } from 'lucide-react';
import { PHOTO_STYLES } from '../templates/photoStyles';
import type { PhotoCount, PhotoStyleId } from '../types/photobooth';

interface PhotoStyleSelectorProps {
  selectedStyle: PhotoStyleId;
  photoCount: PhotoCount;
  onSelectStyle: (style: PhotoStyleId) => void;
  onBack: () => void;
  onContinue: () => void;
  onSkip: () => void;
}

function StyleVisualDiagram({ styleId }: { styleId: PhotoStyleId }) {
  if (styleId === 'guided-heart-pose') {
    return (
      <div className="relative flex h-40 w-full items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] p-4">
        {/* 2x2 rectangular grid showing continuous hand-gesture heart across the 4 quadrants */}
        <div className="relative grid h-32 w-36 grid-cols-2 grid-rows-2 gap-0.5 border border-[var(--color-ink)]/35 bg-[var(--color-strip-paper)] p-1">
          {[1, 2, 3, 4].map((num) => (
            <div
              key={num}
              className="relative border border-[var(--color-ink)]/15"
              style={{
                backgroundColor:
                  num <= 2
                    ? 'var(--color-strip-cam-a-1)'
                    : 'var(--color-strip-cam-b-1)',
              }}
            >
              <span className="absolute left-1 top-1 font-mono text-[9px] text-[var(--color-ink)]/70">
                {num}
              </span>
            </div>
          ))}

          {/* Continuous heart gesture line spanning across the 4 rectangular quadrants */}
          <svg
            viewBox="0 0 100 90"
            className="pointer-events-none absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] text-[var(--color-ink)]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M50 78C50 78 14 54 14 29C14 17 23 9 34 9C41 9 47 14 50 20C53 14 59 9 66 9C77 9 86 17 86 29C86 54 50 78 50 78Z"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="4 3"
            />
          </svg>
        </div>
      </div>
    );
  }

  // free-style
  return (
    <div className="relative flex h-40 w-full items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] p-4">
      <div className="relative flex h-32 w-36 items-center justify-center border border-[var(--color-ink)]/35 bg-[var(--color-strip-paper)]">
        <span className="absolute left-2.5 top-2.5 h-3 w-3 border-l border-t border-[var(--color-ink)]/60" />
        <span className="absolute right-2.5 top-2.5 h-3 w-3 border-r border-t border-[var(--color-ink)]/60" />
        <span className="absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-[var(--color-ink)]/60" />
        <span className="absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-[var(--color-ink)]/60" />
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
          Normal Camera
        </span>
      </div>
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
            Optionally enable guided hand-pose overlays for a 4-photo 2×2 heart gesture,
            or skip to capture normally ({photoCount} photos).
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

      <div className="grid gap-5 sm:grid-cols-2">
        {PHOTO_STYLES.map((style) => {
          const isSelected = selectedStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onSelectStyle(style.id)}
              aria-pressed={isSelected}
              className={`group flex h-full flex-col border text-left transition-all duration-200 ${
                isSelected
                  ? 'border-[var(--color-ink)] bg-[var(--color-surface-subtle)] ring-1 ring-[var(--color-ink)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-ink-muted)]'
              }`}
            >
              <div className="relative w-full">
                <StyleVisualDiagram styleId={style.id} />
                {isSelected && (
                  <span
                    className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]"
                    aria-label="Selected photo style"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-2xl text-[var(--color-ink)]">
                    {style.name}
                  </h2>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                    {style.badge}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                  {style.subtitle}
                </p>
                {style.id === 'guided-heart-pose' && photoCount !== 4 && (
                  <p className="mt-2.5 font-mono text-[11px] text-[var(--color-ink)]">
                    Selecting this sets capture count to 4 photos each.
                  </p>
                )}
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
