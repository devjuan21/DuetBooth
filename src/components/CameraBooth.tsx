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
import { getPhotoStyleById } from '../templates/photoStyles';
import type { CapturedPhoto, PhotoCount, PhotoStyleId } from '../types/photobooth';

interface CameraBoothProps {
  photoCount: PhotoCount;
  participantName: string;
  photoStyle?: PhotoStyleId;
  initialPhotos?: CapturedPhoto[];
  confirmLabel?: string;
  onCameraReady?: () => void;
  onConfirmPhotos: (photos: CapturedPhoto[]) => Promise<void> | void;
  onProgressChange?: (capturedCount: number, isReviewing: boolean) => void;
  isSubmitting?: boolean;
}

const HEART_POSE_GUIDES = [
  {
    quadrant: 'Top-Left (1/4)',
    instruction: 'Form the left upper arch with your hands near the bottom-right',
    path: 'M 26 96 C 24 64, 58 58, 92 92',
  },
  {
    quadrant: 'Top-Right (2/4)',
    instruction: 'Form the right upper arch with your hands near the bottom-left',
    path: 'M 8 92 C 42 58, 76 64, 74 96',
  },
  {
    quadrant: 'Bottom-Left (3/4)',
    instruction: 'Angle your hands above your head from top-left toward bottom-right',
    path: 'M 14 6 L 94 42',
  },
  {
    quadrant: 'Bottom-Right (4/4)',
    instruction: 'Angle your hands above your head from top-right toward bottom-left',
    path: 'M 86 6 L 6 42',
  },
] as const;

