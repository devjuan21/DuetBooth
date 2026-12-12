import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  Copy,
  RefreshCw,
  RotateCcw,
  Share2,
  SwitchCamera,
  UserCheck,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCamera } from '../hooks/useCamera';
import { useWebRtcPeer } from '../hooks/useWebRtcPeer';
import type {
  CaptureFeedbackEvent,
  LiveCaptureBroadcast,
} from '../hooks/usePhotoboothSession';
import { useToast } from './ToastProvider';
import {
  finalizeLiveSession,
  scheduleSyncedCapture,
  updateLivePresence,
  uploadAndUpsertLivePhoto,
} from '../services/photoboothService';
import {
  getHeartSlotsForRole,
  isHeartGuideStyle,
} from '../templates/heartLayout';
import type {
  ParticipantRole,
  PhotoboothParticipant,
  PhotoboothPhoto,
  PhotoboothSession,
  SyncedCaptureState,
} from '../types/photobooth';

interface LivePhotoboothStudioProps {
  session: PhotoboothSession;
  participants: PhotoboothParticipant[];
  photos: PhotoboothPhoto[];
  signedUrls: Record<string, string>;
  callerRole: ParticipantRole;
  callerId: string;
  connectionState: 'connecting' | 'connected' | 'reconnecting';
  peerOnline: boolean;
  peerDisconnected: boolean;
  serverClockOffsetMs: number;
  refresh: () => Promise<void>;
  broadcastEvent: (event: string, payload?: Record<string, unknown>) => void;
  liveCaptureBroadcast: LiveCaptureBroadcast | null;
  captureFeedbackEvent: CaptureFeedbackEvent | null;
  onCancelInvitation?: () => Promise<void>;
}

