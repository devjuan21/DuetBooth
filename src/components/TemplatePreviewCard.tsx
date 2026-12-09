import { Check } from 'lucide-react';
import type { PhotoboothTemplate } from '../types/photobooth';

interface TemplatePreviewCardProps {
  template: PhotoboothTemplate;
  selected?: boolean;
  onSelect?: () => void;
  compact?: boolean;
}

export function TemplatePreviewCard({
  template,
  selected = false,
  onSelect,
  compact = false,
}: TemplatePreviewCardProps) {
  const slots = [0, 1, 2];

  const content = (
    <div
      className={`group relative flex flex-col border transition-all duration-200 ${
        selected
          ? 'border-[var(--color-ink)] ring-1 ring-[var(--color-ink)]'
          : 'border-[var(--color-hairline)] hover:border-[var(--color-ink-muted)]'
      } bg-white/60`}
    >
      {/* Illustrative Mini Strip Preview */}
      <div
        className={`relative flex items-center justify-center border-b border-[var(--color-hairline)] ${
          compact ? 'p-4' : 'p-6'
        }`}
        style={{ backgroundColor: '#EFECE6' }}
      >
        <div
          className="relative w-full max-w-[164px] px-3 py-3.5 transition-transform duration-300 group-hover:-translate-y-0.5"
          style={{
            backgroundColor: template.backgroundColor,
            border: `1px solid ${template.borderColor}`,
          }}
        >
          {/* Sprocket dots for vintage film */}
          {template.decorativeElements === 'sprockets' && (
            <>
              <div className="absolute bottom-2 left-1 top-2 flex flex-col justify-between">
                {[0, 1, 2, 3, 4].map((d) => (
                  <span
                    key={d}
                    className="h-2 w-1 rounded-[1px] bg-[#0B0A09]"
                    aria-hidden="true"
                  />
                ))}
              </div>
              <div className="absolute bottom-2 right-1 top-2 flex flex-col justify-between">
                {[0, 1, 2, 3, 4].map((d) => (
                  <span
                    key={d}
                    className="h-2 w-1 rounded-[1px] bg-[#0B0A09]"
                    aria-hidden="true"
                  />
                ))}
              </div>
            </>
          )}

          {/* 2-column mini dual frames */}
          <div
            className={`grid grid-cols-2 ${
              template.spacing === 'tight'
                ? 'gap-1'
                : template.spacing === 'airy'
                ? 'gap-2'
                : 'gap-1.5'
            } ${template.decorativeElements === 'sprockets' ? 'px-1.5' : ''}`}
          >
            {slots.map((row) => (
              <div key={row} className="contents">
                {[0, 1].map((col) => (
                  <div
                    key={`${row}-${col}`}
                    className="relative aspect-[4/3] overflow-hidden"
                    style={{
                      backgroundColor:
                        col === 0
                          ? template.photoFilter === 'grayscale'
                            ? '#3D3D3D'
                            : '#D8CFC4'
                          : template.photoFilter === 'grayscale'
                          ? '#595959'
                          : '#C9D2C8',
                      borderRadius: template.borderStyle === 'soft' ? '4px' : '0px',
                      border:
                        template.borderStyle === 'sharp' || template.borderStyle === 'polaroid'
                          ? `1px solid ${template.borderColor}`
                          : 'none',
                    }}
                  >
                    {/* Minimal geometric silhouette representing frame composition */}
                    <div
                      className="absolute inset-x-0 bottom-0 h-1/2 opacity-30"
                      style={{ backgroundColor: template.textColor }}
                    />
                    <div
                      className="mx-auto mt-2 h-2.5 w-2.5 rounded-full opacity-35"
                      style={{ backgroundColor: template.textColor }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Caption footer */}
          <div
            className="mt-2.5 border-t pt-1.5 text-center"
            style={{ borderColor: `${template.borderColor}40` }}
          >
            <p
              className="truncate text-[9px] font-medium tracking-wide"
              style={{
                color: template.textColor,
                fontFamily:
                  template.fontStyle === 'mono'
                    ? 'var(--font-mono)'
                    : template.fontStyle === 'serif'
                    ? 'var(--font-serif)'
                    : 'var(--font-sans)',
              }}
            >
              Sample A &amp; Sample B
            </p>
          </div>
        </div>

        {selected && (
          <span
            className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]"
            aria-label="Selected template"
          >
            <Check className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      {/* Metadata */}
      <div className="flex flex-1 flex-col justify-between p-4 text-left">
        <div>
          <h3 className="font-serif text-xl leading-snug text-[var(--color-ink)]">
            {template.name}
          </h3>
          {!compact && (
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">
              {template.subtitle}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5" aria-label="Template palette">
            {template.swatchColors.map((hex, i) => (
              <span
                key={`${template.id}-swatch-${i}`}
                className="h-3.5 w-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
            {template.borderStyle.replace('-', ' ')}
          </span>
        </div>
      </div>
    </div>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className="flex w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--color-ink)]"
        aria-pressed={selected}
      >
        {content}
      </button>
    );
  }

  return content;
}
