import { useCallback, useEffect, useRef, useState } from 'react';

export type FacingMode = 'user' | 'environment';

export interface CameraErrorState {
  code: 'PERMISSION_DENIED' | 'NOT_FOUND' | 'IN_USE' | 'UNSUPPORTED' | 'UNKNOWN';
  message: string;
}

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<FacingMode>('user');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [error, setError] = useState<CameraErrorState | null>(null);

  const releaseCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
  }, []);

  const checkMultipleCameras = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCanSwitchCamera(videoInputs.length > 1);
    } catch {
      setCanSwitchCamera(false);
    }
  }, []);

  const startCamera = useCallback(
    async (requestedMode: FacingMode = facingMode) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError({
          code: 'UNSUPPORTED',
          message:
            'Camera access requires a modern browser over HTTPS (or localhost).',
        });
        return false;
      }

      setIsStarting(true);
      setError(null);
      releaseCamera();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setFacingMode(requestedMode);
        setIsStreaming(true);
        await checkMultipleCameras();
        return true;
      } catch (err) {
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
        setIsStarting(false);
      }
    },
    [facingMode, releaseCamera, checkMultipleCameras]
  );

  const switchCamera = useCallback(async () => {
    const nextMode: FacingMode = facingMode === 'user' ? 'environment' : 'user';
    await startCamera(nextMode);
  }, [facingMode, startCamera]);

  const captureFrame = useCallback(async (): Promise<{ dataUrl: string; blob: Blob } | null> => {
    const video = videoRef.current;
    if (!video || !isStreaming || video.videoWidth === 0 || video.videoHeight === 0) {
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
    return () => {
      releaseCamera();
    };
  }, [releaseCamera]);

  return {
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
  };
}
