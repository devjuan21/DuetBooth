import {
  resolveNormalizedRect,
  type PhotoLayoutDefinition,
} from '../templates/photoLayouts';
import type { CornerRadius } from '../types/photobooth';

interface LayoutThumbnailProps {
  layout: PhotoLayoutDefinition;
  cornerRadius?: CornerRadius;
  className?: string;
}

export function LayoutThumbnail({
  layout,
  cornerRadius = 'none',
  className = 'max-h-full max-w-full',
}: LayoutThumbnailProps) {
  const rx = cornerRadius === 'rounded' ? 28 : cornerRadius === 'subtle' ? 14 : 0;
  const { canvasWidth, canvasHeight } = layout;

  return (
    <svg
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className={className}
      style={{ aspectRatio: `${canvasWidth} / ${canvasHeight}` }}
      role="img"
      aria-label={`${layout.name} (${layout.sizeLabel}, ${layout.frameCount} frames)`}
    >
      {/* Background / Dual Strip Cards (1:3 per strip) */}
      {layout.stripRegions && layout.stripRegions.length > 0 ? (
        layout.stripRegions.map((stripNorm, idx) => {
          const strip = resolveNormalizedRect(stripNorm, canvasWidth, canvasHeight);
          return (
            <rect
              key={`strip-${idx}`}
              x={strip.x}
              y={strip.y}
              width={strip.w}
              height={strip.h}
              fill="var(--color-ink)"
              stroke="var(--color-hairline)"
              strokeWidth={14}
            />
          );
        })
      ) : (
        <rect
          x={0}
          y={0}
          width={canvasWidth}
          height={canvasHeight}
          fill="var(--color-ink)"
          stroke="var(--color-hairline)"
          strokeWidth={18}
        />
      )}

      {/* Photo Frame Slots (resolved from normalized 0..1 coordinates) */}
      {layout.frames.map((slot) => {
        const rect = resolveNormalizedRect(slot, canvasWidth, canvasHeight);
        return (
          <rect
            key={`frame-${slot.slotIndex}`}
            x={rect.x}
            y={rect.y}
            width={rect.w}
            height={rect.h}
            rx={rx}
            ry={rx}
            fill={
              slot.role === 'creator'
                ? 'var(--color-strip-paper)'
                : 'var(--color-stone-warm)'
            }
          />
        );
      })}

      {/* Header Branding Lines */}
      {layout.headerRegions?.map((regionNorm, idx) => {
        const region = resolveNormalizedRect(regionNorm, canvasWidth, canvasHeight);
        return (
          <g key={`hdr-${idx}`} opacity={0.55}>
            <rect
              x={region.x + region.w * 0.2}
              y={region.y + region.h * 0.42}
              width={region.w * 0.6}
              height={Math.max(16, region.h * 0.14)}
              rx={6}
              fill="var(--color-linen)"
            />
          </g>
        );
      })}

      {/* Footer / Panel Branding Lines */}
      {layout.footerRegions?.map((regionNorm, idx) => {
        const region = resolveNormalizedRect(regionNorm, canvasWidth, canvasHeight);
        return (
          <g key={`ftr-${idx}`} opacity={0.6}>
            <rect
              x={region.x + region.w * 0.18}
              y={region.y + region.h * 0.36}
              width={region.w * 0.64}
              height={Math.max(16, Math.min(34, region.h * 0.14))}
              rx={6}
              fill="var(--color-linen)"
            />
            {regionNorm.variant !== 'compact-watermark' && (
              <rect
                x={region.x + region.w * 0.3}
                y={region.y + region.h * 0.62}
                width={region.w * 0.4}
                height={Math.max(12, Math.min(22, region.h * 0.1))}
                rx={4}
                fill="var(--color-linen)"
                opacity={0.7}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
