import {
  getHeartLayout,
  getSessionEditingCapabilities,
} from '../templates/heartLayout';
import {
  getPhotoLayoutById,
  resolveNormalizedRect,
  type LayoutTextRegion,
  type PhotoLayoutDefinition,
} from '../templates/photoLayouts';
import type {
  BorderThickness,
  ComposedFrameBox,
  CornerRadius,
  FontSize,
  FontStyle,
  FramePlacement,
  PhotoArrangement,
  PhotoCount,
  PhotoSpacing,
  PhotoStyleId,
  PhotoboothTemplate,
  TemplateCustomization,
  TextAlignment,
  TextPosition,
} from '../types/photobooth';

export interface CollageComposeOptions {
  creatorName: string;
  guestName: string;
  creatorPhotos: string[];
  guestPhotos: string[];
  template: PhotoboothTemplate;
  photoStyle?: PhotoStyleId;
  sessionDate: string;
  customization?: TemplateCustomization;
}

export interface ComposedCollageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  frameBoxes: ComposedFrameBox[];
}

function resolvePhotoByKey(
  photoKey: string | null | undefined,
  loadedCreator: HTMLImageElement[],
  loadedGuest: HTMLImageElement[]
): HTMLImageElement | null {
  if (!photoKey) return null;
  const [role, idxStr] = photoKey.split(':');
  const idx = Number(idxStr);
  if (!Number.isInteger(idx) || idx < 0) return null;
  if (role === 'creator') return loadedCreator[idx] ?? null;
  if (role === 'guest') return loadedGuest[idx] ?? null;
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src.slice(0, 64)}`));
    img.src = src;
  });
}

function drawBackgroundTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: PhotoboothTemplate,
  bgColor: string
) {
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  const tex = template.backgroundTexture;
  if (tex === 'smooth') return;

  ctx.save();

  if (tex === 'pearl-sheen') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(255,255,255,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (tex === 'gingham') {
    const cell = 36;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let x = 0; x < width; x += cell * 2) {
      ctx.fillRect(x, 0, cell, height);
    }
    for (let y = 0; y < height; y += cell * 2) {
      ctx.fillRect(0, y, width, cell);
    }
  } else if (tex === 'linen') {
    ctx.strokeStyle = 'rgba(0,0,0,0.035)';
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    for (let x = 0; x < width; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  } else if (tex === 'stationery') {
    ctx.strokeStyle = 'rgba(130,110,90,0.12)';
    ctx.lineWidth = 1;
    for (let y = 44; y < height - 40; y += 34) {
      ctx.beginPath();
      ctx.moveTo(32, y);
      ctx.lineTo(width - 32, y);
      ctx.stroke();
    }
  } else if (tex === 'marble') {
    ctx.strokeStyle = 'rgba(140,136,128,0.14)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      let x = (i * 173) % width;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < height) {
        y += 60;
        x += Math.sin(y * 0.012 + i * 1.7) * 28;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (tex === 'paper-grain' || tex === 'film-grain') {
    const isDark = template.backgroundColor.startsWith('#1') || template.backgroundColor.startsWith('#4');
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.025)';
    const step = tex === 'film-grain' ? 7 : 10;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
        if (hash < 70) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dWidth: number,
  dHeight: number,
  radius: number,
  filter: PhotoboothTemplate['photoFilter'],
  placement?: Pick<FramePlacement, 'offsetX' | 'offsetY' | 'zoom'>
) {
  ctx.save();

  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(dx, dy, dWidth, dHeight, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(dx, dy, dWidth, dHeight);
    ctx.clip();
  }

  if (filter === 'grayscale') {
    ctx.filter = 'grayscale(100%) contrast(1.12)';
  } else if (filter === 'warm-film') {
    ctx.filter = 'sepia(20%) contrast(1.06) saturate(0.92)';
  } else if (filter === 'soft-pastel') {
    ctx.filter = 'brightness(1.04) contrast(0.95) saturate(0.92)';
  } else if (filter === 'faded-vintage') {
    ctx.filter = 'sepia(14%) brightness(1.04) contrast(0.88) saturate(0.85)';
  }

  const zoom = Math.max(1, Math.min(3, placement?.zoom ?? 1));
  const offsetX = Math.max(-1, Math.min(1, placement?.offsetX ?? 0));
  const offsetY = Math.max(-1, Math.min(1, placement?.offsetY ?? 0));

  const imgRatio = img.width / img.height;
  const targetRatio = dWidth / dHeight;

  let baseSw = img.width;
  let baseSh = img.height;
  if (imgRatio > targetRatio) {
    baseSw = img.height * targetRatio;
  } else {
    baseSh = img.width / targetRatio;
  }

  const sw = baseSw / zoom;
  const sh = baseSh / zoom;
  const maxShiftX = Math.max(0, (img.width - sw) / 2);
  const maxShiftY = Math.max(0, (img.height - sh) / 2);
  const sx = (img.width - sw) / 2 - offsetX * maxShiftX;
  const sy = (img.height - sh) / 2 - offsetY * maxShiftY;

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dWidth, dHeight);
  ctx.restore();
}

function drawCornerMount(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  const size = 16;
  ctx.save();
  ctx.fillStyle = color;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(x - 2, y - 2);
  ctx.lineTo(x + size, y - 2);
  ctx.lineTo(x - 2, y + size);
  ctx.closePath();
  ctx.fill();
  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + w + 2, y - 2);
  ctx.lineTo(x + w - size, y - 2);
  ctx.lineTo(x + w + 2, y + size);
  ctx.closePath();
  ctx.fill();
  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x - 2, y + h + 2);
  ctx.lineTo(x + size, y + h + 2);
  ctx.lineTo(x - 2, y + h - size);
  ctx.closePath();
  ctx.fill();
  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + w + 2, y + h + 2);
  ctx.lineTo(x + w - size, y + h + 2);
  ctx.lineTo(x + w + 2, y + h - size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWashiTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(-0.05);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.78;
  ctx.fillRect(-34, -8, 68, 16);
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.fill();
  ctx.restore();
}

function drawMicroHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.35);
  ctx.bezierCurveTo(cx - size, cy - size * 0.4, cx - size * 0.5, cy - size, cx, cy - size * 0.3);
  ctx.bezierCurveTo(cx + size * 0.5, cy - size, cx + size, cy - size * 0.4, cx, cy + size * 0.35);
  ctx.fill();
  ctx.restore();
}

function drawBotanicalCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipX: number,
  flipY: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(22, 16, 46, 8);
  ctx.stroke();

  for (const [lx, ly, ang] of [
    [14, 10, -0.5],
    [28, 12, 0.4],
    [40, 9, -0.3],
  ] as const) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(6, 0, 7, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawSprocketHoles(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  holeColor: string
) {
  ctx.save();
  ctx.fillStyle = holeColor;
  const holeW = 14;
  const holeH = 22;
  const step = 48;
  const leftX = 16;
  const rightX = canvasWidth - 16 - holeW;

  for (let y = 32; y < canvasHeight - 32; y += step) {
    ctx.beginPath();
    ctx.roundRect(leftX, y, holeW, holeH, 3);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(rightX, y, holeW, holeH, 3);
    ctx.fill();
  }
  ctx.restore();
}

function getSpacingPx(spacing: PhotoSpacing): { gap: number; padX: number; padTop: number } {
  switch (spacing) {
    case 'tight':
      return { gap: 18, padX: 44, padTop: 52 };
    case 'airy':
      return { gap: 30, padX: 60, padTop: 68 };
    case 'balanced':
    default:
      return { gap: 24, padX: 52, padTop: 60 };
  }
}

function getPolaroidPadding(thickness: BorderThickness): {
  side: number;
  top: number;
  chin: number;
} {
  switch (thickness) {
    case 'thin':
      return { side: 10, top: 10, chin: 26 };
    case 'thick':
      return { side: 18, top: 18, chin: 44 };
    case 'standard':
    default:
      return { side: 14, top: 14, chin: 34 };
  }
}

function getFontFamily(style: FontStyle, display = false): string {
  if (style === 'mono') {
    return '"JetBrains Mono", ui-monospace, monospace';
  }
  if (style === 'handwritten') {
    return '"Caveat", "Instrument Serif", cursive';
  }
  if (style === 'serif') {
    return display
      ? '"Instrument Serif", Georgia, serif'
      : '"Albert Sans", -apple-system, sans-serif';
  }
  return '"Albert Sans", -apple-system, sans-serif';
}

function getWatermarkColors(bgHex: string): { primary: string; secondary: string } {
  const hex = bgHex.replace('#', '');
  if (hex.length !== 6) {
    return { primary: 'rgba(28, 27, 25, 0.74)', secondary: 'rgba(28, 27, 25, 0.54)' };
  }
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (luminance < 0.45) {
    return { primary: 'rgba(245, 239, 226, 0.80)', secondary: 'rgba(245, 239, 226, 0.58)' };
  }
  return { primary: 'rgba(28, 27, 25, 0.74)', secondary: 'rgba(28, 27, 25, 0.54)' };
}

function drawPermanentWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  bgColor: string
) {
  const { primary, secondary } = getWatermarkColors(bgColor);
  ctx.save();
  ctx.textAlign = 'center';

  ctx.fillStyle = primary;
  ctx.font = '500 20px "Instrument Serif", Georgia, serif';
  ctx.fillText('DuetBooth', canvasWidth / 2, canvasHeight - 32);

  ctx.fillStyle = secondary;
  ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('juan.prz', canvasWidth / 2, canvasHeight - 16);
  ctx.restore();
}

function isDarkHex(bgHex: string): boolean {
  const hex = bgHex.replace('#', '');
  if (hex.length !== 6) return false;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
}

function resolveCornerRadiusPx(
  cornerRadius: CornerRadius | undefined,
  borderStyle: PhotoboothTemplate['borderStyle']
): number {
  if (cornerRadius === 'none') return 0;
  if (cornerRadius === 'subtle') return 10;
  if (cornerRadius === 'rounded') return 22;
  return borderStyle === 'soft' ? 12 : 0;
}

function drawRegionBranding(
  ctx: CanvasRenderingContext2D,
  regionNorm: LayoutTextRegion,
  canvasWidth: number,
  canvasHeight: number,
  opts: {
    displayNames: string;
    caption: string;
    message: string;
    formattedDate: string;
    showDate: boolean;
    textColor: string;
    mutedColor: string;
    bgColor: string;
    fontStyle: FontStyle;
    sizeScale: number;
    textAlign: TextAlignment;
    includeWatermark: boolean;
  }
) {
  const region = {
    ...resolveNormalizedRect(regionNorm, canvasWidth, canvasHeight),
    align: regionNorm.align,
    variant: regionNorm.variant,
  };
  const {
    displayNames,
    caption,
    message,
    formattedDate,
    showDate,
    textColor,
    mutedColor,
    bgColor,
    fontStyle,
    sizeScale,
    textAlign,
    includeWatermark,
  } = opts;

  const pad = 16;
  const effectiveAlign = textAlign || region.align;
  const anchorX =
    effectiveAlign === 'left'
      ? region.x + pad
      : effectiveAlign === 'right'
      ? region.x + region.w - pad
      : region.x + region.w / 2;

  ctx.save();
  ctx.textAlign = effectiveAlign;
  ctx.textBaseline = 'middle';

  if (region.variant === 'compact-watermark') {
    const { primary, secondary } = getWatermarkColors(bgColor);
    ctx.fillStyle = primary;
    ctx.font = 'italic 20px "Instrument Serif", Georgia, serif';
    ctx.fillText('DuetBooth', region.x + region.w / 2, region.y + region.h * 0.36);
    ctx.fillStyle = secondary;
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText('juan.prz', region.x + region.w / 2, region.y + region.h * 0.74);
    ctx.restore();
    return;
  }

  const isCompactBar = region.h < 180;
  const isPanel = region.variant === 'panel';
  const namePx = Math.round(
    (isPanel ? 52 : isCompactBar ? 34 : 42) * sizeScale
  );
  const capPx = Math.round((isPanel ? 30 : isCompactBar ? 20 : 24) * sizeScale);
  const datePx = Math.round((isPanel ? 18 : 14) * sizeScale);

  const lines: { text: string; font: string; color: string; gap: number }[] = [];
  if (caption) {
    lines.push({
      text: caption,
      font:
        fontStyle === 'serif' || fontStyle === 'handwritten'
          ? `${capPx}px ${getFontFamily(fontStyle, true)}`
          : `600 ${capPx}px ${getFontFamily(fontStyle)}`,
      color: textColor,
      gap: Math.round(capPx * 1.25),
    });
  }

  if (displayNames) {
    lines.push({
      text: displayNames,
      font:
        fontStyle === 'serif' || fontStyle === 'handwritten'
          ? `${namePx}px ${getFontFamily(fontStyle, true)}`
          : `600 ${namePx}px ${getFontFamily(fontStyle)}`,
      color: textColor,
      gap: Math.round(namePx * 1.15),
    });
  }

  if (message && !isCompactBar) {
    const msgPx = Math.round((isPanel ? 20 : 16) * sizeScale);
    lines.push({
      text: message,
      font: `${msgPx}px ${getFontFamily('sans')}`,
      color: mutedColor,
      gap: Math.round(msgPx * 1.45),
    });
  }

  if (showDate) {
    lines.push({
      text: formattedDate,
      font: `500 ${datePx}px "JetBrains Mono", monospace`,
      color: mutedColor,
      gap: Math.round(datePx * 1.5),
    });
  }

  const wmReserve = includeWatermark ? (isCompactBar ? 34 : 58) : 0;
  const totalTextH = lines.reduce((sum, l) => sum + l.gap, 0);
  const availH = Math.max(40, region.h - wmReserve);
  if (lines.length > 0) {
    let y = region.y + Math.max(18, (availH - totalTextH) / 2) + lines[0].gap / 2;
    for (const line of lines) {
      ctx.fillStyle = line.color;
      ctx.font = line.font;
      ctx.fillText(line.text, anchorX, y, region.w - pad * 2);
      y += line.gap;
    }
  }

  if (includeWatermark) {
    const { primary, secondary } = getWatermarkColors(bgColor);
    const wmY = region.y + region.h - (isCompactBar ? 20 : 32);
    ctx.textAlign = isCompactBar ? 'right' : 'center';
    const wmX = isCompactBar ? region.x + region.w - pad : region.x + region.w / 2;
    ctx.fillStyle = primary;
    ctx.font = `italic ${isCompactBar ? 18 : 22}px "Instrument Serif", Georgia, serif`;
    ctx.fillText('DuetBooth', wmX, wmY - 8);
    ctx.fillStyle = secondary;
    ctx.font = `500 ${isCompactBar ? 10 : 11}px "JetBrains Mono", monospace`;
    ctx.fillText('juan.prz', wmX, wmY + 10);
  }

  ctx.restore();
}

async function composeFixedLayoutCollage(
  layout: PhotoLayoutDefinition,
  options: CollageComposeOptions,
  loadedCreator: HTMLImageElement[],
  loadedGuest: HTMLImageElement[]
): Promise<ComposedCollageResult> {
  const { creatorName, guestName, template, sessionDate, customization } = options;
  const spacing: PhotoSpacing = customization?.spacing ?? template.spacing;
  const thickness: BorderThickness =
    customization?.borderThickness ?? template.borderThickness;
  const bgColor = customization?.backgroundColor || template.backgroundColor;
  const hasCustomBorderColor = Boolean(customization?.borderColor?.trim());
  const borderColor = customization?.borderColor?.trim() || template.borderColor;
  const fontStyle: FontStyle = customization?.fontStyle ?? template.fontStyle;
  const fontSize: FontSize = customization?.fontSize ?? 'medium';
  const textAlign: TextAlignment = customization?.textAlign ?? 'center';
  const textColor = customization?.textColor || template.textColor;
  const showDate = customization?.showDate !== false;
  const sizeScale = fontSize === 'small' ? 0.85 : fontSize === 'large' ? 1.18 : 1;
  const photoRadius = resolveCornerRadiusPx(
    customization?.cornerRadius,
    template.borderStyle
  );
  const frameInset = spacing === 'tight' ? 0 : spacing === 'airy' ? 12 : 4;
  const strokeW = thickness === 'thick' ? 8 : thickness === 'thin' ? 2.5 : 4.5;

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  const isDarkBg = isDarkHex(bgColor);

  // 1. Canvas Background (or Dual-Strip Matte + Separate Strip Cards)
  if (layout.stripRegions && layout.stripRegions.length > 0) {
    ctx.fillStyle = isDarkBg ? '#0C0B0A' : '#E7E2D9';
    ctx.fillRect(0, 0, layout.canvasWidth, layout.canvasHeight);

    for (const stripNorm of layout.stripRegions) {
      const strip = resolveNormalizedRect(
        stripNorm,
        layout.canvasWidth,
        layout.canvasHeight
      );
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = bgColor;
      ctx.fillRect(strip.x, strip.y, strip.w, strip.h);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(strip.x, strip.y, strip.w, strip.h);
      ctx.clip();
      ctx.translate(strip.x, strip.y);
      drawBackgroundTexture(ctx, strip.w, strip.h, template, bgColor);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(strokeW, hasCustomBorderColor ? 6 : strokeW);
      ctx.strokeRect(strip.x, strip.y, strip.w, strip.h);
      ctx.restore();
    }
  } else {
    drawBackgroundTexture(ctx, layout.canvasWidth, layout.canvasHeight, template, bgColor);

    if (
      hasCustomBorderColor ||
      template.decorativeElements === 'hairline-frame' ||
      template.borderStyle === 'double-rule' ||
      template.decorativeElements === 'gold-foil'
    ) {
      ctx.save();
      ctx.strokeStyle = hasCustomBorderColor
        ? borderColor
        : template.decorativeElements === 'gold-foil'
        ? template.accentColor
        : borderColor;
      ctx.globalAlpha = hasCustomBorderColor
        ? 1
        : template.decorativeElements === 'gold-foil'
        ? 0.85
        : 0.55;
      ctx.lineWidth = Math.max(strokeW, hasCustomBorderColor ? 6 : strokeW);
      ctx.strokeRect(18, 18, layout.canvasWidth - 36, layout.canvasHeight - 36);
      if (
        template.borderStyle === 'double-rule' ||
        template.decorativeElements === 'gold-foil'
      ) {
        ctx.lineWidth = Math.max(1.5, strokeW * 0.45);
        ctx.strokeRect(28, 28, layout.canvasWidth - 56, layout.canvasHeight - 56);
      }
      ctx.restore();
    }
  }

  // 2. Render each photo frame using the exact layout coordinates
  const isPolaroid = template.borderStyle === 'polaroid';
  const polaroidPad = isPolaroid ? Math.max(8, Math.round(strokeW * 2.5)) : 0;
  const frameBoxes: ComposedFrameBox[] = [];

  for (const slot of layout.frames) {
    const resolved = resolveNormalizedRect(
      slot,
      layout.canvasWidth,
      layout.canvasHeight
    );
    const x = resolved.x + frameInset;
    const y = resolved.y + frameInset;
    const w = Math.max(40, resolved.w - frameInset * 2);
    const h = Math.max(40, resolved.h - frameInset * 2);

    const defaultPhotoKey =
      slot.role === 'creator'
        ? loadedCreator[slot.photoIndex]
          ? `creator:${slot.photoIndex}`
          : null
        : loadedGuest[slot.photoIndex]
        ? `guest:${slot.photoIndex}`
        : loadedCreator[slot.photoIndex]
        ? `creator:${slot.photoIndex}`
        : null;

    const placement = customization?.framePlacements?.[slot.slotIndex];
    const assignedPhotoKey =
      placement !== undefined ? placement.photoKey : defaultPhotoKey;
    const img = resolvePhotoByKey(assignedPhotoKey, loadedCreator, loadedGuest);

    if (isPolaroid) {
      ctx.save();
      ctx.fillStyle = template.frameColor;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = hasCustomBorderColor ? strokeW : Math.max(2, strokeW * 0.7);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    const px = x + polaroidPad;
    const py = y + polaroidPad;
    const pw = Math.max(20, w - polaroidPad * 2);
    const ph = Math.max(20, h - polaroidPad * 2);

    frameBoxes.push({
      slotIndex: slot.slotIndex,
      x: px / layout.canvasWidth,
      y: py / layout.canvasHeight,
      width: pw / layout.canvasWidth,
      height: ph / layout.canvasHeight,
      defaultPhotoKey,
      assignedPhotoKey,
    });

    if (img) {
      drawCoverImage(
        ctx,
        img,
        px,
        py,
        pw,
        ph,
        photoRadius,
        template.photoFilter,
        placement
      );
    } else {
      ctx.save();
      ctx.fillStyle = isDarkBg ? '#262422' : '#E2DDD4';
      ctx.fillRect(px, py, pw, ph);
      ctx.restore();
    }

    if (strokeW > 0 && (!isPolaroid || hasCustomBorderColor)) {
      ctx.save();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = isPolaroid ? Math.max(2, strokeW * 0.65) : strokeW;
      ctx.beginPath();
      if (photoRadius > 0) {
        ctx.roundRect(px, py, pw, ph, photoRadius);
      } else {
        ctx.rect(px, py, pw, ph);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (template.decorativeElements === 'corner-mounts') {
      drawCornerMount(ctx, px, py, pw, ph, template.accentColor);
    }
    if (template.decorativeElements === 'washi-tape') {
      drawWashiTape(ctx, x + w / 2, y + 4, template.accentColor);
    }
  }

  // 3. Render Header, Footer, and Branding Panel Regions
  const displayNames =
    customization?.customNames?.trim() ||
    (guestName ? `${creatorName}  &  ${guestName}` : creatorName);
  const caption = customization?.caption?.trim() ?? '';
  const message = customization?.message?.trim() ?? '';
  const formattedDate = new Date(sessionDate)
    .toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })
    .toUpperCase();

  const hasFooterRegions = Boolean(layout.footerRegions && layout.footerRegions.length > 0);
  const hasHeaderRegions = Boolean(layout.headerRegions && layout.headerRegions.length > 0);

  if (layout.headerRegions) {
    for (const region of layout.headerRegions) {
      drawRegionBranding(ctx, region, layout.canvasWidth, layout.canvasHeight, {
        displayNames,
        caption,
        message: hasFooterRegions ? '' : message,
        formattedDate,
        showDate: showDate && (!hasFooterRegions || layout.id === 'layout-d'),
        textColor,
        mutedColor: template.mutedTextColor,
        bgColor,
        fontStyle,
        sizeScale,
        textAlign,
        includeWatermark: !hasFooterRegions,
      });
    }
  }

  if (layout.footerRegions) {
    for (const region of layout.footerRegions) {
      drawRegionBranding(ctx, region, layout.canvasWidth, layout.canvasHeight, {
        displayNames:
          hasHeaderRegions && layout.id === 'layout-j' ? '' : displayNames,
        caption: hasHeaderRegions && layout.id === 'layout-b' ? '' : caption,
        message,
        formattedDate,
        showDate,
        textColor,
        mutedColor: template.mutedTextColor,
        bgColor,
        fontStyle,
        sizeScale,
        textAlign,
        includeWatermark: true,
      });
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export collage PNG'))),
      'image/png',
      1.0
    );
  });

  return {
    blob,
    dataUrl: canvas.toDataURL('image/png'),
    width: layout.canvasWidth,
    height: layout.canvasHeight,
    frameBoxes,
  };
}

export async function composeCollaborativeCollage(
  options: CollageComposeOptions
): Promise<ComposedCollageResult> {
  const {
    creatorName,
    guestName,
    creatorPhotos,
    guestPhotos,
    template,
    photoStyle = 'free-style',
    sessionDate,
    customization,
  } = options;

  const [loadedCreator, loadedGuest] = await Promise.all([
    Promise.all(creatorPhotos.map(loadImage)),
    Promise.all(guestPhotos.map(loadImage)),
  ]);

  const rawCount = Math.max(loadedCreator.length, loadedGuest.length);
  const resolvedPhotoCount: PhotoCount | undefined =
    rawCount === 2 || rawCount === 3 || rawCount === 4 ? rawCount : undefined;
  const capabilities = getSessionEditingCapabilities(photoStyle, resolvedPhotoCount);

  // Heart Guide sessions lock the frame layout so fixed print layouts cannot break the shared heart
  const fixedLayout = capabilities.canEditFrameLayout
    ? getPhotoLayoutById(customization?.layoutId)
    : null;
  if (fixedLayout) {
    return composeFixedLayoutCollage(fixedLayout, options, loadedCreator, loadedGuest);
  }

  const count = Math.max(loadedCreator.length, loadedGuest.length);
  const arrangement: PhotoArrangement = capabilities.canEditFrameLayout
    ? (customization?.arrangement ?? template.defaultArrangement)
    : 'side-by-side';
  const spacing: PhotoSpacing = capabilities.canEditFrameLayout
    ? (customization?.spacing ?? template.spacing)
    : template.spacing;
  const thickness: BorderThickness =
    customization?.borderThickness ?? template.borderThickness;
  const bgColor = customization?.backgroundColor || template.backgroundColor;
  const hasCustomBorderColor = Boolean(customization?.borderColor?.trim());
  const activeBorderColor = customization?.borderColor?.trim() || template.borderColor;
  const dynamicStrokeW = thickness === 'thick' ? 7 : thickness === 'thin' ? 2.5 : 4;
  const fontStyle: FontStyle = customization?.fontStyle ?? template.fontStyle;
  const fontSize: FontSize = customization?.fontSize ?? 'medium';
  const textAlign: TextAlignment = customization?.textAlign ?? 'center';
  const textPosition: TextPosition = customization?.textPosition ?? 'bottom';
  const textColor = customization?.textColor || template.textColor;
  const showDate = customization?.showDate !== false;

  const sizeScale = fontSize === 'small' ? 0.85 : fontSize === 'large' ? 1.18 : 1;

  const { gap, padX: basePadX, padTop: basePadTop } = getSpacingPx(spacing);
  const padX = template.decorativeElements === 'sprockets' ? basePadX + 22 : basePadX;
  const isPolaroid = template.borderStyle === 'polaroid';
  const polaroidPad = isPolaroid
    ? getPolaroidPadding(thickness)
    : { side: 0, top: 0, chin: 0 };

  const hasCaption = Boolean(customization?.caption?.trim());
  const hasMessage = Boolean(customization?.message?.trim());
  const watermarkHeight = 52;
  const textBlockHeight = 148 + (hasCaption ? 34 : 0) + (hasMessage ? 26 : 0);
  const headerHeight = textPosition === 'top' ? textBlockHeight : 0;
  const footerHeight =
    (textPosition === 'bottom' ? textBlockHeight : 28) + watermarkHeight;
  const padTop = basePadTop + headerHeight;

  let canvasWidth = 1080;
  let canvasHeight = 1400;
  const frameAspect = 4 / 3;

  interface PlacedFrame {
    slotIndex: number;
    defaultPhotoKey: string;
    cardX: number;
    cardY: number;
    cardW: number;
    cardH: number;
    photoX: number;
    photoY: number;
    photoW: number;
    photoH: number;
  }

  const frames: PlacedFrame[] = [];

  const isHeartPhotoStyle =
    photoStyle === 'together-heart' || photoStyle === 'guided-heart-pose';

  if (
    isHeartPhotoStyle &&
    loadedGuest.length > 0 &&
    arrangement === 'side-by-side' &&
    (count === 2 || count === 3 || count === 4)
  ) {
    // Dynamic collaborative heart layout: 2x2 (4 frames), 3x2 (6 frames), or 4x2 (8 frames)
    const heartLayout = getHeartLayout(count as PhotoCount);
    const seam = 4;
    const cardW = Math.floor((canvasWidth - padX * 2 - seam) / 2);
    const photoW = cardW - polaroidPad.side * 2;
    const photoH = Math.floor(photoW / frameAspect);
    const cardH = photoH + polaroidPad.top + polaroidPad.chin;

    canvasHeight =
      padTop +
      heartLayout.rows * cardH +
      (heartLayout.rows - 1) * seam +
      footerHeight;

    for (const slot of heartLayout.slots) {
      const hasDefault =
        slot.role === 'creator'
          ? Boolean(loadedCreator[slot.photoIndex])
          : Boolean(loadedGuest[slot.photoIndex]);
      if (!hasDefault) continue;

      const cardX = padX + slot.col * (cardW + seam);
      const cardY = padTop + slot.row * (cardH + seam);
      frames.push({
        slotIndex: frames.length,
        defaultPhotoKey: `${slot.role}:${slot.photoIndex}`,
        cardX,
        cardY,
        cardW,
        cardH,
        photoX: cardX + polaroidPad.side,
        photoY: cardY + polaroidPad.top,
        photoW,
        photoH,
      });
    }
  } else if (arrangement === 'side-by-side' && loadedGuest.length > 0) {
    const colGap = gap;
    const rowGap = gap;
    const cardW = Math.floor((canvasWidth - padX * 2 - colGap) / 2);
    const photoW = cardW - polaroidPad.side * 2;
    const photoH = Math.floor(photoW / frameAspect);
    const cardH = photoH + polaroidPad.top + polaroidPad.chin;

    canvasHeight = padTop + count * cardH + (count - 1) * rowGap + footerHeight;

    for (let i = 0; i < count; i++) {
      const cardY = padTop + i * (cardH + rowGap);
      if (loadedCreator[i]) {
        const cardX = padX;
        frames.push({
          slotIndex: frames.length,
          defaultPhotoKey: `creator:${i}`,
          cardX,
          cardY,
          cardW,
          cardH,
          photoX: cardX + polaroidPad.side,
          photoY: cardY + polaroidPad.top,
          photoW,
          photoH,
        });
      }
      if (loadedGuest[i]) {
        const cardX = padX + cardW + colGap;
        frames.push({
          slotIndex: frames.length,
          defaultPhotoKey: `guest:${i}`,
          cardX,
          cardY,
          cardW,
          cardH,
          photoX: cardX + polaroidPad.side,
          photoY: cardY + polaroidPad.top,
          photoW,
          photoH,
        });
      }
    }
  } else if (arrangement === 'interleaved') {
    canvasWidth = 760;
    const cardW = canvasWidth - padX * 2;
    const photoW = cardW - polaroidPad.side * 2;
    const photoH = Math.floor(photoW / frameAspect);
    const cardH = photoH + polaroidPad.top + polaroidPad.chin;
    const totalFrames = loadedCreator.length + loadedGuest.length;

    canvasHeight = padTop + totalFrames * cardH + (totalFrames - 1) * gap + footerHeight;

    let idx = 0;
    for (let i = 0; i < count; i++) {
      for (const [role, list] of [
        ['creator', loadedCreator],
        ['guest', loadedGuest],
      ] as const) {
        if (list[i]) {
          const cardY = padTop + idx * (cardH + gap);
          frames.push({
            slotIndex: frames.length,
            defaultPhotoKey: `${role}:${i}`,
            cardX: padX,
            cardY,
            cardW,
            cardH,
            photoX: padX + polaroidPad.side,
            photoY: cardY + polaroidPad.top,
            photoW,
            photoH,
          });
          idx++;
        }
      }
    }
  } else {
    // stacked
    canvasWidth = 760;
    const cardW = canvasWidth - padX * 2;
    const photoW = cardW - polaroidPad.side * 2;
    const photoH = Math.floor(photoW / frameAspect);
    const cardH = photoH + polaroidPad.top + polaroidPad.chin;
    const sectionGap = gap * 1.8;
    const totalFrames = loadedCreator.length + loadedGuest.length;

    canvasHeight =
      padTop + totalFrames * cardH + (totalFrames - 2) * gap + sectionGap + footerHeight;

    let currentY = padTop;
    for (let i = 0; i < loadedCreator.length; i++) {
      frames.push({
        slotIndex: frames.length,
        defaultPhotoKey: `creator:${i}`,
        cardX: padX,
        cardY: currentY,
        cardW,
        cardH,
        photoX: padX + polaroidPad.side,
        photoY: currentY + polaroidPad.top,
        photoW,
        photoH,
      });
      currentY += cardH + gap;
    }
    currentY += sectionGap - gap;
    for (let i = 0; i < loadedGuest.length; i++) {
      frames.push({
        slotIndex: frames.length,
        defaultPhotoKey: `guest:${i}`,
        cardX: padX,
        cardY: currentY,
        cardW,
        cardH,
        photoX: padX + polaroidPad.side,
        photoY: currentY + polaroidPad.top,
        photoW,
        photoH,
      });
      currentY += cardH + gap;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  // 1. Textured Background
  drawBackgroundTexture(ctx, canvasWidth, canvasHeight, template, bgColor);

  // 2. Outer Decorative Borders
  if (template.decorativeElements === 'sprockets') {
    drawSprocketHoles(ctx, canvasWidth, canvasHeight, '#0E0D0C');
  }

  if (
    hasCustomBorderColor ||
    template.decorativeElements === 'hairline-frame' ||
    template.borderStyle === 'double-rule' ||
    template.decorativeElements === 'gold-foil'
  ) {
    ctx.save();
    ctx.strokeStyle = hasCustomBorderColor
      ? activeBorderColor
      : template.decorativeElements === 'gold-foil'
      ? template.accentColor
      : activeBorderColor;
    ctx.globalAlpha = hasCustomBorderColor
      ? 1
      : template.decorativeElements === 'gold-foil'
      ? 0.85
      : 0.45;
    ctx.lineWidth = hasCustomBorderColor ? Math.max(4, dynamicStrokeW) : 2;
    ctx.strokeRect(18, 18, canvasWidth - 36, canvasHeight - 36);
    if (
      template.borderStyle === 'double-rule' ||
      template.decorativeElements === 'gold-foil'
    ) {
      ctx.lineWidth = 1.5;
      ctx.strokeRect(26, 26, canvasWidth - 52, canvasHeight - 52);
    }
    ctx.restore();
  }

  if (template.decorativeElements === 'botanical') {
    drawBotanicalCorner(ctx, 26, 26, 1, 1, template.accentColor);
    drawBotanicalCorner(ctx, canvasWidth - 26, 26, -1, 1, template.accentColor);
    drawBotanicalCorner(ctx, 26, canvasHeight - 26, 1, -1, template.accentColor);
    drawBotanicalCorner(ctx, canvasWidth - 26, canvasHeight - 26, -1, -1, template.accentColor);
  }

  if (template.decorativeElements === 'stars') {
    for (const [sx, sy, sr] of [
      [34, 34, 7],
      [canvasWidth - 36, 40, 6],
      [38, canvasHeight - 44, 6],
      [canvasWidth - 34, canvasHeight - 38, 8],
    ] as const) {
      drawFourPointStar(ctx, sx, sy, sr, template.accentColor);
    }
  }

  if (template.decorativeElements === 'hearts') {
    drawMicroHeart(ctx, 36, 36, 7, template.accentColor);
    drawMicroHeart(ctx, canvasWidth - 36, 36, 7, template.accentColor);
  }

  const photoRadius = resolveCornerRadiusPx(
    customization?.cornerRadius,
    template.borderStyle
  );

  // 3. Draw Photo Cards & Frames
  const frameBoxes: ComposedFrameBox[] = [];
  const isDarkBg = isDarkHex(bgColor);

  for (const frame of frames) {
    const placement = customization?.framePlacements?.[frame.slotIndex];
    // In Heart Guide mode, keep each slot locked to its assigned creator/friend photo while allowing zoom & pan
    const assignedPhotoKey = capabilities.canReassignOrRemovePhotos
      ? placement !== undefined
        ? placement.photoKey
        : frame.defaultPhotoKey
      : frame.defaultPhotoKey;
    const img = resolvePhotoByKey(assignedPhotoKey, loadedCreator, loadedGuest);

    frameBoxes.push({
      slotIndex: frame.slotIndex,
      x: frame.photoX / canvasWidth,
      y: frame.photoY / canvasHeight,
      width: frame.photoW / canvasWidth,
      height: frame.photoH / canvasHeight,
      defaultPhotoKey: frame.defaultPhotoKey,
      assignedPhotoKey,
    });

    if (isPolaroid) {
      ctx.save();
      ctx.shadowColor = 'rgba(28, 27, 25, 0.08)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = template.frameColor;
      ctx.fillRect(frame.cardX, frame.cardY, frame.cardW, frame.cardH);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = activeBorderColor;
      ctx.lineWidth = hasCustomBorderColor ? dynamicStrokeW : 1.5;
      ctx.strokeRect(frame.cardX, frame.cardY, frame.cardW, frame.cardH);
      ctx.restore();
    }

    if (img) {
      drawCoverImage(
        ctx,
        img,
        frame.photoX,
        frame.photoY,
        frame.photoW,
        frame.photoH,
        photoRadius,
        template.photoFilter,
        placement
      );
    } else {
      ctx.save();
      ctx.fillStyle = isDarkBg ? '#262422' : '#E2DDD4';
      ctx.fillRect(frame.photoX, frame.photoY, frame.photoW, frame.photoH);
      ctx.restore();
    }

    if (
      hasCustomBorderColor ||
      (!isPolaroid &&
        (template.borderStyle === 'sharp' || template.borderStyle === 'double-rule'))
    ) {
      ctx.save();
      ctx.strokeStyle = activeBorderColor;
      ctx.lineWidth = isPolaroid ? Math.max(2, dynamicStrokeW * 0.65) : dynamicStrokeW;
      ctx.beginPath();
      if (photoRadius > 0) {
        ctx.roundRect(frame.photoX, frame.photoY, frame.photoW, frame.photoH, photoRadius);
      } else {
        ctx.rect(frame.photoX, frame.photoY, frame.photoW, frame.photoH);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (template.decorativeElements === 'corner-mounts') {
      drawCornerMount(
        ctx,
        frame.photoX,
        frame.photoY,
        frame.photoW,
        frame.photoH,
        template.accentColor
      );
    }

    if (template.decorativeElements === 'washi-tape') {
      drawWashiTape(
        ctx,
        frame.cardX + frame.cardW / 2,
        frame.cardY + 2,
        template.accentColor
      );
    }
  }

  // 4. Text Block (Top or Bottom): Custom Caption, Message, Names & Date
  const textAreaTop = textPosition === 'top' ? basePadTop : canvasHeight - footerHeight;
  const hasBottomText = textPosition === 'bottom';
  ctx.save();

  if (hasBottomText || textPosition === 'top') {
    ctx.strokeStyle = activeBorderColor;
    ctx.globalAlpha = hasCustomBorderColor ? 0.75 : 0.3;
    ctx.lineWidth = hasCustomBorderColor ? 2 : 1;
    ctx.beginPath();
    if (textPosition === 'top') {
      ctx.moveTo(padX, textAreaTop + textBlockHeight - 16);
      ctx.lineTo(canvasWidth - padX, textAreaTop + textBlockHeight - 16);
    } else {
      ctx.moveTo(padX, textAreaTop + 18);
      ctx.lineTo(canvasWidth - padX, textAreaTop + 18);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const anchorX =
    textAlign === 'left' ? padX : textAlign === 'right' ? canvasWidth - padX : canvasWidth / 2;
  ctx.textAlign = textAlign;

  let cursorY = textAreaTop + (textPosition === 'top' ? 38 : 56);

  // Custom Caption (only when user provides one)
  if (hasCaption) {
    ctx.fillStyle = textColor;
    const capPx = Math.round(
      (fontStyle === 'serif' || fontStyle === 'handwritten' ? 36 : 24) * sizeScale
    );
    ctx.font =
      fontStyle === 'serif' || fontStyle === 'handwritten'
        ? `${capPx}px ${getFontFamily(fontStyle, true)}`
        : `600 ${capPx}px ${getFontFamily(fontStyle)}`;
    ctx.fillText(customization!.caption!.trim(), anchorX, cursorY);
    cursorY += Math.round(36 * sizeScale);
  }

  // Participant Names
  const displayNames =
    customization?.customNames?.trim() ||
    (guestName ? `${creatorName}  &  ${guestName}` : creatorName);
  ctx.fillStyle = textColor;
  const namePx = Math.round(
    (fontStyle === 'serif' ? 38 : fontStyle === 'handwritten' ? 42 : 26) * sizeScale
  );
  ctx.font =
    fontStyle === 'serif' || fontStyle === 'handwritten'
      ? `${namePx}px ${getFontFamily(fontStyle, true)}`
      : `600 ${namePx}px ${getFontFamily(fontStyle)}`;
  ctx.fillText(displayNames, anchorX, cursorY);
  cursorY += Math.round(32 * sizeScale);

  // Optional short message
  if (hasMessage) {
    ctx.fillStyle = template.mutedTextColor;
    ctx.font = `${Math.round(16 * sizeScale)}px ${getFontFamily('sans')}`;
    ctx.fillText(customization!.message!.trim(), anchorX, cursorY);
    cursorY += Math.round(24 * sizeScale);
  }

  // Session Date
  if (showDate) {
    const formattedDate = new Date(sessionDate)
      .toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      })
      .toUpperCase();

    ctx.fillStyle = template.mutedTextColor;
    ctx.font = `500 ${Math.round(13 * sizeScale)}px "JetBrains Mono", monospace`;
    ctx.fillText(formattedDate, anchorX, cursorY);
  }

  ctx.restore();

  // 5. Permanent Watermark (always rendered on every template & export)
  drawPermanentWatermark(ctx, canvasWidth, canvasHeight, bgColor);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export collage PNG'))),
      'image/png',
      1.0
    );
  });

  const dataUrl = canvas.toDataURL('image/png');

  return {
    blob,
    dataUrl,
    width: canvasWidth,
    height: canvasHeight,
    frameBoxes,
  };
}
