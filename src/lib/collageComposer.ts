import type {
  PhotoArrangement,
  PhotoSpacing,
  PhotoboothTemplate,
  TemplateCustomization,
} from '../types/photobooth';

export interface CollageComposeOptions {
  creatorName: string;
  guestName: string;
  creatorPhotos: string[];
  guestPhotos: string[];
  template: PhotoboothTemplate;
  sessionDate: string;
  customization?: TemplateCustomization;
}

export interface ComposedCollageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dWidth: number,
  dHeight: number,
  radius: number,
  filter: PhotoboothTemplate['photoFilter']
) {
  ctx.save();

  // Rounded or sharp clip path
  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(dx, dy, dWidth, dHeight, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(dx, dy, dWidth, dHeight);
    ctx.clip();
  }

  // Apply filter
  if (filter === 'grayscale') {
    ctx.filter = 'grayscale(100%) contrast(1.12)';
  } else if (filter === 'warm-film') {
    ctx.filter = 'sepia(18%) contrast(1.06) saturate(0.92)';
  } else if (filter === 'soft-pastel') {
    ctx.filter = 'brightness(1.04) contrast(0.95) saturate(0.9)';
  }

  const imgRatio = img.width / img.height;
  const targetRatio = dWidth / dHeight;

  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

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
  const size = 18;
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
      return { gap: 32, padX: 64, padTop: 72 };
    case 'balanced':
    default:
      return { gap: 24, padX: 52, padTop: 60 };
  }
}

