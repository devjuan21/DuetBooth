import { Check, Sparkles, Heart } from 'lucide-react';
import type { FrameCount, PhotoboothTemplate, PhotoStyleId } from '../types/photobooth';

interface TemplatePreviewCardProps {
  template: PhotoboothTemplate;
  selected?: boolean;
  onSelect?: () => void;
  compact?: boolean;
  frameCount?: FrameCount;
  photoStyle?: PhotoStyleId;
}

function getPreviewBackgroundStyle(template: PhotoboothTemplate): React.CSSProperties {
  const base: React.CSSProperties = {
    backgroundColor: template.backgroundColor,
    border: `1px solid ${template.borderColor}`,
  };

  if (template.backgroundTexture === 'gingham') {
    return {
      ...base,
      backgroundImage:
        'linear-gradient(90deg, rgba(255,255,255,0.45) 50%, transparent 50%), linear-gradient(rgba(255,255,255,0.45) 50%, transparent 50%)',
      backgroundSize: '14px 14px',
    };
  }

  if (template.backgroundTexture === 'linen') {
    return {
      ...base,
      backgroundImage:
        'repeating-linear-gradient(0deg, rgba(0,0,0,0.03) 0px, rgba(0,0,0,0.03) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(0,0,0,0.03) 0px, rgba(0,0,0,0.03) 1px, transparent 1px, transparent 4px)',
    };
  }

  if (template.backgroundTexture === 'stationery') {
    return {
      ...base,
      backgroundImage:
        'repeating-linear-gradient(0deg, transparent 0px, transparent 12px, rgba(130,110,90,0.12) 12px, rgba(130,110,90,0.12) 13px)',
    };
  }

  if (template.backgroundTexture === 'pearl-sheen') {
    return {
      ...base,
      backgroundImage:
        'linear-gradient(135deg, rgba(255,255,255,0.35) 0%, transparent 50%, rgba(255,255,255,0.22) 100%)',
    };
  }

  return base;
}

