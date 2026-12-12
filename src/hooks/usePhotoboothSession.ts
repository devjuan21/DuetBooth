import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  fetchSessionByToken,
  getSignedMediaUrls,
  measureServerClockOffsetMs,
} from '../services/photoboothService';
import type {
  ParticipantRole,
  PhotoboothParticipant,
  PhotoboothPhoto,
  PhotoboothResult,
  PhotoboothSession,
  SessionStatePayload,
  SyncedCaptureState,
  TemplateCustomization,
} from '../types/photobooth';

export interface CustomizationSyncPatch {
  senderId: string;
  ts: number;
  patch: Partial<TemplateCustomization>;
}

export interface LiveCaptureBroadcast {
  captureState: SyncedCaptureState;
  serverNow?: string;
  senderId?: string;
  ts: number;
}

export interface CaptureFeedbackEvent {
  captureId: string;
  photoOrder: number;
  role: ParticipantRole;
  kind: 'uploaded' | 'failed';
  reason?: string;
  ts: number;
}

export interface UsePhotoboothSessionReturn {
  loading: boolean;
  errorCode: 'NOT_FOUND' | 'EXPIRED' | 'CANCELLED' | 'SESSION_FULL' | 'ERROR' | null;
  errorMessage: string | null;
  session: PhotoboothSession | null;
  participants: PhotoboothParticipant[];
  photos: PhotoboothPhoto[];
  result: PhotoboothResult | null;
  callerRole: 'creator' | 'guest' | null;
  callerId: string | null;
  signedUrls: Record<string, string>;
  connectionState: 'connecting' | 'connected' | 'reconnecting';
  peerOnline: boolean;
  invitationOpened: boolean;
  peerDisconnected: boolean;
  serverClockOffsetMs: number;
  refresh: () => Promise<void>;
  broadcastEvent: (event: string, payload?: Record<string, unknown>) => void;
  remoteCustomizationPatch: CustomizationSyncPatch | null;
  liveCaptureBroadcast: LiveCaptureBroadcast | null;
  captureFeedbackEvent: CaptureFeedbackEvent | null;
}