function getFontFamily(style: PhotoboothTemplate['fontStyle'], display = false): string {
  if (style === 'mono') {
    return '"JetBrains Mono", ui-monospace, monospace';
  }
  if (style === 'serif') {
    return display
      ? '"Instrument Serif", Georgia, serif'
      : '"Albert Sans", -apple-system, sans-serif';
  }
  return '"Albert Sans", -apple-system, sans-serif';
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
    sessionDate,
    customization,
  } = options;

  const [loadedCreator, loadedGuest] = await Promise.all([
    Promise.all(creatorPhotos.map(loadImage)),
    Promise.all(guestPhotos.map(loadImage)),
  ]);

  const count = Math.max(loadedCreator.length, loadedGuest.length);
  const arrangement: PhotoArrangement =
    customization?.arrangement ?? template.defaultArrangement;
  const spacing: PhotoSpacing = customization?.spacing ?? template.spacing;
  const bgColor = customization?.backgroundColor || template.backgroundColor;

  const { gap, padX: basePadX, padTop } = getSpacingPx(spacing);
  const padX = template.decorativeElements === 'sprockets' ? basePadX + 22 : basePadX;
  const footerHeight = template.borderStyle === 'polaroid' ? 170 : 140;

  let canvasWidth = 1080;
  let canvasHeight = 1400;

  // Frame dimensions
  const frameAspect = 4 / 3; // 4:3 crisp photobooth frame

  interface PlacedFrame {
    img: HTMLImageElement;
    x: number;
    y: number;
    w: number;
    h: number;
    label?: string;
  }

  const frames: PlacedFrame[] = [];

  if (arrangement === 'side-by-side') {
    const colGap = gap;
    const frameW = Math.floor((canvasWidth - padX * 2 - colGap) / 2);
    const frameH = Math.floor(frameW / frameAspect);

    canvasHeight = padTop + count * frameH + (count - 1) * gap + footerHeight;

    for (let i = 0; i < count; i++) {
      const y = padTop + i * (frameH + gap);
      if (loadedCreator[i]) {
        frames.push({ img: loadedCreator[i], x: padX, y, w: frameW, h: frameH });
      }
      if (loadedGuest[i]) {
        frames.push({
          img: loadedGuest[i],
          x: padX + frameW + colGap,
          y,
          w: frameW,
          h: frameH,
        });
      }
    }
  } else if (arrangement === 'interleaved') {
    canvasWidth = 760;
    const frameW = canvasWidth - padX * 2;
    const frameH = Math.floor(frameW / frameAspect);
    const totalFrames = loadedCreator.length + loadedGuest.length;

    canvasHeight = padTop + totalFrames * frameH + (totalFrames - 1) * gap + footerHeight;

    let idx = 0;
    for (let i = 0; i < count; i++) {
      if (loadedCreator[i]) {
        frames.push({
          img: loadedCreator[i],
          x: padX,
          y: padTop + idx * (frameH + gap),
          w: frameW,
          h: frameH,
        });
        idx++;
      }
      if (loadedGuest[i]) {
        frames.push({
          img: loadedGuest[i],
          x: padX,
          y: padTop + idx * (frameH + gap),
          w: frameW,
          h: frameH,
        });
        idx++;
      }
    }
  } else {
    // stacked: User 1 top block, User 2 bottom block
    canvasWidth = 760;
    const frameW = canvasWidth - padX * 2;
    const frameH = Math.floor(frameW / frameAspect);
    const sectionGap = gap * 1.8;
    const totalFrames = loadedCreator.length + loadedGuest.length;

    canvasHeight =
      padTop + totalFrames * frameH + (totalFrames - 2) * gap + sectionGap + footerHeight;

    let currentY = padTop;
    for (let i = 0; i < loadedCreator.length; i++) {
      frames.push({ img: loadedCreator[i], x: padX, y: currentY, w: frameW, h: frameH });
      currentY += frameH + gap;
    }
    currentY += sectionGap - gap;
    for (let i = 0; i < loadedGuest.length; i++) {
      frames.push({ img: loadedGuest[i], x: padX, y: currentY, w: frameW, h: frameH });
      currentY += frameH + gap;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  // Background fill
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Subtle inner card matte for polaroid / scrapbook / classic
  if (template.borderStyle === 'polaroid') {
    ctx.fillStyle = template.surfaceColor;
    ctx.fillRect(24, 24, canvasWidth - 48, canvasHeight - 48);
  }

  // Sprocket holes for Vintage Film
  if (template.decorativeElements === 'sprockets') {
    drawSprocketHoles(ctx, canvasWidth, canvasHeight, '#0E0D0C');
  }

  // Hairline outer frame
  if (template.decorativeElements === 'hairline-frame') {
    ctx.save();
    ctx.strokeStyle = template.borderColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, canvasWidth - 36, canvasHeight - 36);
    ctx.restore();
  }

  const radius = template.borderStyle === 'soft' ? 14 : 0;

  // Draw all photo frames
  for (const frame of frames) {
    // Frame border
    if (template.borderStyle === 'sharp' || template.borderStyle === 'polaroid') {
      ctx.save();
      ctx.strokeStyle = template.borderColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(frame.x - 1, frame.y - 1, frame.w + 2, frame.h + 2);
      ctx.restore();
    }

    drawCoverImage(
      ctx,
      frame.img,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      radius,
      template.photoFilter
    );

    if (template.decorativeElements === 'corner-mounts') {
      drawCornerMount(ctx, frame.x, frame.y, frame.w, frame.h, template.accentColor);
    }
  }

  // Footer: Participant names, optional caption, date, and subtle DuetBooth mark
  const footerTop = canvasHeight - footerHeight;
  ctx.save();

  // Divider line
  ctx.strokeStyle = template.borderColor;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, footerTop + 20);
  ctx.lineTo(canvasWidth - padX, footerTop + 20);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Names
  ctx.fillStyle = template.textColor;
  ctx.textAlign = 'center';
  ctx.font =
    template.fontStyle === 'serif'
      ? `42px ${getFontFamily('serif', true)}`
      : `600 28px ${getFontFamily(template.fontStyle)}`;
  const pairLabel = `${creatorName}  &  ${guestName}`;
  ctx.fillText(pairLabel, canvasWidth / 2, footerTop + 68);

  // Optional custom caption or date + brand
  const formattedDate = new Date(sessionDate).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).toUpperCase();

  ctx.fillStyle = template.mutedTextColor;
  ctx.font = `500 14px "JetBrains Mono", monospace`;
  const subLine = customization?.caption?.trim()
    ? `${customization.caption.trim()}  ·  ${formattedDate}`
    : `DUETBOOTH  ·  ${formattedDate}`;
  ctx.fillText(subLine, canvasWidth / 2, footerTop + 104);

  ctx.restore();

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
  };
}
