import { useState } from 'react';
import {
  getTemplatesForFrameCount,
  PHOTOBOOTH_TEMPLATES,
  TEMPLATE_CATEGORIES,
} from '../templates/photoboothTemplates';
import type { FrameCount, PhotoStyleId, TemplateCategory, TemplateId } from '../types/photobooth';
import { TemplatePreviewCard } from './TemplatePreviewCard';

interface TemplateSelectorProps {
  selectedId?: TemplateId;
  onSelect?: (id: TemplateId) => void;
  compact?: boolean;
  frameCount?: FrameCount;
  photoStyle?: PhotoStyleId;
}

export function TemplateSelector({
  selectedId,
  onSelect,
  compact = false,
  frameCount = 6,
  photoStyle = 'free-style',
}: TemplateSelectorProps) {
  const [activeCategory, setActiveCategory] = useState<TemplateCategory | 'all'>('all');

  const compatibleTemplates = frameCount
    ? getTemplatesForFrameCount(frameCount)
    : PHOTOBOOTH_TEMPLATES;

  const filteredTemplates =
    activeCategory === 'all'
      ? compatibleTemplates
      : compatibleTemplates.filter((t) => t.category === activeCategory);

  const activeCategoryMeta = TEMPLATE_CATEGORIES.find((c) => c.id === activeCategory);

  return (
    <div>
      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Template categories">
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'all'}
          onClick={() => setActiveCategory('all')}
          className={`h-9 rounded-full border px-4 text-xs font-medium transition-colors sm:text-sm ${
            activeCategory === 'all'
              ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
              : 'border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
          }`}
        >
          All ({compatibleTemplates.length})
        </button>

        {TEMPLATE_CATEGORIES.map((cat) => {
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveCategory(cat.id)}
              className={`h-9 rounded-full border px-4 text-xs font-medium transition-colors sm:text-sm ${
                isSelected
                  ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-linen)]'
                  : 'border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:border-[var(--color-ink)]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {activeCategoryMeta && (
        <p className="mt-2.5 text-sm text-[var(--color-ink-muted)]">
          {activeCategoryMeta.description}
        </p>
      )}

      {/* Template Grid */}
      <div
        className={`mt-5 grid gap-4 ${
          compact
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
        }`}
      >
        {filteredTemplates.map((tpl) => (
          <TemplatePreviewCard
            key={tpl.id}
            template={tpl}
            compact={compact}
            frameCount={frameCount}
            photoStyle={photoStyle}
            selected={selectedId === tpl.id}
            onSelect={onSelect ? () => onSelect(tpl.id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