export function usePhotoboothSession(
  invitationToken: string | undefined
): UsePhotoboothSessionReturn {
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] =
    useState<UsePhotoboothSessionReturn['errorCode']>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [state, setState] = useState<SessionStatePayload | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [connectionState, setConnectionState] =
    useState<UsePhotoboothSessionReturn['connectionState']>('connecting');
  const [peerOnline, setPeerOnline] = useState(false);
  const [invitationOpened, setInvitationOpened] = useState(false);
  const [peerDisconnected, setPeerDisconnected] = useState(false);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [remoteCustomizationPatch, setRemoteCustomizationPatch] =
    useState<CustomizationSyncPatch | null>(null);
  const [liveCaptureBroadcast, setLiveCaptureBroadcast] =
    useState<LiveCaptureBroadcast | null>(null);
  const [captureFeedbackEvent, setCaptureFeedbackEvent] =
    useState<CaptureFeedbackEvent | null>(null);
  const wasPeerOnlineRef = useRef(false);
  const participantCountRef = useRef(0);
  participantCountRef.current = state?.participants.length ?? 0;

  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(
    null
  );

  const resolveMedia = useCallback(async (payload: SessionStatePayload) => {
    const paths: string[] = [];
    for (const p of payload.photos) {
      if (p.photo_url) paths.push(p.photo_url);
    }
    if (payload.result?.final_image_url) {
      paths.push(payload.result.final_image_url);
    }
    if (paths.length === 0) return;

    try {
      const urls = await getSignedMediaUrls(paths);
      setSignedUrls((prev) => ({ ...prev, ...urls }));
    } catch {
      // Signed URLs may fail before caller is an authenticated participant; ignore silently
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!invitationToken) return;
    try {
      const res = await fetchSessionByToken(invitationToken);
      if (!res.ok) {
        setErrorCode(res.code);
        setErrorMessage(res.message);
        setState(null);
      } else {
        setErrorCode(null);
        setErrorMessage(null);
        setState(res.data);
        if (res.data.server_now) {
          const serverMs = new Date(res.data.server_now).getTime();
          if (Number.isFinite(serverMs)) {
            setServerClockOffsetMs(Math.round(serverMs - Date.now()));
          }
        }
        await resolveMedia(res.data);
      }
    } catch (err) {
      setErrorCode('ERROR');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load photobooth session.'
      );
    } finally {
      setLoading(false);
    }
  }, [invitationToken, resolveMedia]);

  useEffect(() => {
    setLoading(true);
    void refresh();
    void measureServerClockOffsetMs()
      .then((offset) => setServerClockOffsetMs(offset))
      .catch(() => {
        // Fallback to 0 offset if server time RPC is unavailable
      });
  }, [refresh]);

  // Subscribe to Realtime changes once we know the session ID
  const sessionId = state?.session.id;
  const callerId = state?.caller_id;

  useEffect(() => {
    if (!supabase || !sessionId || !invitationToken) return;

    const channel = supabase.channel(`photobooth:${sessionId}`, {
      config: {
        presence: {
          key: callerId ?? `visitor-${Math.random().toString(36).slice(2, 8)}`,
        },
      },
    });

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'photobooth_sessions',
          filter: `id=eq.${sessionId}`,
        },
        () => {
          void refresh();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'photobooth_participants',
          filter: `session_id=eq.${sessionId}`,
        },
        () => {
          void refresh();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'photobooth_photos',
          filter: `session_id=eq.${sessionId}`,
        },
        () => {
          void refresh();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'photobooth_results',
          filter: `session_id=eq.${sessionId}`,
        },
        () => {
          void refresh();
        }
      )
      .on('broadcast', { event: 'invitation_opened' }, () => {
        setInvitationOpened(true);
      })
      .on('broadcast', { event: 'participant_joined' }, () => {
        // Always verify actual persisted participant membership from Postgres
        void refresh();
      })
      .on('broadcast', { event: 'participant_presence_updated' }, () => {
        // Refresh persisted camera_ready / connection fields from Postgres
        void refresh();
      })
      .on('broadcast', { event: 'customization_sync' }, ({ payload }) => {
        const data = payload as CustomizationSyncPatch | undefined;
        if (!data || !data.patch) return;
        if (callerId && data.senderId === callerId) return;
        setRemoteCustomizationPatch(data);
      })
      .on('broadcast', { event: 'capture_scheduled' }, ({ payload }) => {
        const data = payload as LiveCaptureBroadcast | undefined;
        if (!data || !data.captureState?.capture_id) return;
        if (data.serverNow) {
          const serverMs = new Date(data.serverNow).getTime();
          if (Number.isFinite(serverMs)) {
            setServerClockOffsetMs(Math.round(serverMs - Date.now()));
          }
        }
        setLiveCaptureBroadcast(data);
      })
      .on('broadcast', { event: 'capture_photo_uploaded' }, ({ payload }) => {
        const data = payload as CaptureFeedbackEvent | undefined;
        if (!data || !data.captureId) return;
        setCaptureFeedbackEvent({ ...data, kind: 'uploaded' });
        void refresh();
      })
      .on('broadcast', { event: 'capture_participant_failed' }, ({ payload }) => {
        const data = payload as CaptureFeedbackEvent | undefined;
        if (!data || !data.captureId) return;
        setCaptureFeedbackEvent({ ...data, kind: 'failed' });
      })
      .on('presence', { event: 'sync' }, () => {
        const presenceState = channel.presenceState();
        const keys = Object.keys(presenceState);
        const others = callerId ? keys.filter((k) => k !== callerId) : keys;
        const nowOnline = others.length > 0;
        if (nowOnline) {
          wasPeerOnlineRef.current = true;
          setPeerDisconnected(false);
          setInvitationOpened(true);

          // If an authenticated guest/creator appears in presence while our local list is < 2, re-fetch from DB
          const otherMetas = others.flatMap(
            (k) => (presenceState[k] as Array<{ role?: string }> | undefined) ?? []
          );
          const hasAuthenticatedPeer = otherMetas.some(
            (m) => m.role === 'guest' || m.role === 'creator'
          );
          if (hasAuthenticatedPeer && participantCountRef.current < 2) {
            void refresh();
          }
        } else if (wasPeerOnlineRef.current) {
          setPeerDisconnected(true);
        }
        setPeerOnline(nowOnline);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setConnectionState('connected');
          await channel.track({
            online_at: new Date().toISOString(),
            role: state?.caller_role ?? 'visitor',
          });
          // Re-sync state on subscribe/reconnect so no join or capture event is missed
          void refresh();
          // Notify creator if this subscriber is the authenticated guest
          if (state?.caller_role === 'guest' && callerId) {
            void channel.send({
              type: 'broadcast',
              event: 'participant_joined',
              payload: { participantId: callerId, role: 'guest', ts: Date.now() },
            });
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setConnectionState('reconnecting');
        }
      });

    channelRef.current = channel;

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };

    window.addEventListener('online', handleVisibilityOrOnline);
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);

    return () => {
      window.removeEventListener('online', handleVisibilityOrOnline);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      void supabase?.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, callerId, invitationToken, refresh, state?.caller_role]);

  // Lightweight fallback re-sync ONLY while waiting for the 2nd participant to join
  // (guarantees transition even if a Realtime broadcast packet is dropped on mobile handoff)
  const participantCount = state?.participants.length ?? 0;
  const sessionStatus = state?.session.status;
  useEffect(() => {
    if (!sessionId || !invitationToken) return;
    if (participantCount >= 2) return;
    if (
      sessionStatus === 'completed' ||
      sessionStatus === 'cancelled' ||
      sessionStatus === 'expired'
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [sessionId, invitationToken, participantCount, sessionStatus, refresh]);

  const broadcastEvent = useCallback(
    (event: string, payload?: Record<string, unknown>) => {
      if (!channelRef.current) return;
      void channelRef.current.send({
        type: 'broadcast',
        event,
        payload: payload ?? {},
      });
    },
    []
  );

  return {
    loading,
    errorCode,
    errorMessage,
    session: state?.session ?? null,
    participants: state?.participants ?? [],
    photos: state?.photos ?? [],
    result: state?.result ?? null,
    callerRole: state?.caller_role ?? null,
    callerId: state?.caller_id ?? null,
    signedUrls,
    connectionState,
    peerOnline,
    invitationOpened,
    peerDisconnected,
    serverClockOffsetMs,
    refresh,
    broadcastEvent,
    remoteCustomizationPatch,
    liveCaptureBroadcast,
    captureFeedbackEvent,
  };
}
