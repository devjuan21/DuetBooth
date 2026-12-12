import { useCallback, useEffect, useRef, useState } from 'react';

export type FacingMode = 'user' | 'environment';

export interface CameraErrorState {
  code: 'PERMISSION_DENIED' | 'NOT_FOUND' | 'IN_USE' | 'UNSUPPORTED' | 'UNKNOWN';
  message: string;
}

function isStreamLive(stream: MediaStream | null): boolean {
  if (!stream || !stream.active) return false;
  const videoTracks = stream.getVideoTracks();
  return videoTracks.length > 0 && videoTracks.some((t) => t.readyState === 'live');
}

function waitForVideoMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 1 && video.videoWidth > 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('loadedmetadata', done);
      video.removeEventListener('canplay', done);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, 2500);
    video.addEventListener('loadedmetadata', done, { once: true });
    video.addEventListener('canplay', done, { once: true });
  });
}

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>('user');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [error, setError] = useState<CameraErrorState | null>(null);

  const stopStreamTracks = useCallback((stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
  }, []);

  const releaseCamera = useCallback(() => {
    // Invalidate any in-flight getUserMedia request
    requestSeqRef.current += 1;
    stopStreamTracks(streamRef.current);
    streamRef.current = null;
    setActiveStream(null);
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
    setIsStarting(false);
  }, [stopStreamTracks]);

  const checkMultipleCameras = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      if (mountedRef.current) {
        setCanSwitchCamera(videoInputs.length > 1);
      }
    } catch {
      if (mountedRef.current) {
        setCanSwitchCamera(false);
      }
    }
  }, []);

  const attachStreamToVideo = useCallback(
    async (video: HTMLVideoElement, stream: MediaStream, seq: number): Promise<boolean> => {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }

      await waitForVideoMetadata(video);
      if (!mountedRef.current || requestSeqRef.current !== seq) return false;
      if (!isStreamLive(stream)) return false;

      try {
        await video.play();
      } catch (playErr) {
        // Ignore transient AbortError when React re-attaches; retry once if still current
        if ((playErr as DOMException)?.name === 'AbortError') {
          if (!mountedRef.current || requestSeqRef.current !== seq) return false;
          try {
            await video.play();
          } catch {
            return false;
          }
        } else {
          throw playErr;
        }
      }

      return mountedRef.current && requestSeqRef.current === seq && isStreamLive(stream);
    },
    []
  );

  const startCamera = useCallback(
    async (requestedMode: FacingMode = facingMode, forceRestart = true): Promise<boolean> => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError({
          code: 'UNSUPPORTED',
          message:
            'Camera access requires a modern browser over HTTPS (or localhost).',
        });
        return false;
      }

      // Fast path: stream is already live and actively playing on the current video element
      if (
        !forceRestart &&
        requestedMode === facingMode &&
        isStreamLive(streamRef.current) &&
        videoRef.current &&
        videoRef.current.srcObject === streamRef.current &&
        !videoRef.current.paused &&
        videoRef.current.readyState >= 2
      ) {
        setError(null);
        setIsStreaming(true);
        setIsStarting(false);
        return true;
      }

      const seq = ++requestSeqRef.current;
      setIsStarting(true);
      setIsStreaming(false);
      setError(null);

      // Reuse an existing healthy MediaStream when mode matches and not forcing restart
      if (
        !forceRestart &&
        requestedMode === facingMode &&
        isStreamLive(streamRef.current)
      ) {
        const liveStream = streamRef.current!;
        try {
          if (videoRef.current) {
            const attached = await attachStreamToVideo(videoRef.current, liveStream, seq);
            if (!attached) {
              // Fall through to full reinitialization if attachment failed
            } else {
              setIsStreaming(true);
              setIsStarting(false);
              return true;
            }
          } else {
            // Video element will attach via setVideoRef once mounted
            setIsStarting(false);
            return true;
          }
        } catch {
          // Fall through to full reinitialization
        }
      }

      // Stop old tracks before opening a new stream
      stopStreamTracks(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        // If a newer request started or component unmounted while awaiting permission, discard cleanly
        if (!mountedRef.current || requestSeqRef.current !== seq) {
          stopStreamTracks(stream);
          return false;
        }

        // Detect OS/browser externally ending the camera track (common on mobile Safari/Chrome)
        stream.getVideoTracks().forEach((track) => {
          track.onended = () => {
            if (streamRef.current === stream && mountedRef.current) {
              setIsStreaming(false);
            }
          };
        });

        streamRef.current = stream;
        setActiveStream(stream);
        setFacingMode(requestedMode);

        if (videoRef.current) {
          const attached = await attachStreamToVideo(videoRef.current, stream, seq);
          if (!attached) {
            return false;
          }
          setIsStreaming(true);
        }

        await checkMultipleCameras();
        return true;
      } catch (err) {
        if (!mountedRef.current || requestSeqRef.current !== seq) return false;
        const domErr = err as DOMException;
        if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
          setError({
            code: 'PERMISSION_DENIED',
            message:
              'Camera permission was denied. Allow camera access in your browser site settings and try again.',
          });
        } else if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
          setError({
            code: 'NOT_FOUND',
            message: 'No camera device was detected on this device.',
          });
        } else if (domErr?.name === 'NotReadableError' || domErr?.name === 'TrackStartError') {
          setError({
            code: 'IN_USE',
            message:
              'Your camera is currently in use by another application. Close it and retry.',
          });
        } else {
          setError({
            code: 'UNKNOWN',
            message: domErr?.message || 'Unable to start the camera.',
          });
        }
        return false;
      } finally {
        if (mountedRef.current && requestSeqRef.current === seq) {
          setIsStarting(false);
        }
      }
    },
    [facingMode, stopStreamTracks, attachStreamToVideo, checkMultipleCameras]
  );

  // Reusable helper for Retake / returning to viewfinder: reuses active stream or cleanly reinitializes
  const ensureCameraActive = useCallback(
    async (requestedMode: FacingMode = facingMode): Promise<boolean> => {
      return startCamera(requestedMode, false);
    },
    [facingMode, startCamera]
  );

  // Callback ref: automatically binds any active MediaStream when the <video> element mounts or remounts
  const setVideoRef = useCallback(
    (node: HTMLVideoElement | null) => {
      videoRef.current = node;
      if (!node) return;

      const stream = streamRef.current;
      if (isStreamLive(stream) && stream) {
        if (node.srcObject === stream && !node.paused && node.readyState >= 2) {
          return;
        }
        const seq = ++requestSeqRef.current;
        setIsStarting(true);
        setIsStreaming(false);
        void attachStreamToVideo(node, stream, seq)
          .then((ok) => {
            if (!mountedRef.current || requestSeqRef.current !== seq) return;
            if (ok) {
              setIsStreaming(true);
              setIsStarting(false);
            } else {
              void startCamera(facingMode, true);
            }
          })
          .catch(() => {
            if (mountedRef.current && requestSeqRef.current === seq) {
              void startCamera(facingMode, true);
            }
          });
      }
    },
    [attachStreamToVideo, facingMode, startCamera]
  );

  const switchCamera = useCallback(async () => {
    const nextMode: FacingMode = facingMode === 'user' ? 'environment' : 'user';
    await startCamera(nextMode, true);
  }, [facingMode, startCamera]);

  const captureFrame = useCallback(async (): Promise<{ dataUrl: string; blob: Blob } | null> => {
    const video = videoRef.current;
    if (
      !video ||
      !isStreaming ||
      !isStreamLive(streamRef.current) ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return null;
    }

    // Standardize capture to 4:3 center-cropped frame
    const targetAspect = 4 / 3;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const videoAspect = vw / vh;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (videoAspect > targetAspect) {
      sw = Math.floor(vh * targetAspect);
      sx = Math.floor((vw - sw) / 2);
    } else {
      sh = Math.floor(vw / targetAspect);
      sy = Math.floor((vh - sh) / 2);
    }

    const outWidth = 960;
    const outHeight = 720;
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    if (facingMode === 'user') {
      ctx.translate(outWidth, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outWidth, outHeight);
    ctx.restore();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
    });

    if (!blob) return null;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    return { dataUrl, blob };
  }, [facingMode, isStreaming]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      releaseCamera();
    };
  }, [releaseCamera]);

  return {
    videoRef,
    setVideoRef,
    streamRef,
    activeStream,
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
  };
}