export function LivePhotoboothStudio({
  session,
  participants,
  photos,
  signedUrls,
  callerRole,
  callerId,
  connectionState,
  peerOnline,
  peerDisconnected,
  serverClockOffsetMs,
  refresh,
  broadcastEvent,
  liveCaptureBroadcast,
  captureFeedbackEvent,
  onCancelInvitation,
}: LivePhotoboothStudioProps) {
  const { showToast } = useToast();
  const {
    setVideoRef,
    activeStream,
    isStreaming,
    isStarting,
    facingMode,
    canSwitchCamera,
    error: cameraError,
    startCamera,
    switchCamera,
    captureFrame,
    releaseCamera,
  } = useCamera();

  const creator = participants.find((p) => p.participant_role === 'creator');
  const guest = participants.find((p) => p.participant_role === 'guest');
  const localParticipant = callerRole === 'creator' ? creator : guest;
  const remoteParticipant = callerRole === 'creator' ? guest : creator;
  const bothJoined = Boolean(creator && guest);

  const creatorPhotos = useMemo(
    () =>
      photos
        .filter((p) => p.participant_id === creator?.id)
        .sort((a, b) => a.photo_order - b.photo_order),
    [photos, creator?.id]
  );
  const guestPhotos = useMemo(
    () =>
      photos
        .filter((p) => p.participant_id === guest?.id)
        .sort((a, b) => a.photo_order - b.photo_order),
    [photos, guest?.id]
  );

  const localPhotos = callerRole === 'creator' ? creatorPhotos : guestPhotos;
  const bothAllCaptured =
    creatorPhotos.length >= session.photo_count &&
    guestPhotos.length >= session.photo_count;

  // Determine the next incomplete slot (1..photo_count) automatically
  const nextIncompleteSlot = useMemo(() => {
    for (let slot = 1; slot <= session.photo_count; slot++) {
      const hasCreator = creatorPhotos.some((p) => p.photo_order === slot);
      const hasGuest = guestPhotos.some((p) => p.photo_order === slot);
      if (!hasCreator || !hasGuest) return slot;
    }
    return session.photo_count;
  }, [creatorPhotos, guestPhotos, session.photo_count]);

  const [selectedSlot, setSelectedSlot] = useState<number>(1);
  const [cameraMuted, setCameraMuted] = useState(false);
  const [countdownNumber, setCountdownNumber] = useState<number | null>(null);
  const [activeCapture, setActiveCapture] = useState<SyncedCaptureState | null>(null);
  const [showFlash, setShowFlash] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [isCapturingLocal, setIsCapturingLocal] = useState(false);
  const [isUploadingSlot, setIsUploadingSlot] = useState<number | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [localPreviews, setLocalPreviews] = useState<Record<number, string>>({});
  const [slotFailure, setSlotFailure] = useState<{
    slot: number;
    role: ParticipantRole;
    reason: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [remotePlayBlocked, setRemotePlayBlocked] = useState(false);
  const [remoteVideoPlaying, setRemoteVideoPlaying] = useState(false);
  const [devDiagnosticsEnabled, setDevDiagnosticsEnabled] = useState<boolean>(() => {
    if (import.meta.env.DEV) return true;
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') === 'webrtc') return true;
    try {
      return window.localStorage.getItem('duetbooth:dev-diagnostics') === '1';
    } catch {
      return false;
    }
  });
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Developer-only keyboard shortcut (Ctrl+Shift+D) to toggle diagnostics visibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDevDiagnosticsEnabled((enabled) => {
          const next = !enabled;
          if (next) setShowDiagnostics(true);
          else setShowDiagnostics(false);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const remoteVideoElRef = useRef<HTMLVideoElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const processedCaptureIdsRef = useRef<Set<string>>(new Set());
  const clockOffsetRef = useRef(serverClockOffsetMs);

  useEffect(() => {
    clockOffsetRef.current = serverClockOffsetMs;
  }, [serverClockOffsetMs]);

  // Keep selectedSlot synced to next incomplete slot when captures advance
  useEffect(() => {
    setSelectedSlot(nextIncompleteSlot);
  }, [nextIncompleteSlot]);

  // Start local camera on mount unless manually turned off
  useEffect(() => {
    if (!cameraMuted) {
      void startCamera('user', false);
    }
  }, [cameraMuted, startCamera]);

  // Mark disconnected on unmount
  useEffect(() => {
    const token = session.invitation_token;
    return () => {
      void updateLivePresence(token, false, false, false, false).catch(() => {});
    };
  }, [session.invitation_token]);

  // Real WebRTC Peer-to-Peer Camera Stream
  const {
    remoteStream,
    phase: webrtcPhase,
    hasTurnConfigured,
    errorMessage: webrtcError,
    diagnostics,
    reconnect: reconnectWebRtc,
    disconnect: disconnectWebRtc,
  } = useWebRtcPeer({
    enabled: true,
    sessionId: session.id,
    invitationToken: session.invitation_token,
    callerId,
    callerRole,
    peerPresent: bothJoined,
    localStream: cameraMuted ? null : activeStream,
  });

  const attachRemoteStream = useCallback(
    (video: HTMLVideoElement | null, stream: MediaStream | null) => {
      if (!video) return;
      if (stream) {
        if (video.srcObject !== stream) {
          video.srcObject = stream;
        }
        setRemotePlayBlocked(false);
        void video.play().catch(() => {
          setRemotePlayBlocked(true);
        });
      } else {
        video.pause();
        video.srcObject = null;
        setRemotePlayBlocked(false);
      }
    },
    []
  );

  // Callback ref guarantees stream binds immediately when remote <video> mounts
  const setRemoteVideoRef = useCallback(
    (node: HTMLVideoElement | null) => {
      remoteVideoElRef.current = node;
      if (node && remoteStreamRef.current) {
        attachRemoteStream(node, remoteStreamRef.current);
      }
    },
    [attachRemoteStream]
  );

  // Bind remote WebRTC MediaStream whenever remoteStream updates
  useEffect(() => {
    remoteStreamRef.current = remoteStream;
    if (!remoteStream || remoteStream.getVideoTracks().length === 0) {
      setRemoteVideoPlaying(false);
    }
    attachRemoteStream(remoteVideoElRef.current, remoteStream);
  }, [remoteStream, attachRemoteStream]);

  // Reset remoteVideoPlaying whenever WebRTC leaves connected state
  useEffect(() => {
    if (webrtcPhase !== 'connected') {
      setRemoteVideoPlaying(false);
    }
  }, [webrtcPhase]);

  // Persist full two-way WebRTC readiness + 10s heartbeat so backend gate never accepts stale state
  const localCameraReady = isStreaming && !cameraMuted;
  const localWebRtcConnected = webrtcPhase === 'connected';
  const localRemoteVideoReady =
    localWebRtcConnected &&
    Boolean(remoteStream && remoteStream.getVideoTracks().length > 0) &&
    remoteVideoPlaying &&
    !remotePlayBlocked;

  useEffect(() => {
    const pushReadiness = () => {
      void updateLivePresence(
        session.invitation_token,
        true,
        localCameraReady,
        localWebRtcConnected,
        localRemoteVideoReady
      )
        .then(() => {
          broadcastEvent('participant_presence_updated', {
            role: callerRole,
            cameraReady: localCameraReady,
            webrtcConnected: localWebRtcConnected,
            remoteVideoReady: localRemoteVideoReady,
            ts: Date.now(),
          });
        })
        .catch(() => {
          // Non-fatal
        });
    };

    pushReadiness();
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pushReadiness();
      }
    }, 10_000);

    return () => window.clearInterval(heartbeat);
  }, [
    session.invitation_token,
    localCameraReady,
    localWebRtcConnected,
    localRemoteVideoReady,
    broadcastEvent,
    callerRole,
  ]);

  // Generate QR code for creator invite panel while waiting for friend
  const invitationUrl = `${window.location.origin}/join/${session.invitation_token}`;
  useEffect(() => {
    if (bothJoined) return;
    let cancelled = false;
    void QRCode.toDataURL(invitationUrl, {
      width: 164,
      margin: 2,
      color: { dark: '#1C1B19', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bothJoined, invitationUrl]);

  // Execute the local photo capture & upload from THIS device's own local camera
  const executeLocalCapture = useCallback(
    async (slot: number, captureId: string) => {
      setIsCapturingLocal(true);
      setShowFlash(true);
      window.setTimeout(() => setShowFlash(false), 180);

      const frame = await captureFrame();
      setIsCapturingLocal(false);

      if (!frame) {
        const reason = 'Camera was not ready at capture time.';
        setSlotFailure({ slot, role: callerRole, reason });
        broadcastEvent('capture_participant_failed', {
          captureId,
          photoOrder: slot,
          role: callerRole,
          reason,
          ts: Date.now(),
        });
        showToast(
          'Your camera was not ready at capture time. Retry your photo below.',
          'error'
        );
        return;
      }

      setLocalPreviews((prev) => ({ ...prev, [slot]: frame.dataUrl }));
      setIsUploadingSlot(slot);
      try {
        const res = await uploadAndUpsertLivePhoto(
          session.id,
          session.invitation_token,
          callerRole,
          slot,
          frame.blob,
          captureId
        );
        setSlotFailure((prev) =>
          prev && prev.slot === slot && prev.role === callerRole ? null : prev
        );
        broadcastEvent('capture_photo_uploaded', {
          captureId,
          photoOrder: slot,
          role: callerRole,
          ts: Date.now(),
        });
        if (res.captureState?.status === 'synced') {
          showToast(`Shot ${slot} synchronized for both participants!`, 'success');
        } else {
          showToast(`Your Shot ${slot} uploaded — waiting for partner's photo…`, 'info');
        }
        await refresh();
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : `Failed to upload shot ${slot}.`;
        setSlotFailure({ slot, role: callerRole, reason });
        broadcastEvent('capture_participant_failed', {
          captureId,
          photoOrder: slot,
          role: callerRole,
          reason,
          ts: Date.now(),
        });
        showToast(reason, 'error');
      } finally {
        setIsUploadingSlot(null);
      }
    },
    [
      broadcastEvent,
      captureFrame,
      callerRole,
      refresh,
      session.id,
      session.invitation_token,
      showToast,
    ]
  );

  // Shared helper to ingest an incoming capture event (from instant Broadcast OR durable DB state)
  const acceptCaptureEvent = useCallback(
    (incoming: SyncedCaptureState | null | undefined, serverNow?: string) => {
      if (!incoming || !incoming.capture_id || !incoming.capture_at || !incoming.photo_order) {
        return;
      }
      if (processedCaptureIdsRef.current.has(incoming.capture_id)) return;

      const target = incoming.target ?? 'both';
      const appliesToMe = target === 'both' || target === callerRole;
      const alreadyUploadedMe =
        callerRole === 'creator'
          ? Boolean(incoming.creator_uploaded)
          : Boolean(incoming.guest_uploaded);

      // Accept 'counting', or 'partial' if partner finished first and this device hasn't captured yet
      const isActionable =
        incoming.status === 'counting' ||
        (incoming.status === 'partial' && appliesToMe && !alreadyUploadedMe);

      if (!isActionable) return;

      if (serverNow) {
        const serverMs = new Date(serverNow).getTime();
        if (Number.isFinite(serverMs)) {
          clockOffsetRef.current = Math.round(serverMs - Date.now());
        }
      }

      setSlotFailure((prev) =>
        prev && prev.slot === incoming.photo_order ? null : prev
      );
      setSelectedSlot(incoming.photo_order);
      setActiveCapture(incoming);
    },
    [callerRole]
  );

  // Fast path (<50ms): Receive shared capture event via Supabase Realtime Broadcast
  useEffect(() => {
    if (!liveCaptureBroadcast?.captureState) return;
    acceptCaptureEvent(
      liveCaptureBroadcast.captureState,
      liveCaptureBroadcast.serverNow
    );
  }, [liveCaptureBroadcast, acceptCaptureEvent]);

  // Durable fallback: Receive shared capture event via Postgres Realtime session.capture_state
  useEffect(() => {
    acceptCaptureEvent(session.capture_state);
  }, [session.capture_state, acceptCaptureEvent]);

  // React to partner upload / failure feedback events in real time
  useEffect(() => {
    if (!captureFeedbackEvent) return;
    if (captureFeedbackEvent.kind === 'failed') {
      setSlotFailure({
        slot: captureFeedbackEvent.photoOrder,
        role: captureFeedbackEvent.role,
        reason: captureFeedbackEvent.reason || 'Capture or upload failed.',
      });
    } else if (captureFeedbackEvent.kind === 'uploaded') {
      setSlotFailure((prev) =>
        prev &&
        prev.slot === captureFeedbackEvent.photoOrder &&
        prev.role === captureFeedbackEvent.role
          ? null
          : prev
      );
    }
  }, [captureFeedbackEvent]);

  // Server-timestamp-synchronized countdown loop
  useEffect(() => {
    if (
      !activeCapture ||
      !activeCapture.capture_id ||
      !activeCapture.capture_at ||
      !activeCapture.photo_order
    ) {
      setCountdownNumber(null);
      return;
    }

    const captureId = activeCapture.capture_id;
    if (processedCaptureIdsRef.current.has(captureId)) {
      setCountdownNumber(null);
      return;
    }

    const targetTimeMs = new Date(activeCapture.capture_at).getTime();
    const slot = activeCapture.photo_order;
    const target = activeCapture.target ?? 'both';

    // Guard against stale capture states from > 15s ago after a page refresh
    const initialRemaining = targetTimeMs - (Date.now() + clockOffsetRef.current);
    if (initialRemaining < -15_000) {
      processedCaptureIdsRef.current.add(captureId);
      setActiveCapture(null);
      setCountdownNumber(null);
      return;
    }

    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const estimatedServerNow = Date.now() + clockOffsetRef.current;
      const remainingMs = targetTimeMs - estimatedServerNow;

      if (remainingMs <= 0) {
        processedCaptureIdsRef.current.add(captureId);
        setCountdownNumber(null);
        setActiveCapture(null);
        if (target === 'both' || target === callerRole) {
          void executeLocalCapture(slot, captureId);
        }
        return;
      }

      const sec = Math.max(1, Math.ceil(remainingMs / 1000));
      setCountdownNumber(sec);
    };

    tick();
    const intervalId = window.setInterval(tick, 50);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [activeCapture, callerRole, executeLocalCapture]);

  const handleTriggerCapture = async (
    target: 'both' | 'creator' | 'guest',
    isRetake = false
  ) => {
    if (isScheduling || countdownNumber !== null || isCapturingLocal) return;
    if (!bothWebRtcReady || target !== 'both') {
      showToast(
        'Camera connection required. Both participants must have a working live video connection before taking photos together.',
        'error'
      );
      return;
    }
    setIsScheduling(true);
    setSlotFailure(null);
    try {
      const res = await scheduleSyncedCapture(
        session.invitation_token,
        selectedSlot,
        3400,
        target,
        isRetake
      );
      if (res.serverNow) {
        const serverMs = new Date(res.serverNow).getTime();
        if (Number.isFinite(serverMs)) {
          clockOffsetRef.current = Math.round(serverMs - Date.now());
        }
      }
      if (res.captureState?.capture_id) {
        // Broadcast immediately to partner (<50ms) AND start local countdown
        broadcastEvent('capture_scheduled', {
          captureState: res.captureState,
          serverNow: res.serverNow,
          senderId: callerId,
          ts: Date.now(),
        });
        acceptCaptureEvent(res.captureState, res.serverNow);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not start synchronized countdown.',
        'error'
      );
    } finally {
      setIsScheduling(false);
    }
  };

  const handleToggleCamera = () => {
    if (cameraMuted) {
      setCameraMuted(false);
    } else {
      setCameraMuted(true);
      releaseCamera();
    }
  };

  const handleContinueToTemplates = async () => {
    if (!bothAllCaptured || isFinalizing) return;
    setIsFinalizing(true);
    try {
      disconnectWebRtc();
      releaseCamera();
      await finalizeLiveSession(session.invitation_token);
      showToast('All frames locked in! Customize your template together.', 'success');
      await refresh();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to advance to templates yet.',
        'error'
      );
      setIsFinalizing(false);
    }
  };

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(invitationUrl);
    setCopied(true);
    showToast('Invitation link copied!', 'success');
    window.setTimeout(() => setCopied(false), 2500);
  };

  const handleShareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${session.creator_name} invited you to a Live DuetBooth`,
          text: `Join my live photobooth session (${session.photo_count} photos each) on DuetBooth!`,
          url: invitationUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyInvite();
  };

  const isHeartGuide = isHeartGuideStyle(session.photo_style);
  const activeHeartSlot = useMemo(() => {
    if (!isHeartGuide) return null;
    const roleSlots = getHeartSlotsForRole(session.photo_count, callerRole);
    return roleSlots[selectedSlot - 1] ?? roleSlots[0] ?? null;
  }, [isHeartGuide, session.photo_count, callerRole, selectedSlot]);

  const slotHasBoth =
    creatorPhotos.some((p) => p.photo_order === selectedSlot) &&
    guestPhotos.some((p) => p.photo_order === selectedSlot);

  const isPeerDisconnected =
    bothJoined && (peerDisconnected || webrtcPhase === 'disconnected');
  const hasLiveRemoteVideo =
    Boolean(remoteStream && remoteStream.getVideoTracks().length > 0) &&
    !isPeerDisconnected &&
    webrtcPhase !== 'failed';

  const remoteParticipantWebRtcReady = Boolean(
    remoteParticipant?.is_connected &&
      remoteParticipant?.camera_ready &&
      remoteParticipant?.webrtc_connected &&
      remoteParticipant?.remote_video_ready
  );

  const bothWebRtcReady =
    bothJoined &&
    connectionState === 'connected' &&
    !isPeerDisconnected &&
    localCameraReady &&
    localRemoteVideoReady &&
    remoteParticipantWebRtcReady;

  // Test D: Safely abort any active countdown if two-way WebRTC connection drops mid-countdown
  useEffect(() => {
    if (!activeCapture?.capture_id || countdownNumber === null) return;
    if (!bothWebRtcReady) {
      processedCaptureIdsRef.current.add(activeCapture.capture_id);
      setActiveCapture(null);
      setCountdownNumber(null);
      showToast(
        'Camera connection interrupted during countdown — capture aborted safely.',
        'error'
      );
    }
  }, [activeCapture, countdownNumber, bothWebRtcReady, showToast]);

  const webrtcBadgeLabel = (() => {
    if (!bothJoined) return 'Waiting for friend';
    if (!localCameraReady) return 'Preparing local camera';
    if (isPeerDisconnected) return 'Camera disconnected';
    if (webrtcPhase === 'failed') return 'Connection failed';
    if (webrtcPhase === 'reconnecting') return 'Reconnecting';
    if (webrtcPhase === 'connecting') return 'Connecting remote camera';
    if (bothWebRtcReady) return 'Connected and ready';
    if (localWebRtcConnected && (!localRemoteVideoReady || !remoteParticipantWebRtcReady)) {
      return 'Connection degraded';
    }
    return 'Connecting remote camera';
  })();

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionState === 'connected' ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
            {connectionState === 'connected' ? 'Realtime Sync Active' : 'Reconnecting Sync…'}
          </span>

          <span className="hidden h-3 w-px bg-[var(--color-hairline)] sm:inline-block" />

          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            {webrtcPhase === 'connected' && hasLiveRemoteVideo ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            )}
            {webrtcBadgeLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--color-ink-muted)]">
          <span>
            Shared Shots:{' '}
            {
              Array.from({ length: session.photo_count }, (_, i) => i + 1).filter(
                (slot) =>
                  creatorPhotos.some((p) => p.photo_order === slot) &&
                  guestPhotos.some((p) => p.photo_order === slot)
              ).length
            }
            /{session.photo_count}
          </span>
          <span>·</span>
          <span>
            {creator?.display_name ?? session.creator_name}: {creatorPhotos.length}/{session.photo_count}
          </span>
          <span>·</span>
          <span>
            {guest?.display_name ?? 'Friend'}: {guestPhotos.length}/{session.photo_count}
          </span>
        </div>
      </div>

      {/* Dual Live Camera Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* PANEL 1: Local Participant Camera */}
        <section
          aria-label="Your live camera"
          className="flex flex-col border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-hairline)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  isStreaming && !cameraMuted ? 'bg-emerald-600' : 'bg-zinc-400'
                }`}
              />
              <span className="text-sm font-semibold text-[var(--color-ink)]">
                {localParticipant?.display_name ?? 'You'}{' '}
                <span className="font-normal text-[var(--color-ink-muted)]">(You)</span>
              </span>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              {localPhotos.length}/{session.photo_count} Saved
            </span>
          </div>

          <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
            <video
              ref={setVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              } ${isStreaming && !cameraMuted ? 'opacity-100' : 'opacity-0'}`}
            />

            {/* Optional Heart Pose Guide Overlay */}
            {isStreaming && !cameraMuted && activeHeartSlot && (
              <div className="pointer-events-none absolute inset-0">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="h-full w-full"
                  aria-hidden="true"
                >
                  <path
                    d={activeHeartSlot.guidePath}
                    fill="none"
                    stroke="rgba(255,255,255,0.85)"
                    strokeWidth="2.4"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-center text-xs text-white backdrop-blur-sm">
                  {activeHeartSlot.instruction}
                </div>
              </div>
            )}

            {/* Loading / Muted / Error states */}
            {cameraMuted && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/90 p-6 text-center text-white">
                <CameraOff className="h-8 w-8 text-zinc-400" aria-hidden="true" />
                <p className="text-sm font-medium">Your camera is paused</p>
                <button
                  type="button"
                  onClick={handleToggleCamera}
                  className="mt-1 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-medium text-zinc-950"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Turn Camera On</span>
                </button>
              </div>
            )}

            {!cameraMuted && isStarting && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/85 text-white">
                <RefreshCw className="h-6 w-6 animate-spin text-zinc-300" aria-hidden="true" />
                <p className="text-xs text-zinc-300">Starting your camera…</p>
              </div>
            )}

            {!cameraMuted && cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-zinc-950/95 p-6 text-center text-white">
                <AlertCircle className="h-7 w-7 text-rose-400" aria-hidden="true" />
                <p className="max-w-xs text-xs leading-relaxed text-zinc-200">
                  {cameraError.message}
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode, true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-medium text-zinc-950"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry Camera</span>
                </button>
              </div>
            )}

            {/* Synchronized Countdown Overlay */}
            {countdownNumber !== null && (
              <div
                aria-live="assertive"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[1px]"
              >
                <span className="font-serif text-7xl font-semibold text-white drop-shadow-lg sm:text-8xl">
                  {countdownNumber}
                </span>
                <span className="mt-1 font-mono text-xs uppercase tracking-widest text-white/90">
                  Shot {activeCapture?.photo_order ?? selectedSlot} of {session.photo_count}
                </span>
              </div>
            )}

            {/* Shutter Flash */}
            {showFlash && (
              <div className="pointer-events-none absolute inset-0 bg-white/90 transition-opacity" />
            )}
          </div>

          {/* Local Camera Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-hairline)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleCamera}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
              >
                {cameraMuted ? (
                  <>
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Resume Cam</span>
                  </>
                ) : (
                  <>
                    <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause Cam</span>
                  </>
                )}
              </button>

              {canSwitchCamera && !cameraMuted && (
                <button
                  type="button"
                  onClick={() => void switchCamera()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)]"
                >
                  <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Flip</span>
                </button>
              )}
            </div>

            <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
              {isUploadingSlot !== null
                ? `Uploading Frame ${isUploadingSlot}…`
                : isStreaming && !cameraMuted
                ? `4:3 · ${facingMode === 'user' ? 'Front' : 'Rear'}`
                : 'Camera Off'}
            </span>
          </div>
        </section>

        {/* PANEL 2: Remote Participant Live WebRTC Feed OR Invite 1 Friend */}
        <section
          aria-label={bothJoined ? "Friend's live camera" : 'Invite 1 friend'}
          className="flex flex-col border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-hairline)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  hasLiveRemoteVideo && webrtcPhase === 'connected'
                    ? 'bg-emerald-600'
                    : isPeerDisconnected
                    ? 'bg-zinc-500'
                    : bothJoined && peerOnline
                    ? 'bg-amber-500'
                    : 'bg-zinc-400'
                }`}
              />
              <span className="text-sm font-semibold text-[var(--color-ink)]">
                {remoteParticipant
                  ? remoteParticipant.display_name
                  : 'Invite 1 Friend'}
              </span>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              {bothJoined
                ? `${
                    callerRole === 'creator'
                      ? guestPhotos.length
                      : creatorPhotos.length
                  }/${session.photo_count} Saved`
                : 'Step 2 · Invite'}
            </span>
          </div>

          {!bothJoined ? (
            /* Creator Waiting for Friend — Embedded Private Invite Link & QR */
            <div className="flex flex-1 flex-col justify-center p-5 sm:p-6">
              <p className="font-serif text-2xl text-[var(--color-ink)]">
                Invite your friend to join live
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                Send this private link or QR code. As soon as they join, their live camera appears right here so you can shoot together in sync.
              </p>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                {qrDataUrl && (
                  <div className="shrink-0 self-center border border-[var(--color-hairline)] bg-white p-2 sm:self-start">
                    <img
                      src={qrDataUrl}
                      alt="QR code for live photobooth invitation"
                      width={120}
                      height={120}
                      className="block h-[120px] w-[120px]"
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2.5">
                  <input
                    type="text"
                    readOnly
                    value={invitationUrl}
                    aria-label="Private invitation link"
                    onClick={(e) => e.currentTarget.select()}
                    className="h-10 w-full border border-[var(--color-hairline)] bg-[var(--color-linen)] px-3 font-mono text-xs text-[var(--color-ink)] focus:border-[var(--color-ink)] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--color-ink)] px-4 text-xs font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy Invite Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareInvite()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--color-ink)] px-4 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)]"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Share</span>
                    </button>
                  </div>
                  {onCancelInvitation && (
                    <button
                      type="button"
                      onClick={() => void onCancelInvitation()}
                      className="text-xs text-[var(--color-ink-muted)] hover:text-rose-600"
                    >
                      Cancel invitation
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Both Joined — Live WebRTC Remote Video Panel */
            <>
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
                <video
                  ref={setRemoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onPlaying={() => setRemoteVideoPlaying(true)}
                  onCanPlay={() => setRemoteVideoPlaying(true)}
                  onPause={() => setRemoteVideoPlaying(false)}
                  onEmptied={() => setRemoteVideoPlaying(false)}
                  className={`h-full w-full -scale-x-100 object-cover transition-opacity duration-200 ${
                    hasLiveRemoteVideo ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {remotePlayBlocked && hasLiveRemoteVideo && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                    <button
                      type="button"
                      onClick={() => attachRemoteStream(remoteVideoElRef.current, remoteStream)}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-xs font-medium text-zinc-950"
                    >
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tap to Play Peer Video</span>
                    </button>
                  </div>
                )}

                {isPeerDisconnected && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 p-6 text-center"
                  >
                    <VideoOff
                      className="h-8 w-8 text-zinc-400"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm font-medium text-zinc-100">
                      Camera disconnected
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Waiting for reconnection…
                    </p>
                    <button
                      type="button"
                      onClick={reconnectWebRtc}
                      className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Reconnect</span>
                    </button>
                  </div>
                )}

                {!isPeerDisconnected && !hasLiveRemoteVideo && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 p-6 text-center">
                    {webrtcPhase === 'failed' ? (
                      <WifiOff className="h-7 w-7 text-zinc-400" aria-hidden="true" />
                    ) : (
                      <RefreshCw
                        className="h-6 w-6 animate-spin text-zinc-400"
                        aria-hidden="true"
                      />
                    )}
                    <p className="mt-3 text-sm font-medium text-zinc-100">
                      {webrtcPhase === 'failed'
                        ? 'Connection failed'
                        : webrtcPhase === 'reconnecting'
                        ? 'Reconnecting…'
                        : 'Connecting video…'}
                    </p>
                    {webrtcError && (
                      <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-400">
                        {webrtcError}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={reconnectWebRtc}
                      className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Reconnect</span>
                    </button>
                  </div>
                )}

                {countdownNumber !== null && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[1px]">
                    <span className="font-serif text-7xl font-semibold text-white drop-shadow-lg sm:text-8xl">
                      {countdownNumber}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-hairline)] px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
                  {isPeerDisconnected ? (
                    <>
                      <VideoOff className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" aria-hidden="true" />
                      <span>Offline</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>
                        {remoteParticipant?.camera_ready
                          ? 'Camera ready'
                          : 'Preparing camera…'}
                      </span>
                    </>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {!hasTurnConfigured && webrtcPhase === 'failed' && (
                    <span className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                      STUN-only mode
                    </span>
                  )}
                  {hasLiveRemoteVideo && (
                    <button
                      type="button"
                      onClick={reconnectWebRtc}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-ink)]"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Reconnect</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Synchronized Capture Action Bar */}
      {(() => {
        const hasCreatorForSlot = creatorPhotos.some(
          (p) => p.photo_order === selectedSlot
        );
        const hasGuestForSlot = guestPhotos.some(
          (p) => p.photo_order === selectedSlot
        );
        const slotIsPartial =
          (hasCreatorForSlot && !hasGuestForSlot) ||
          (!hasCreatorForSlot && hasGuestForSlot) ||
          Boolean(slotFailure && slotFailure.slot === selectedSlot);

        const isBusy =
          isScheduling ||
          countdownNumber !== null ||
          isCapturingLocal ||
          isUploadingSlot !== null;

        // STRICT SHARED CAPTURE READINESS GATE:
        // Capture Together & collaborative retakes are ONLY enabled when BOTH participants
        // have verified two-way live WebRTC video + active local cameras + active Realtime session.
        const canStartSyncedCapture = bothWebRtcReady && !isBusy;

        const phaseLabel = !bothJoined
          ? 'Waiting for friend'
          : !localCameraReady
          ? 'Preparing local camera'
          : isPeerDisconnected
          ? 'Camera disconnected'
          : webrtcPhase === 'failed'
          ? 'Connection failed'
          : webrtcPhase === 'reconnecting'
          ? 'Reconnecting'
          : !bothWebRtcReady
          ? localWebRtcConnected
            ? 'Connection degraded'
            : 'Connecting remote camera'
          : countdownNumber !== null
          ? `Countdown · ${countdownNumber}`
          : isCapturingLocal
          ? 'Capturing both cameras'
          : isUploadingSlot !== null
          ? 'Uploading both photos'
          : slotIsPartial
          ? 'Retake required'
          : slotHasBoth
          ? 'Connected and ready'
          : 'Connected and ready';

        const statusMessage = !bothJoined
          ? 'Invite 1 friend first — capture unlocks once both participants join.'
          : !bothWebRtcReady
          ? 'Camera connection required. Both participants must have a working live video connection before taking photos together.'
          : countdownNumber !== null
          ? `Hold still — capturing both cameras in ${countdownNumber}…`
          : isCapturingLocal
          ? 'Capturing both local cameras now…'
          : isUploadingSlot !== null
          ? `Uploading Shot ${isUploadingSlot} and syncing with your partner…`
          : slotIsPartial
          ? `Shot ${selectedSlot} is incomplete. Retake Shot ${selectedSlot} together to capture a synchronized pair.`
          : bothAllCaptured
          ? `All ${session.photo_count * 2} frames synchronized! Select any shot below to retake together or continue.`
          : `Ready for Shot ${selectedSlot} of ${session.photo_count} — both cameras capture together on 3, 2, 1.`;

        return (
          <div className="flex flex-col gap-4 border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                Synchronized Capture · {phaseLabel}
              </p>
              <p className="mt-0.5 text-sm font-medium text-[var(--color-ink)]">
                {statusMessage}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {bothJoined && !bothWebRtcReady && (
                <button
                  type="button"
                  onClick={reconnectWebRtc}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[var(--color-ink)] bg-[var(--color-surface)] px-5 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-stone-warm)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reconnect</span>
                </button>
              )}

              <button
                type="button"
                disabled={!canStartSyncedCapture}
                onClick={() => void handleTriggerCapture('both', slotHasBoth || slotIsPartial)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--color-ink)] px-6 text-sm font-medium text-[var(--color-linen)] transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {(slotHasBoth || slotIsPartial) && countdownNumber === null ? (
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {countdownNumber !== null
                    ? `Capturing in ${countdownNumber}…`
                    : isUploadingSlot !== null
                    ? 'Uploading…'
                    : slotHasBoth || slotIsPartial
                    ? `Retake Shot ${selectedSlot} Together`
                    : `Capture Shot ${selectedSlot} Together`}
                </span>
              </button>

              {bothAllCaptured && !slotIsPartial && (
                <button
                  type="button"
                  disabled={isFinalizing || isBusy}
                  onClick={() => void handleContinueToTemplates()}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-emerald-700 px-6 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <span>
                    {isFinalizing ? 'Unlocking Studio…' : 'Customize Templates'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Shared Filmstrip Progress & Individual Retake Selector */}
      <section
        aria-label="Captured photo progress"
        className="border border-[var(--color-hairline)] bg-[var(--color-surface-soft)] p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
            Shared Frames ({creatorPhotos.length + guestPhotos.length}/{session.photo_count * 2})
          </h2>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Click any shot to select it for capture or retake
          </span>
        </div>

        <div
          className={`grid gap-3 ${
            session.photo_count === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : session.photo_count === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {Array.from({ length: session.photo_count }, (_, idx) => {
            const slot = idx + 1;
            const cPhoto = creatorPhotos.find((p) => p.photo_order === slot);
            const gPhoto = guestPhotos.find((p) => p.photo_order === slot);
            const cUrl =
              (cPhoto && signedUrls[cPhoto.photo_url]) ||
              (callerRole === 'creator' ? localPreviews[slot] : undefined);
            const gUrl =
              (gPhoto && signedUrls[gPhoto.photo_url]) ||
              (callerRole === 'guest' ? localPreviews[slot] : undefined);
            const isSelected = selectedSlot === slot;
            const isComplete = Boolean(cPhoto && gPhoto);

            return (
              <button
                key={slot}
                type="button"
                onClick={() => setSelectedSlot(slot)}
                className={`flex flex-col border p-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[var(--color-ink)] bg-[var(--color-surface)] ring-1 ring-[var(--color-ink)]'
                    : 'border-[var(--color-hairline)] bg-[var(--color-linen)]/60 hover:border-[var(--color-ink-muted)]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                    Shot {slot}
                  </span>
                  {isComplete ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-700">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Synced
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                      Pending
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="relative aspect-[4/3] overflow-hidden border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]">
                    {cUrl ? (
                      <img
                        src={cUrl}
                        alt={`${creator?.display_name ?? 'Creator'} shot ${slot}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center px-1 text-center font-mono text-[10px] text-[var(--color-ink-muted)]">
                        {creator?.display_name ?? 'Host'}
                      </div>
                    )}
                  </div>

                  <div className="relative aspect-[4/3] overflow-hidden border border-[var(--color-hairline)] bg-[var(--color-stone-warm)]">
                    {gUrl ? (
                      <img
                        src={gUrl}
                        alt={`${guest?.display_name ?? 'Friend'} shot ${slot}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center px-1 text-center font-mono text-[10px] text-[var(--color-ink-muted)]">
                        {guest?.display_name ?? 'Friend'}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Developer-Only WebRTC Connection Diagnostics (hidden by default in production) */}
      {devDiagnosticsEnabled && (
        <div className="border border-[var(--color-hairline)] bg-[var(--color-surface-subtle)] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setShowDiagnostics((prev) => !prev)}
            aria-expanded={showDiagnostics}
            className="flex w-full items-center justify-between text-left font-mono text-[11px] uppercase tracking-wider text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <span>Dev · Connection Diagnostics ({diagnostics.iceProvider})</span>
            <span>{showDiagnostics ? 'Hide' : 'Show'}</span>
          </button>

          {showDiagnostics && (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-[var(--color-hairline)] pt-3 font-mono text-[11px] sm:grid-cols-4">
              <div>
                <dt className="text-[var(--color-ink-muted)]">Role</dt>
                <dd className="text-[var(--color-ink)]">{callerRole}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">Channel</dt>
                <dd className="text-[var(--color-ink)]">{diagnostics.signalingChannelStatus}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">Signaling</dt>
                <dd className="text-[var(--color-ink)]">{diagnostics.signalingState}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">ICE Gathering</dt>
                <dd className="text-[var(--color-ink)]">{diagnostics.iceGatheringState}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">ICE State</dt>
                <dd className="text-[var(--color-ink)]">{diagnostics.iceConnectionState}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">Peer State</dt>
                <dd className="text-[var(--color-ink)]">{diagnostics.connectionState}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">Offers / Answers</dt>
                <dd className="text-[var(--color-ink)]">
                  O:{diagnostics.offersSent}↑/{diagnostics.offersReceived}↓ · A:{diagnostics.answersSent}↑/{diagnostics.answersReceived}↓
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">ICE Candidates</dt>
                <dd className="text-[var(--color-ink)]">
                  {diagnostics.iceCandidatesSent}↑ / {diagnostics.iceCandidatesReceived}↓ ({diagnostics.iceCandidatesAdded} ok, {diagnostics.iceCandidatesQueued} q)
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">Streams</dt>
                <dd className="text-[var(--color-ink)]">
                  Local:{diagnostics.hasLocalStream ? 'yes' : 'no'} · Remote:{diagnostics.hasRemoteStream ? `${diagnostics.remoteTrackCount}tk` : 'no'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-ink-muted)]">ICE Pair</dt>
                <dd className="text-[var(--color-ink)]">{diagnostics.selectedCandidatePair}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--color-ink-muted)]">Last Event</dt>
                <dd className="truncate text-[var(--color-ink)]">{diagnostics.lastEvent}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
