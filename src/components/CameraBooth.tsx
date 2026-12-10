import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useCamera } from '../hooks/useCamera';
import { getHeartLayout, getHeartSlotsForRole } from '../templates/heartLayout';
import { getPhotoStyleById } from '../templates/photoStyles';
import type { CapturedPhoto, PhotoCount, PhotoStyleId } from '../types/photobooth';

interface CameraBoothProps {
  photoCount: PhotoCount;
  participantName: string;
  photoStyle?: PhotoStyleId;
  participantRole?: 'creator' | 'guest';
  initialPhotos?: CapturedPhoto[];
  confirmLabel?: string;
  onCameraReady?: () => void;
  onConfirmPhotos: (photos: CapturedPhoto[]) => Promise<void> | void;
  onProgressChange?: (capturedCount: number, isReviewing: boolean) => void;
  isSubmitting?: boolean;
}

export function CameraBooth({
  photoCount,
  participantName,
  photoStyle = 'free-style',
  participantRole = 'creator',
  initialPhotos = [],
  confirmLabel = 'Confirm & Submit Pictures',
  onCameraReady,
  onConfirmPhotos,
  onProgressChange,
  isSubmitting = false,
}: CameraBoothProps) {
  const {
    setVideoRef,
    isStreaming,
    isStarting,
    facingMode,
    canSwitchCamera,
    error,
    startCamera,
    ensureCameraActive,
    switchCamera,
    captureFrame,
    releaseCamera,
  } = useCamera();

  const [photos, setPhotos] = useState<CapturedPhoto[]>(initialPhotos);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null);
  const [showShutter, setShowShutter] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const readyNotifiedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) {
        window.clearInterval(countdownTimerRef.current);
      }
      releaseCamera();
    };
  }, [releaseCamera]);

  useEffect(() => {
    if (isStreaming && !readyNotifiedRef.current) {
      readyNotifiedRef.current = true;
      onCameraReady?.();
    }
  }, [isStreaming, onCameraReady]);

  const allCaptured = photos.length === photoCount && retakeIndex === null;

  // Preserve valid captured photos and trim only excess placeholders if photoCount changes
  useEffect(() => {
    setPhotos((prev) =>
      prev.length > photoCount ? prev.slice(0, photoCount) : prev
    );
    setRetakeIndex((prev) =>
      prev !== null && prev >= photoCount ? null : prev
    );
  }, [photoCount]);

  // Turn off camera hardware on Review Your Frames; restore live camera when capturing or retaking
  useEffect(() => {
    if (allCaptured) {
      releaseCamera();
    } else {
      void ensureCameraActive(facingMode);
    }
  }, [allCaptured, ensureCameraActive, facingMode, releaseCamera]);

  useEffect(() => {
    onProgressChange?.(photos.length, allCaptured);
  }, [photos.length, allCaptured, onProgressChange]);

  useEffect(() => {
    if (photos.length === 0 || isSubmitting) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [photos.length, isSubmitting]);

  const triggerCaptureSequence = useCallback(() => {
    if (!isStreaming || countdown !== null) return;
    if (photos.length >= photoCount && retakeIndex === null) return;

    let remaining = 3;
    setCountdown(remaining);

    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
      } else {
        if (countdownTimerRef.current) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        setShowShutter(true);
        window.setTimeout(() => setShowShutter(false), 380);

        void captureFrame().then((frame) => {
          if (!frame) return;
          setPhotos((prev) => {
            if (retakeIndex !== null) {
              const next = [...prev];
              next[retakeIndex] = {
                id: `${Date.now()}-${retakeIndex}`,
                dataUrl: frame.dataUrl,
                blob: frame.blob,
                order: retakeIndex + 1,
              };
              return next;
            }
            const nextOrder = prev.length + 1;
            return [
              ...prev,
              {
                id: `${Date.now()}-${nextOrder}`,
                dataUrl: frame.dataUrl,
                blob: frame.blob,
                order: nextOrder,
              },
            ];
          });
          setRetakeIndex(null);
        });
      }
    }, 900);
  }, [isStreaming, countdown, photos.length, photoCount, retakeIndex, captureFrame]);

  const handleRetakePhoto = (idx: number) => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    const wasAllCaptured = allCaptured;
    setCountdown(null);
    setRetakeIndex(idx);
    if (!wasAllCaptured) {
      void ensureCameraActive(facingMode);
    }
  };

  const handleDeletePhoto = (indexToDelete: number) => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
    setPhotos((prev) =>
      prev
        .filter((_, idx) => idx !== indexToDelete)
        .map((item, idx) => ({ ...item, order: idx + 1 }))
    );
    if (retakeIndex === indexToDelete) {
      setRetakeIndex(null);
    }
    void ensureCameraActive(facingMode);
  };

  const handleConfirm = async () => {
    if (photos.length !== photoCount) return;
    setSubmitError(null);
    try {
      releaseCamera();
      await onConfirmPhotos(photos);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to upload photos. Please retry.'
      );
    }
  };

  const styleDef = getPhotoStyleById(photoStyle);
  const activeFrameIdx = retakeIndex !== null ? retakeIndex : photos.length;

  const isTogetherHeart = photoStyle === 'together-heart';
  const halfLabel =
    participantRole === 'creator' ? 'Left Half Heart' : 'Right Half Heart';

  const previewColumns = photoCount >= 4 ? 2 : 1;
  const previewCardWidth =
    photoCount === 2
      ? 'min(100%, calc(22dvh * 4 / 3))'
      : photoCount === 3
      ? 'min(100%, calc(14.5dvh * 4 / 3))'
      : '100%';

  const renderFrameCard = (idx: number, compactTray = false) => {
    const photo = photos[idx];
    const isBeingRetaken = retakeIndex === idx;
    const isNextSlot = !allCaptured && retakeIndex === null && idx === photos.length;

    return (
      <div
        key={`slot-${idx}`}
        className={`relative border transition-colors ${
          compactTray ? 'frame-preview-item' : ''
        } ${
          isBeingRetaken || isNextSlot
            ? 'border-[var(--color-ink)] ring-1 ring-[var(--color-ink)]'
            : 'border-[var(--color-hairline)]'
        } bg-[var(--color-surface)]`}
      >
        <div className="frame-preview-card bg-[var(--color-stone-warm)]">
          {photo ? (
            <button
              type="button"
              onClick={() => handleRetakePhoto(idx)}
              disabled={countdown !== null || isSubmitting}
              title={`Click to retake Frame ${idx + 1}`}
              className="group relative block h-full w-full text-left disabled:opacity-60"
            >
              <img
                src={photo.dataUrl}
                alt={`Captured frame ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 font-mono text-[10px] uppercase tracking-wider text-white opacity-0 transition-all group-hover:bg-black/45 group-hover:opacity-100">
                Retake
              </span>
            </button>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center text-[var(--color-ink-muted)]">
              <span className="font-mono text-[11px] tracking-wider">
                FRAME {idx + 1}
              </span>
            </div>
          )}
        </div>

        {photo && (
          <div className="flex items-center justify-between border-t border-[var(--color-hairline)] px-2 py-1">
            <button
              type="button"
              onClick={() => handleRetakePhoto(idx)}
              disabled={countdown !== null || isSubmitting}
              className="inline-flex items-center gap-1 py-0.5 text-[11px] font-medium text-[var(--color-ink)] hover:underline disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              Retake
            </button>
            <button
              type="button"
              onClick={() => handleDeletePhoto(idx)}
              disabled={countdown !== null || isSubmitting}
              aria-label={`Delete frame ${idx + 1}`}
              className="inline-flex items-center gap-1 py-0.5 text-[11px] text-[var(--color-ink-muted)] hover:text-red-700 disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" />
              Delete
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full">
      {/* REVIEW YOUR FRAMES (camera is OFF) */}
      {allCaptured ? (
        <div className="mx-auto max-w-4xl">
          <div className="mb-4">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              {participantName} · Photo {photoCount} of {photoCount}
              {isTogetherHeart
                ? ` · ${halfLabel}`
                : photoStyle !== 'free-style'
                ? ` · ${styleDef.name}`
                : ''}
            </p>
            <h2 className="mt-0.5 font-serif text-2xl leading-tight text-[var(--color-ink)] sm:text-3xl">
              Review Your Frames
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: photoCount }).map((_, idx) =>
              renderFrameCard(idx, false)
            )}
          </div>
        </div>
      ) : (
        /* ACTIVE CAPTURE: Aligned Two-Column Studio Workspace */
        <div className="grid gap-5 md:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.85fr)] md:items-start lg:gap-8">
          {/* LEFT COLUMN — Primary Camera Workspace */}
          <div className="flex flex-col items-start">
            {/* Left Column Heading Row — flush left with camera & navbar */}
            <div className="mb-3 flex min-h-[48px] w-full max-w-[640px] flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                  {participantName} · Photo {Math.min(photos.length + 1, photoCount)} of{' '}
                  {photoCount}
                  {isTogetherHeart
                    ? ` · ${halfLabel}`
                    : photoStyle !== 'free-style'
                    ? ` · ${styleDef.name}`
                    : ''}
                </p>
                <h2 className="mt-0.5 font-serif text-xl leading-tight text-[var(--color-ink)] sm:text-2xl">
                  {retakeIndex !== null
                    ? `Retaking Frame ${retakeIndex + 1}`
                    : `Strike a Pose — Frame ${photos.length + 1} of ${photoCount}`}
                </h2>
              </div>

              {canSwitchCamera && (
                <button
                  type="button"
                  onClick={() => void switchCamera()}
                  disabled={isStarting || countdown !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] disabled:opacity-50"
                >
                  <SwitchCamera className="h-3.5 w-3.5" />
                  <span>{facingMode === 'user' ? 'Rear Camera' : 'Front Camera'}</span>
                </button>
              )}
            </div>

            {/* Camera Card — flush left, max-w-640px, viewport-clamped 4:3 */}
            <div className="w-[min(100%,640px,calc(44dvh*4/3))] overflow-hidden border border-[var(--color-ink)] bg-[#141312] md:w-[min(100%,640px,calc(54dvh*4/3))]">
              <div className="relative aspect-[4/3] w-full">
            <video
              ref={setVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              } ${isStreaming ? 'opacity-100' : 'opacity-0'}`}
            />

            {/* Dynamic Collaborative Heart Pose Overlay (4, 6, or 8 total frames) */}
            {isStreaming &&
              (isTogetherHeart || photoStyle === 'guided-heart-pose') &&
              (() => {
                const heartLayout = getHeartLayout(photoCount);
                const roleSlots = getHeartSlotsForRole(photoCount, participantRole);
                const activeSlot =
                  roleSlots[Math.min(activeFrameIdx, roleSlots.length - 1)];

                return (
                  <div
                    className="pointer-events-none absolute inset-0"
                    aria-hidden="true"
                  >
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                      fill="none"
                    >
                      <path
                        d={activeSlot.guidePath}
                        stroke="rgba(255,255,255,0.82)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeDasharray="4 3"
                      />
                    </svg>

                    {/* Dynamic 2x2 (4F), 3x2 (6F), or 4x2 (8F) Heart Mini-Map */}
                    <div className="absolute right-3 top-3 flex items-center gap-2 rounded bg-black/60 p-2 backdrop-blur-[2px]">
                      <div
                        className="grid w-10 grid-cols-2 gap-0.5"
                        style={{
                          gridTemplateRows: `repeat(${heartLayout.rows}, minmax(0, 1fr))`,
                        }}
                      >
                        {heartLayout.slots.map((slot) => {
                          const isOwn = slot.role === participantRole;
                          const isActive =
                            isOwn &&
                            slot.photoIndex ===
                              Math.min(activeFrameIdx, roleSlots.length - 1);
                          const isDone = isOwn && slot.photoIndex < photos.length;
                          return (
                            <div
                              key={slot.slotIndex}
                              className={`flex h-3.5 items-center justify-center font-mono text-[7px] ${
                                isActive
                                  ? 'bg-white font-bold text-black'
                                  : isDone
                                  ? 'bg-emerald-500/85 text-white'
                                  : isOwn
                                  ? 'bg-white/25 text-white/85'
                                  : 'bg-white/10 text-white/45'
                              }`}
                            >
                              {slot.shortLabel}
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-mono text-[10px] text-white/95">
                          {activeSlot.label}
                        </span>
                        <span className="font-mono text-[9px] text-white/70">
                          {halfLabel} · {heartLayout.totalFrames}F
                        </span>
                      </div>
                    </div>

                    {/* Instruction Pill */}
                    <div className="absolute inset-x-4 bottom-3 flex justify-center">
                      <span className="rounded-full bg-black/60 px-3.5 py-1 text-center text-xs text-white/95 backdrop-blur-[2px]">
                        {activeSlot.instruction}
                      </span>
                    </div>
                  </div>
                );
              })()}

            {/* Framing corner ticks for Free Style */}
            {isStreaming && photoStyle === 'free-style' && (
              <div className="pointer-events-none absolute inset-4">
                <span className="absolute left-0 top-0 h-5 w-5 border-l border-t border-white/50" />
                <span className="absolute right-0 top-0 h-5 w-5 border-r border-t border-white/50" />
                <span className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-white/50" />
                <span className="absolute bottom-0 right-0 h-5 w-5 border-b border-r border-white/50" />
              </div>
            )}

            {/* Loading state — never leave a blank black screen while initializing or reattaching */}
            {(isStarting || (!isStreaming && !error)) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#141312] text-white">
                <RefreshCw className="h-6 w-6 animate-spin" />
                <p className="text-sm text-white/80">
                  {isStarting ? 'Starting camera…' : 'Restoring live camera…'}
                </p>
              </div>
            )}

            {/* Camera error state */}
            {error && !isStarting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1C1B19] p-6 text-center text-white">
                <AlertCircle className="mb-3 h-8 w-8 text-[var(--color-blush)]" />
                <p className="max-w-md text-base font-medium">{error.message}</p>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode, true)}
                  className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-linen)] px-6 text-sm font-medium text-[var(--color-ink)] transition-opacity hover:opacity-90"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Camera Access
                </button>
              </div>
            )}

            {/* Countdown overlay */}
            {countdown !== null && (
              <div
                className="absolute inset-0 flex items-center justify-center bg-black/30"
                aria-live="assertive"
              >
                <span className="animate-countdown font-serif text-8xl text-white drop-shadow-sm sm:text-9xl">
                  {countdown}
                </span>
              </div>
            )}

            {/* Shutter flash */}
            {showShutter && (
              <div className="animate-shutter pointer-events-none absolute inset-0 bg-white" />
            )}
          </div>

          {/* Camera Control Bar */}
          <div className="flex items-center justify-between border-t border-white/10 bg-[#1C1B19] px-4 py-2.5 text-white">
            <div className="font-mono text-xs text-white/70">
              {retakeIndex !== null ? (
                <button
                  type="button"
                  onClick={() => setRetakeIndex(null)}
                  className="underline underline-offset-4 hover:text-white"
                >
                  Cancel Retake
                </button>
              ) : (
                <span>4:3 · {facingMode === 'user' ? 'Front' : 'Rear'}</span>
              )}
            </div>

            <button
              type="button"
              onClick={triggerCaptureSequence}
              disabled={!isStreaming || countdown !== null}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--color-linen)] px-6 text-sm font-semibold text-[var(--color-ink)] transition-transform active:scale-95 disabled:opacity-40"
            >
              <Camera className="h-4 w-4" />
              <span>
                {countdown !== null
                  ? `Taking in ${countdown}…`
                  : retakeIndex !== null
                  ? 'Retake Frame'
                  : 'Take Photo'}
              </span>
            </button>

            <div className="font-mono text-xs text-white/70">
              {photos.length}/{photoCount}
            </div>
          </div>
            </div>
          </div>

          {/* RIGHT COLUMN — Secondary Compact Frame Previews Panel */}
          <aside className="flex flex-col">
            {/* Right Column Heading Row — matches Left Column Heading Row height so both cards start at exact same Y */}
            <div className="mb-3 flex min-h-[48px] items-end justify-between border-b border-transparent pb-0.5">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                  Session Strip
                </p>
                <h3 className="mt-0.5 font-serif text-lg leading-tight text-[var(--color-ink)]">
                  Frame Previews
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                {photos.length}/{photoCount} captured
              </span>
            </div>

            <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-3">
              <div
                className="frame-preview-grid"
                style={
                  {
                    '--preview-columns': previewColumns,
                    '--preview-card-width': previewCardWidth,
                  } as React.CSSProperties
                }
              >
                {Array.from({ length: photoCount }).map((_, idx) =>
                  renderFrameCard(idx, true)
                )}
              </div>
              <p className="mt-2.5 font-mono text-[10px] text-[var(--color-ink-muted)]">
                {isTogetherHeart
                  ? `Your ${halfLabel.toLowerCase()} (${photoCount} frames). Click a captured frame to retake.`
                  : 'Click any captured frame to retake it.'}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Submit Error */}
      {submitError && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-sm text-[var(--color-danger-text)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Confirm Bar */}
      {allCaptured && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-5">
          <div>
            <p className="font-medium text-[var(--color-ink)]">
              All {photoCount} frames captured.
            </p>
            <p className="text-sm text-[var(--color-ink-muted)]">
              {isTogetherHeart
                ? `Retake any frame if you want to adjust your ${halfLabel.toLowerCase()}, or submit your ${photoCount} photos.`
                : 'Retake or delete any frame above, or confirm to upload your photos.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--color-ink)] px-7 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{isSubmitting ? 'Uploading Photos…' : confirmLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