export function TemplatePreviewCard({
  template,
  selected = false,
  onSelect,
  compact = false,
  frameCount = 6,
  photoStyle = 'free-style',
}: TemplatePreviewCardProps) {
  const photosPerPerson = Math.max(1, Math.floor(frameCount / 2));
  const slots = Array.from({ length: photosPerPerson }, (_, i) => i);
  const isPolaroid = template.borderStyle === 'polaroid';
  const isHeartStyle = photoStyle === 'together-heart' || photoStyle === 'guided-heart-pose';

  const content = (
    <div
      className={`group relative flex h-full w-full flex-col border transition-all duration-200 ${
        selected
          ? 'border-[var(--color-ink)] ring-1 ring-[var(--color-ink)]'
          : 'border-[var(--color-hairline)] hover:border-[var(--color-ink-muted)]'
      } bg-[var(--color-surface-subtle)]`}
    >
      {/* Illustrative Mini Strip / Polaroid Preview */}
      <div
        className={`relative flex shrink-0 items-center justify-center border-b border-[var(--color-hairline)] bg-[var(--color-matte)] ${
          compact ? 'h-52 p-3.5' : 'h-64 p-5'
        }`}
      >
        <div
          className={`relative w-full px-3 py-3 transition-transform duration-300 group-hover:-translate-y-0.5 ${
            frameCount === 8 ? 'max-w-[144px]' : frameCount === 4 ? 'max-w-[176px]' : 'max-w-[164px]'
          }`}
          style={getPreviewBackgroundStyle(template)}
        >
          {/* Gold-foil or double-rule inner border */}
          {(template.borderStyle === 'double-rule' ||
            template.decorativeElements === 'gold-foil') && (
            <div
              className="pointer-events-none absolute inset-1.5 border"
              style={{ borderColor: template.accentColor, opacity: 0.7 }}
            />
          )}

          {/* Sprocket holes for vintage film */}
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

          {/* Stars / Hearts corner accents */}
          {template.decorativeElements === 'stars' && (
            <Sparkles
              className="absolute right-1.5 top-1.5 h-2.5 w-2.5"
              style={{ color: template.accentColor }}
            />
          )}
          {template.decorativeElements === 'hearts' && (
            <Heart
              className="absolute right-1.5 top-1.5 h-2.5 w-2.5 fill-current"
              style={{ color: template.accentColor }}
            />
          )}

          {/* 2-column mini dual frames */}
          <div
            className={`grid grid-cols-2 ${
              photoStyle === 'together-heart'
                ? 'gap-0.5'
                : template.spacing === 'tight'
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
                    className={isPolaroid ? 'shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : ''}
                    style={{
                      backgroundColor: isPolaroid ? template.frameColor : 'transparent',
                      padding: isPolaroid ? '3px 3px 8px 3px' : '0px',
                      border: isPolaroid ? `1px solid ${template.borderColor}` : 'none',
                    }}
                  >
                    <div
                      className="relative aspect-[4/3] overflow-hidden"
                      style={{
                        backgroundColor:
                          col === 0
                            ? template.photoFilter === 'grayscale'
                              ? '#3D3D3D'
                              : template.photoFilter === 'warm-film'
                              ? '#CFC0AA'
                              : '#D8CFC4'
                            : template.photoFilter === 'grayscale'
                            ? '#595959'
                            : template.photoFilter === 'warm-film'
                            ? '#BFB09A'
                            : '#C9D2C8',
                        borderRadius: template.borderStyle === 'soft' ? '4px' : '0px',
                        border:
                          !isPolaroid &&
                          (template.borderStyle === 'sharp' ||
                            template.borderStyle === 'double-rule')
                            ? `1px solid ${template.borderColor}`
                            : 'none',
                      }}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 h-1/2 opacity-30"
                        style={{ backgroundColor: template.textColor }}
                      />
                      <div
                        className="mx-auto mt-1.5 h-2 w-2 rounded-full opacity-35"
                        style={{ backgroundColor: template.textColor }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Caption & Permanent Watermark footer */}
          <div
            className="mt-2 border-t pt-1.5 text-center"
            style={{ borderColor: `${template.borderColor}40` }}
          >
            <p
              className="truncate text-[8px] font-medium tracking-wide"
              style={{
                color: template.textColor,
                fontFamily:
                  template.fontStyle === 'mono'
                    ? 'var(--font-mono)'
                    : template.fontStyle === 'handwritten'
                    ? '"Caveat", cursive'
                    : template.fontStyle === 'serif'
                    ? 'var(--font-serif)'
                    : 'var(--font-sans)',
              }}
            >
              Sample A &amp; Sample B
            </p>
            <p
              className="mt-1 font-serif text-[8px] leading-none opacity-75"
              style={{ color: template.textColor }}
            >
              DuetBooth
            </p>
            <p
              className="mt-0.5 font-mono text-[6px] leading-none tracking-wider opacity-55"
              style={{ color: template.textColor }}
            >
              juan.prz
            </p>
          </div>
        </div>

        {selected && (
          <span
            className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-ink)] text-[var(--color-linen)]"
            aria-label="Selected template"
          >
            <Check className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      {/* Metadata: Header, Description, Footer */}
      <div className="flex flex-1 flex-col p-4 text-left">
        <h3 className="line-clamp-1 font-serif text-xl leading-snug text-[var(--color-ink)]">
          {template.name}
        </h3>
        {!compact && (
          <p className="mt-1.5 min-h-[2.5rem] line-clamp-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
            {template.subtitle}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-center gap-1.5" aria-label="Template palette">
            {template.swatchColors.map((hex, i) => (
              <span
                key={`${template.id}-swatch-${i}`}
                className="h-3.5 w-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <span className="font-mono text-[10px] uppercase leading-none tracking-wider text-[var(--color-ink-muted)]">
            {isHeartStyle ? `${frameCount}F Heart · ` : `${frameCount}F · `}
            {template.category}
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
        className="flex h-full w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--color-ink)]"
        aria-pressed={selected}
      >
        {content}
      </button>
    );
  }

  return content;
}
