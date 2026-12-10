import type {
  BorderThickness,
  FontSize,
  FontStyle,
  PhotoArrangement,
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
  filter: PhotoboothTemplate['photoFilter']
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

  const count = Math.max(loadedCreator.length, loadedGuest.length);
  const arrangement: PhotoArrangement =
    customization?.arrangement ?? template.defaultArrangement;
  const spacing: PhotoSpacing = customization?.spacing ?? template.spacing;
  const thickness: BorderThickness =
    customization?.borderThickness ?? template.borderThickness;
  const bgColor = customization?.backgroundColor || template.backgroundColor;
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
    img: HTMLImageElement;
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

  if (photoStyle === 'guided-heart-pose' && loadedCreator.length === 4) {
    // Tight 2x2 rectangular grid(s) so each participant's 4 hand-pose quadrants connect seamlessly
    const seam = 4;
    const hasGuestGrid = loadedGuest.length === 4;
    if (hasGuestGrid && arrangement !== 'stacked') {
      canvasWidth = 1280;
      const gridGap = gap;
      const singleGridW = Math.floor((canvasWidth - padX * 2 - gridGap) / 2);
      const cellW = Math.floor((singleGridW - seam) / 2);
      const cellH = Math.floor(cellW / frameAspect);
      const gridH = cellH * 2 + seam;
      const cardH = gridH + polaroidPad.top + polaroidPad.chin;
      canvasHeight = padTop + cardH + footerHeight;

      const grids = [
        { list: loadedCreator, startX: padX },
        { list: loadedGuest, startX: padX + singleGridW + gridGap },
      ];
      for (const { list, startX } of grids) {
        for (let idx = 0; idx < 4; idx++) {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = startX + polaroidPad.side + col * (cellW + seam);
          const y = padTop + polaroidPad.top + row * (cellH + seam);
          frames.push({
            img: list[idx],
            cardX: x,
            cardY: y,
            cardW: cellW,
            cardH: cellH,
            photoX: x,
            photoY: y,
            photoW: cellW,
            photoH: cellH,
          });
        }
      }
    } else {
      canvasWidth = 860;
      const gridW = canvasWidth - padX * 2;
      const cellW = Math.floor((gridW - seam) / 2);
      const cellH = Math.floor(cellW / frameAspect);
      const gridH = cellH * 2 + seam;
      const numGrids = hasGuestGrid ? 2 : 1;
      const gridGap = gap;
      canvasHeight = padTop + numGrids * gridH + (numGrids - 1) * gridGap + footerHeight;

      const grids = hasGuestGrid ? [loadedCreator, loadedGuest] : [loadedCreator];
      grids.forEach((list, gIdx) => {
        const startY = padTop + gIdx * (gridH + gridGap);
        for (let idx = 0; idx < 4; idx++) {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = padX + col * (cellW + seam);
          const y = startY + row * (cellH + seam);
          frames.push({
            img: list[idx],
            cardX: x,
            cardY: y,
            cardW: cellW,
            cardH: cellH,
            photoX: x,
            photoY: y,
            photoW: cellW,
            photoH: cellH,
          });
        }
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
          img: loadedCreator[i],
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
          img: loadedGuest[i],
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
      for (const list of [loadedCreator, loadedGuest]) {
        if (list[i]) {
          const cardY = padTop + idx * (cardH + gap);
          frames.push({
            img: list[i],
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
        img: loadedCreator[i],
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
        img: loadedGuest[i],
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
    template.decorativeElements === 'hairline-frame' ||
    template.borderStyle === 'double-rule' ||
    template.decorativeElements === 'gold-foil'
  ) {
    ctx.save();
    ctx.strokeStyle =
      template.decorativeElements === 'gold-foil'
        ? template.accentColor
        : template.borderColor;
    ctx.globalAlpha = template.decorativeElements === 'gold-foil' ? 0.85 : 0.4;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, canvasWidth - 36, canvasHeight - 36);
    if (
      template.borderStyle === 'double-rule' ||
      template.decorativeElements === 'gold-foil'
    ) {
      ctx.lineWidth = 1;
      ctx.strokeRect(25, 25, canvasWidth - 50, canvasHeight - 50);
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

  const photoRadius = template.borderStyle === 'soft' ? 12 : 0;

  // 3. Draw Photo Cards & Frames
  for (const frame of frames) {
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
      ctx.strokeStyle = template.borderColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(frame.cardX, frame.cardY, frame.cardW, frame.cardH);
      ctx.restore();
    } else if (template.borderStyle === 'sharp' || template.borderStyle === 'double-rule') {
      ctx.save();
      ctx.strokeStyle = template.borderColor;
      ctx.lineWidth = thickness === 'thick' ? 3 : thickness === 'thin' ? 1 : 2;
      ctx.strokeRect(frame.photoX - 1, frame.photoY - 1, frame.photoW + 2, frame.photoH + 2);
      ctx.restore();
    }

    drawCoverImage(
      ctx,
      frame.img,
      frame.photoX,
      frame.photoY,
      frame.photoW,
      frame.photoH,
      photoRadius,
      template.photoFilter
    );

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
    ctx.strokeStyle = template.borderColor;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1;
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
  };
}
