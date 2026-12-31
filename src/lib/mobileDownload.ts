export type ExportFormat = 'png' | 'jpeg';

export type SavePhotoResult =
  | { ok: true; method: 'download' | 'share-sheet' | 'ios-fallback' | 'cancelled' }
  | { ok: false; error: string };

export type SharePhotoResult =
  | { ok: true; method: 'share-sheet' | 'clipboard' | 'cancelled' }
  | { ok: false; error: string };

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isClassicIos = /iPad|iPhone|iPod/.test(ua);
  const isIpadOsDesktop =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOsDesktop;
}

export function canShareFiles(file: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  try {
    return Boolean(navigator.canShare && navigator.canShare({ files: [file] }));
  } catch {
    return false;
  }
}

/**
 * Generates a verified non-empty Blob in the requested format (PNG or JPEG)
 * directly from the composed PNG Blob/DataURL so no blank canvas is ever exported.
 */
export async function prepareExportBlob(
  pngBlob: Blob | null,
  dataUrl: string | null,
  format: ExportFormat
): Promise<Blob> {
  if (format === 'png' && pngBlob && pngBlob.size > 0) {
    return pngBlob;
  }

  if (!dataUrl) {
    throw new Error('Photo is still rendering. Please wait a moment and try again.');
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('Unable to load the finished photobooth image for export.'));
    el.src = dataUrl;
  });

  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('Exported image dimensions were empty. Please try again.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas export is unavailable in this browser.');
  }

  if (format === 'jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);

  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpeg' ? 0.92 : undefined;

  const exported = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), mimeType, quality)
  );

  if (!exported || exported.size === 0) {
    throw new Error('Unable to generate photo file. Please try again.');
  }

  return exported;
}

/**
 * Mobile-safe photo save handler supporting Android Chrome, iOS Safari/Chrome,
 * iPad Safari, and Desktop browsers.
 *
 * - Never revokes Blob URLs synchronously (waits 60s so mobile download managers complete).
 * - On iOS, prefers native Web Share Sheet (Save Image) and falls back to opening the
 *   image in a new tab / Save-to-Photos preview when file sharing is unsupported.
 */
export async function savePhotoMobileSafe(
  blob: Blob,
  filename: string,
  title: string
): Promise<SavePhotoResult> {
  if (!blob || blob.size === 0) {
    return { ok: false, error: 'Unable to generate photo. Please try again.' };
  }

  const mimeType = blob.type || (filename.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
  const file = new File([blob], filename, { type: mimeType });

  // iOS Safari / iOS Chrome ignore <a download> for blob URLs: use native Share Sheet first
  if (isIosDevice()) {
    if (canShareFiles(file)) {
      try {
        await navigator.share({
          files: [file],
          title,
        });
        return { ok: true, method: 'share-sheet' };
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') {
          return { ok: true, method: 'cancelled' };
        }
        // Fall through to open-in-new-tab + inline Save-to-Photos fallback
      }
    }

    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { ok: true, method: 'ios-fallback' };
  }

  // Android Chrome, Android browsers, and Desktop browsers: direct Blob URL download
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();

    // Keep object URL alive for 60s so mobile download managers finish reading the stream
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { ok: true, method: 'download' };
  } catch {
    return {
      ok: false,
      error: 'Could not start download. Try Share Photo or tap Try Again.',
    };
  }
}

/**
 * Opens the native device Share Sheet with the actual photo file when supported,
 * falling back to copying the session link on browsers without file sharing.
 */
export async function sharePhotoMobileSafe(
  blob: Blob,
  filename: string,
  title: string,
  text: string
): Promise<SharePhotoResult> {
  if (!blob || blob.size === 0) {
    return { ok: false, error: 'Photo is not ready to share yet.' };
  }

  const mimeType = blob.type || (filename.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
  const file = new File([blob], filename, { type: mimeType });

  if (canShareFiles(file)) {
    try {
      await navigator.share({
        files: [file],
        title,
        text,
      });
      return { ok: true, method: 'share-sheet' };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        return { ok: true, method: 'cancelled' };
      }
    }
  }

  try {
    await navigator.clipboard.writeText(window.location.href);
    return { ok: true, method: 'clipboard' };
  } catch {
    return {
      ok: false,
      error: 'Native sharing is not supported in this browser. Use Save Photo instead.',
    };
  }
}