export function CameraBooth({
  photoCount,
  participantName,
  photoStyle = 'free-style',
  initialPhotos = [],
  confirmLabel = 'Confirm & Submit Pictures',
  onCameraReady,
  onConfirmPhotos,
  onProgressChange,
  isSubmitting = false,
}: CameraBoothProps) {
  const {
    videoRef,
    isStreaming,
    isStarting,
    facingMode,
    canSwitchCamera,
    error,
    startCamera,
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
    if (initialPhotos.length < photoCount) {
      void startCamera('user');
    }
    return () => {
      if (countdownTimerRef.current) {
        window.clearInterval(countdownTimerRef.current);
      }
      releaseCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isStreaming && !readyNotifiedRef.current) {
      readyNotifiedRef.current = true;
      onCameraReady?.();
    }
  }, [isStreaming, onCameraReady]);

  const allCaptured = photos.length === photoCount && retakeIndex === null;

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

  const handleDeletePhoto = (indexToDelete: number) => {
    setPhotos((prev) =>
      prev
        .filter((_, idx) => idx !== indexToDelete)
        .map((item, idx) => ({ ...item, order: idx + 1 }))
    );
    if (retakeIndex === indexToDelete) {
      setRetakeIndex(null);
    }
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
      void startCamera(facingMode);
    }
  };

  const styleDef = getPhotoStyleById(photoStyle);
  const activeFrameIdx = retakeIndex !== null ? retakeIndex : photos.length;

  return (
    <div className="mx-auto w-full max-w-4xl">
      {/* Header bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            {participantName} · Photo {Math.min(photos.length + 1, photoCount)} of{' '}
            {photoCount}
            {photoStyle !== 'free-style' ? ` · ${styleDef.name}` : ''}
          </p>
          <h2 className="font-serif text-2xl text-[var(--color-ink)] sm:text-3xl">
            {retakeIndex !== null
              ? `Retaking Frame ${retakeIndex + 1}`
              : allCaptured
              ? 'Review Your Frames'
              : `Strike a Pose — Frame ${photos.length + 1} of ${photoCount}`}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {canSwitchCamera && !allCaptured && (
            <button
              type="button"
              onClick={() => void switchCamera()}
              disabled={isStarting || countdown !== null}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] disabled:opacity-50"
            >
              <SwitchCamera className="h-4 w-4" />
              <span>{facingMode === 'user' ? 'Rear Camera' : 'Front Camera'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Viewfinder */}
      {!allCaptured && (
        <div className="relative overflow-hidden border border-[var(--color-ink)] bg-[#141312]">
          <div className="relative aspect-[4/3] w-full">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              } ${isStreaming ? 'opacity-100' : 'opacity-0'}`}
            />

            {/* Guided Heart Pose (4 Photos) — Ghosted Hand-Position Overlay */}
            {isStreaming && photoStyle === 'guided-heart-pose' && (() => {
              const guide = HEART_POSE_GUIDES[Math.min(activeFrameIdx, 3)];
              return (
                <div
                  className="pointer-events-none absolute inset-0"
                  aria-hidden="true"
                >
                  {/* Ghosted hand-pose curve for this quadrant (keeps face unobstructed) */}
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                    fill="none"
                  >
                    <path
                      d={guide.path}
                      stroke="rgba(255,255,255,0.78)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray="4 3"
                    />
                  </svg>

                  {/* 2x2 Quadrant Mini-Map in top-right */}
                  <div className="absolute right-3 top-3 flex items-center gap-2 rounded bg-black/55 p-2 backdrop-blur-[2px]">
                    <div className="grid h-9 w-10 grid-cols-2 grid-rows-2 gap-0.5">
                      {[0, 1, 2, 3].map((q) => (
                        <div
                          key={q}
                          className={`flex items-center justify-center font-mono text-[8px] ${
                            q === Math.min(activeFrameIdx, 3)
                              ? 'bg-white text-black font-bold'
                              : q < photos.length
                              ? 'bg-emerald-500/80 text-white'
                              : 'bg-white/20 text-white/75'
                          }`}
                        >
                          {q + 1}
                        </div>
                      ))}
                    </div>
                    <span className="font-mono text-[10px] text-white/90">
                      {guide.quadrant}
                    </span>
                  </div>

                  {/* Instruction Pill */}
                  <div className="absolute inset-x-4 bottom-3 flex justify-center">
                    <span className="rounded-full bg-black/60 px-3.5 py-1 text-center text-xs text-white/95 backdrop-blur-[2px]">
                      {guide.instruction}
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

            {/* Loading state */}
            {isStarting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
                <RefreshCw className="h-6 w-6 animate-spin" />
                <p className="text-sm text-white/80">Requesting camera access…</p>
              </div>
            )}

            {/* Camera error state */}
            {error && !isStarting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1C1B19] p-6 text-center text-white">
                <AlertCircle className="mb-3 h-8 w-8 text-[var(--color-blush)]" />
                <p className="max-w-md text-base font-medium">{error.message}</p>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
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
          <div className="flex items-center justify-between border-t border-white/10 bg-[#1C1B19] px-5 py-4 text-white">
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
              className="inline-flex h-12 items-center gap-2.5 rounded-full bg-[var(--color-linen)] px-7 text-sm font-semibold text-[var(--color-ink)] transition-transform active:scale-95 disabled:opacity-40"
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
      )}

      {/* Captured Gallery */}
      <div className="mt-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: photoCount }).map((_, idx) => {
            const photo = photos[idx];
            const isBeingRetaken = retakeIndex === idx;

            return (
              <div
                key={`slot-${idx}`}
                className={`relative border ${
                  isBeingRetaken
                    ? 'border-[var(--color-ink)] ring-1 ring-[var(--color-ink)]'
                    : 'border-[var(--color-hairline)]'
                } bg-[var(--color-surface-subtle)]`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--color-stone-warm)]">
                  {photo ? (
                    <img
                      src={photo.dataUrl}
                      alt={`Captured frame ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-[var(--color-ink-muted)]">
                      <span className="font-mono text-xs">FRAME {idx + 1}</span>
                    </div>
                  )}
                </div>

                {photo && (
                  <div className="flex items-center justify-between border-t border-[var(--color-hairline)] px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRetakeIndex(idx);
                        if (!isStreaming) void startCamera(facingMode);
                      }}
                      disabled={countdown !== null || isSubmitting}
                      className="inline-flex items-center gap-1 py-1 text-xs font-medium text-[var(--color-ink)] hover:underline disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Retake
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(idx)}
                      disabled={countdown !== null || isSubmitting}
                      aria-label={`Delete frame ${idx + 1}`}
                      className="inline-flex items-center gap-1 py-1 text-xs text-[var(--color-ink-muted)] hover:text-red-700 disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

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
              Retake or delete any frame above, or confirm to upload your photos.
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
