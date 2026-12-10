import { useState } from 'react';
import { Check, Eye } from 'lucide-react';
import {
  getCompatibleLayouts,
  isLayoutCompatibleWithTotalPhotos,
  LAYOUT_CATEGORIES,
  PHOTO_LAYOUTS,
} from '../templates/photoLayouts';
import type {
  CornerRadius,
  LayoutCategory,
  LayoutId,
  PhotoStyleId,
} from '../types/photobooth';
import { LayoutThumbnail } from './LayoutThumbnail';

interface LayoutGalleryProps {
  totalPhotos: number;
  selectedLayoutId?: LayoutId;
  photoStyle?: PhotoStyleId;
  cornerRadius?: CornerRadius;
  onSelectLayout: (layoutId: LayoutId | undefined) => void;
}

export function LayoutGallery({
  totalPhotos,
  selectedLayoutId,
  photoStyle = 'free-style',
  cornerRadius = 'none',
  onSelectLayout,
}: LayoutGalleryProps) {
  const [activeCategory, setActiveCategory] = useState<LayoutCategory | 'all'>('all');
  const [showAllPresets, setShowAllPresets] = useState(false);

  const isHeartStyle =
    photoStyle === 'together-heart' || photoStyle === 'guided-heart-pose';

  const compatibleLayouts = getCompatibleLayouts(totalPhotos);
  const baseList = showAllPresets ? PHOTO_LAYOUTS : compatibleLayouts;
  const visibleLayouts =
    activeCategory === 'all'
      ? baseList
      : baseList.filter((l) => l.category === activeCategory);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--color-ink-muted)]">
          Photo Layout ({totalPhotos} photos in session)
        </span>
        <button
          type="button"
          onClick={() => setShowAllPresets((prev) => !prev)}
          className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-ink-muted)] underline-offset-2 hover:text-[var(--color-ink)] hover:underline"
        >
          <Eye className="h-3 w-3" />
          <span>
            {showAllPresets
              ? `Compatible Only (${compatibleLayouts.length})`
              : `All Presets (${PHOTO_LAYOUTS.length})`}
          </span>
        </button>
      </div>

      {/* Always-visible Category Tabs: Vertical Strips | Landscape Layouts | Portrait Layouts */}
      <div
        className="flex flex-wrap gap-1.5"
        role="tablist"
        aria-label="Layout orientation categories"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'all'}
          onClick={() => setActiveCategory('all')}
          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
            activeCategory === 'all'
              ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
              : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
          }`}
        >
          All ({baseList.length})
        </button>
        {LAYOUT_CATEGORIES.map((cat) => {
          const countInCat = baseList.filter((l) => l.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                activeCategory === cat.id
                  ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
              }`}
            >
              {cat.shortLabel} ({countInCat})
            </button>
          );
        })}
      </div>

      {/* Responsive Layout Cards */}
      <div className="grid max-h-80 grid-cols-2 gap-2.5 overflow-y-auto pr-1">
        {/* Adaptive Shared Heart / Classic Studio Card */}
        {activeCategory === 'all' && (
          <button
            type="button"
            onClick={() => onSelectLayout(undefined)}
            aria-pressed={!selectedLayoutId}
            className={`relative flex flex-col justify-between border p-2.5 text-left transition-colors ${
              !selectedLayoutId
                ? 'border-[var(--color-ink)] bg-[var(--color-stone-warm)]/60 ring-1 ring-[var(--color-ink)]'
                : 'border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-ink-muted)]'
            }`}
          >
            {!selectedLayoutId && (
              <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]">
                <Check className="h-2.5 w-2.5" />
              </span>
            )}
            <div className="flex h-20 items-center justify-center border border-[var(--color-hairline)] bg-[var(--color-matte)] p-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink)]">
                {isHeartStyle ? `Heart · ${totalPhotos}F` : `Classic · ${totalPhotos}F`}
              </span>
            </div>
            <div className="mt-2">
              <p className="truncate text-xs font-semibold text-[var(--color-ink)]">
                {isHeartStyle ? 'Shared Heart' : 'Classic Studio'}
              </p>
              <p className="truncate font-mono text-[10px] text-[var(--color-ink-muted)]">
                {totalPhotos} Frames · Adaptive
              </p>
            </div>
          </button>
        )}

        {visibleLayouts.map((layout) => {
          const active = selectedLayoutId === layout.id;
          const compatible = isLayoutCompatibleWithTotalPhotos(layout, totalPhotos);
          const isLandscape = layout.orientation === 'landscape';

          return (
            <button
              key={layout.id}
              type="button"
              onClick={() => onSelectLayout(layout.id)}
              aria-pressed={active}
              className={`relative flex flex-col justify-between border p-2.5 text-left transition-colors ${
                active
                  ? 'border-[var(--color-ink)] bg-[var(--color-stone-warm)]/60 ring-1 ring-[var(--color-ink)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-ink-muted)]'
              } ${!compatible ? 'opacity-80' : ''}`}
            >
              {active && (
                <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]">
                  <Check className="h-2.5 w-2.5" />
                </span>
              )}

              {/* True-aspect-ratio thumbnail container: landscape is visibly 3:2 horizontal, portrait/strip is vertical */}
              <div className="flex h-20 items-center justify-center border border-[var(--color-hairline)] bg-[var(--color-matte)] p-2">
                <LayoutThumbnail
                  layout={layout}
                  cornerRadius={cornerRadius}
                  className={isLandscape ? 'h-auto w-[96px] max-w-full' : 'h-full w-auto'}
                />
              </div>

              <div className="mt-2">
                <div className="flex items-center justify-between gap-1">
                  <p className="truncate text-xs font-semibold text-[var(--color-ink)]">
                    {layout.name}
                  </p>
                  <span className="shrink-0 font-mono text-[9px] uppercase text-[var(--color-ink-muted)]">
                    {layout.frameCount}F
                  </span>
                </div>
                <p className="truncate font-mono text-[10px] text-[var(--color-ink-muted)]">
                  {layout.sizeLabel}
                </p>
                {!compatible && (
                  <p className="mt-1 truncate font-mono text-[9px] text-[var(--color-warn-text)]">
                    {layout.frameCount < totalPhotos
                      ? `Uses ${layout.frameCount} of ${totalPhotos} photos`
                      : `Requires ${layout.frameCount} photos`}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
