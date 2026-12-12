import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  fetchWebRtcIceConfig,
  getFallbackStunConfig,
} from '../lib/webrtcConfig';
import {
  getRecentWebRtcSignals,
  sendWebRtcSignal,
} from '../services/photoboothService';
import type {
  ParticipantRole,
  WebRtcSignalType,
} from '../types/photobooth';

export type PeerConnectionPhase =
  | 'idle'
  | 'waiting-for-peer'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed'
  | 'disconnected';

export interface WebRtcDiagnostics {
  signalingChannelStatus: string;
  signalingState: RTCSignalingState | 'none';
  iceGatheringState: RTCIceGatheringState | 'none';
  iceConnectionState: RTCIceConnectionState | 'none';
  connectionState: RTCPeerConnectionState | 'none';
  hasLocalStream: boolean;
  hasRemoteStream: boolean;
  remoteTrackCount: number;
  offersSent: number;
  offersReceived: number;
  answersSent: number;
  answersReceived: number;
  iceCandidatesSent: number;
  iceCandidatesReceived: number;
  iceCandidatesAdded: number;
  iceCandidatesQueued: number;
  hasTurnConfigured: boolean;
  iceProvider: string;
  selectedCandidatePair: string;
  lastEvent: string;
}

interface BroadcastSignalEnvelope {
  clientSignalId: string;
  senderId: string;
  signalType: WebRtcSignalType;
  payload: Record<string, unknown>;
}

interface UseWebRtcPeerOptions {
  enabled: boolean;
  sessionId: string | undefined;
  invitationToken: string | undefined;
  callerId: string | null;
  callerRole: ParticipantRole | null;
  peerPresent: boolean;
  localStream: MediaStream | null;
}

export interface UseWebRtcPeerReturn {
  remoteStream: MediaStream | null;
  phase: PeerConnectionPhase;
  iceState: RTCIceConnectionState;
  hasTurnConfigured: boolean;
  errorMessage: string | null;
  diagnostics: WebRtcDiagnostics;
  reconnect: () => void;
  disconnect: () => void;
}

const INITIAL_DIAGNOSTICS: WebRtcDiagnostics = {
  signalingChannelStatus: 'idle',
  signalingState: 'none',
  iceGatheringState: 'none',
  iceConnectionState: 'none',
  connectionState: 'none',
  hasLocalStream: false,
  hasRemoteStream: false,
  remoteTrackCount: 0,
  offersSent: 0,
  offersReceived: 0,
  answersSent: 0,
  answersReceived: 0,
  iceCandidatesSent: 0,
  iceCandidatesReceived: 0,
  iceCandidatesAdded: 0,
  iceCandidatesQueued: 0,
  hasTurnConfigured: false,
  iceProvider: 'stun-only',
  selectedCandidatePair: 'none',
  lastEvent: 'Initializing',
};

function makeSignalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Deterministic, glare-free WebRTC peer-to-peer camera streaming hook.
 *
 * - Creator is the sole offerer; Guest never sends unprompted offers (only answers + 'ready').
 * - Dual-transport signaling: instant Supabase Realtime Broadcast + durable DB RPC catch-up.
 * - Server-side ICE/TURN credential loading via `webrtc-ice-config` Edge Function with STUN fallback.
 * - Seamless `replaceTrack` on camera enable/disable or front/rear flip.
 * - Independent from photo capture & Supabase Storage synchronization.
 */
export function useWebRtcPeer({
  enabled,
  sessionId,
  invitationToken,
  callerId,
  callerRole,
  peerPresent,
  localStream,
}: UseWebRtcPeerOptions): UseWebRtcPeerReturn {
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [phase, setPhase] = useState<PeerConnectionPhase>('idle');
  const [iceState, setIceState] = useState<RTCIceConnectionState>('new');
  const [hasTurnConfigured, setHasTurnConfigured] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<WebRtcDiagnostics>(INITIAL_DIAGNOSTICS);
  const [reconnectNonce, setReconnectNonce] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(
    null
  );
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const iceRestartTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const lastReconnectAtRef = useRef<number>(0);
  const lastOfferSentAtRef = useRef<number>(0);
  const offerCountRef = useRef<number>(0);
  const mountedRef = useRef(true);

  const patchDiag = useCallback((patch: Partial<WebRtcDiagnostics>) => {
    if (!mountedRef.current) return;
    setDiagnostics((prev) => ({ ...prev, ...patch }));
  }, []);

  const bumpDiag = useCallback(
    (
      key:
        | 'offersSent'
        | 'offersReceived'
        | 'answersSent'
        | 'answersReceived'
        | 'iceCandidatesSent'
        | 'iceCandidatesReceived'
        | 'iceCandidatesAdded',
      lastEvent?: string
    ) => {
      if (!mountedRef.current) return;
      setDiagnostics((prev) => ({
        ...prev,
        [key]: prev[key] + 1,
        ...(lastEvent ? { lastEvent } : {}),
      }));
    },
    []
  );

  const emitSignal = useCallback(
    async (
      signalType: WebRtcSignalType,
      payload: Record<string, unknown>,
      persistToDb = true
    ) => {
      if (!invitationToken || !callerId) return;
      const clientSignalId = makeSignalId();
      const envelope: BroadcastSignalEnvelope = {
        clientSignalId,
        senderId: callerId,
        signalType,
        payload,
      };

      // 1. Fast path: Supabase Realtime Broadcast (<50ms)
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'webrtc_signal',
          payload: envelope,
        });
      }

      // 2. Durable path: RLS-protected Postgres RPC for late-joiner/reconnect catch-up
      if (persistToDb) {
        try {
          await sendWebRtcSignal(invitationToken, signalType, {
            ...payload,
            clientSignalId,
          });
        } catch (err) {
          if (mountedRef.current) {
            patchDiag({
              lastEvent: `Signal persist error (${signalType}): ${
                err instanceof Error ? err.message : 'unknown'
              }`,
            });
          }
        }
      }
    },
    [callerId, invitationToken, patchDiag]
  );

  // Sync localStream ref and hot-swap outgoing video track without dropping the call
  useEffect(() => {
    localStreamRef.current = localStream;
    const videoTrack = localStream?.getVideoTracks()[0] ?? null;
    patchDiag({ hasLocalStream: Boolean(videoTrack) });

    const pc = pcRef.current;
    if (!pc || pc.signalingState === 'closed') return;

    const syncLocalTrack = async () => {
      const videoTransceiver = pc
        .getTransceivers()
        .find(
          (t) =>
            t.sender === videoSenderRef.current ||
            t.receiver.track?.kind === 'video' ||
            t.sender.track?.kind === 'video'
        );

      if (videoTransceiver) {
        videoSenderRef.current = videoTransceiver.sender;
        if (videoTrack) {
          if (videoTransceiver.direction !== 'sendrecv') {
            videoTransceiver.direction = 'sendrecv';
          }
          try {
            await videoTransceiver.sender.replaceTrack(videoTrack);
          } catch {
            // Non-fatal if sender is closing
          }
          // If the negotiated SDP direction wasn't sending yet, trigger clean renegotiation
          if (
            pc.signalingState === 'stable' &&
            videoTransceiver.currentDirection &&
            videoTransceiver.currentDirection !== 'sendrecv' &&
            videoTransceiver.currentDirection !== 'sendonly'
          ) {
            void emitSignal('renegotiate', { ts: Date.now() });
          }
        } else {
          try {
            await videoTransceiver.sender.replaceTrack(null);
          } catch {
            // Non-fatal
          }
        }
      } else if (callerRole === 'creator' && videoTrack && localStream) {
        try {
          videoSenderRef.current = pc.addTrack(videoTrack, localStream);
        } catch {
          // Ignore duplicate track
        }
      }
    };

    void syncLocalTrack();
  }, [localStream, callerRole, emitSignal, patchDiag]);

  const clearTimers = useCallback(() => {
    if (iceRestartTimerRef.current !== null) {
      window.clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const cleanupPeerConnection = useCallback(
    (sendBye = false) => {
      clearTimers();

      if (sendBye && pcRef.current) {
        void emitSignal('bye', { ts: Date.now() }, false);
      }

      if (pcRef.current) {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onicegatheringstatechange = null;
        pcRef.current.onsignalingstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        try {
          pcRef.current.close();
        } catch {
          // Already closed
        }
        pcRef.current = null;
      }

      videoSenderRef.current = null;
      pendingCandidatesRef.current = [];
      offerCountRef.current = 0;

      if (mountedRef.current) {
        setRemoteStream(null);
        setIceState('closed');
      }
    },
    [clearTimers, emitSignal]
  );

  // Main WebRTC + Supabase Signaling Lifecycle
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    if (!enabled || !sessionId || !invitationToken || !callerId || !callerRole) {
      cleanupPeerConnection(false);
      setPhase('idle');
      return;
    }

    if (!peerPresent) {
      cleanupPeerConnection(false);
      setPhase('waiting-for-peer');
      setErrorMessage(null);
      patchDiag({
        ...INITIAL_DIAGNOSTICS,
        hasLocalStream: Boolean(localStreamRef.current?.getVideoTracks().length),
        lastEvent: 'Waiting for friend to join session',
      });
      return;
    }

    if (typeof RTCPeerConnection === 'undefined') {
      setPhase('failed');
      setErrorMessage('WebRTC is not supported by this browser.');
      return;
    }

    setErrorMessage(null);
    setPhase('connecting');
    processedSignalIdsRef.current.clear();
    pendingCandidatesRef.current = [];
    offerCountRef.current = 0;
    setDiagnostics({
      ...INITIAL_DIAGNOSTICS,
      hasLocalStream: Boolean(localStreamRef.current?.getVideoTracks().length),
      lastEvent: 'Loading ICE servers…',
    });

    const isCreator = callerRole === 'creator';

    const startPeerSession = async () => {
      const iceConfig = await fetchWebRtcIceConfig(invitationToken).catch(() =>
        getFallbackStunConfig()
      );
      if (cancelled || !mountedRef.current) return;

      setHasTurnConfigured(iceConfig.hasTurnConfigured);
      patchDiag({
        hasTurnConfigured: iceConfig.hasTurnConfigured,
        iceProvider: iceConfig.provider,
        lastEvent: `RTCPeerConnection created (${iceConfig.provider})`,
      });

      const pc = new RTCPeerConnection({
        iceServers: iceConfig.iceServers,
        iceCandidatePoolSize: 4,
      });
      pcRef.current = pc;
      setIceState(pc.iceConnectionState);

      patchDiag({
        signalingState: pc.signalingState,
        iceGatheringState: pc.iceGatheringState,
        iceConnectionState: pc.iceConnectionState,
        connectionState: pc.connectionState,
      });

      // Only Creator adds the initial video track/transceiver before creating the offer.
      // Guest binds its local track onto the transceiver created by setRemoteDescription(offer)
      // with direction = 'sendrecv' so the answer NEVER negotiates as 'recvonly'.
      if (isCreator) {
        const currentStream = localStreamRef.current;
        const localVideoTrack = currentStream?.getVideoTracks()[0] ?? null;
        if (localVideoTrack && currentStream) {
          videoSenderRef.current = pc.addTrack(localVideoTrack, currentStream);
        } else {
          const transceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
          videoSenderRef.current = transceiver.sender;
        }
      }

      const flushPendingCandidates = async () => {
        const queued = pendingCandidatesRef.current.splice(0);
        patchDiag({ iceCandidatesQueued: 0 });
        for (const cand of queued) {
          if (pc.signalingState === 'closed') break;
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
            bumpDiag('iceCandidatesAdded');
          } catch {
            // Ignore stale candidate from superseded offer
          }
        }
      };

      const inspectSelectedCandidatePair = async () => {
        if (cancelled || pcRef.current !== pc) return;
        try {
          const stats = await pc.getStats();
          let activePair: Record<string, unknown> | null = null;
          const candidates = new Map<string, Record<string, unknown>>();
          stats.forEach((report) => {
            if (report.type === 'local-candidate' || report.type === 'remote-candidate') {
              candidates.set(report.id, report as unknown as Record<string, unknown>);
            } else if (
              report.type === 'candidate-pair' &&
              (report.state === 'succeeded' || report.nominated)
            ) {
              activePair = report as unknown as Record<string, unknown>;
            }
          });
          if (activePair) {
            const pair = activePair as Record<string, unknown>;
            const local = candidates.get(String(pair.localCandidateId ?? ''));
            const remote = candidates.get(String(pair.remoteCandidateId ?? ''));
            const localDesc = local
              ? `${String(local.candidateType ?? '?')}/${String(local.protocol ?? '?')}`
              : '?';
            const remoteDesc = remote
              ? `${String(remote.candidateType ?? '?')}/${String(remote.protocol ?? '?')}`
              : '?';
            patchDiag({ selectedCandidatePair: `${localDesc} ↔ ${remoteDesc}` });
          }
        } catch {
          // Ignore stats read errors
        }
      };

      const sendCreatorOffer = async (iceRestart = false, force = false) => {
        if (!isCreator || cancelled || pcRef.current !== pc) return;
        const now = Date.now();
        // Prevent rapid back-to-back offers from clobbering an in-flight answer
        if (!force && now - lastOfferSentAtRef.current < 1500) {
          return;
        }
        lastOfferSentAtRef.current = now;
        try {
          if (pc.signalingState !== 'stable') {
            await pc.setLocalDescription({ type: 'rollback' });
          }
          const offer = await pc.createOffer({
            offerToReceiveVideo: true,
            offerToReceiveAudio: false,
            iceRestart: iceRestart || offerCountRef.current > 0,
          });
          if (cancelled || pcRef.current !== pc) return;
          await pc.setLocalDescription(offer);
          offerCountRef.current += 1;
          bumpDiag('offersSent', `Offer #${offerCountRef.current} sent`);
          if (pc.localDescription) {
            await emitSignal('offer', {
              type: pc.localDescription.type,
              sdp: pc.localDescription.sdp,
            });
          }
        } catch (err) {
          patchDiag({
            lastEvent: `Offer error: ${err instanceof Error ? err.message : 'unknown'}`,
          });
        }
      };

      const processSignal = async (
        signalId: string,
        senderId: string,
        signalType: WebRtcSignalType,
        payload: Record<string, unknown>
      ) => {
        if (cancelled || !mountedRef.current) return;
        if (senderId === callerId) return;
        if (processedSignalIdsRef.current.has(signalId)) return;
        processedSignalIdsRef.current.add(signalId);

        if (pc.signalingState === 'closed') return;

        try {
          if (signalType === 'ready' || signalType === 'renegotiate') {
            patchDiag({ lastEvent: `Peer sent ${signalType}` });
            if (isCreator) {
              await sendCreatorOffer(signalType === 'renegotiate');
            }
            return;
          }

          if (signalType === 'bye') {
            patchDiag({ lastEvent: 'Peer disconnected video' });
            setRemoteStream(null);
            setPhase('disconnected');
            return;
          }

          if (signalType === 'offer') {
            bumpDiag('offersReceived', 'Offer received');
            // Only guest accepts offers; creator is sole offerer
            if (isCreator) return;

            const sdp = String(payload.sdp ?? '');
            if (!sdp) return;

            if (pc.signalingState !== 'stable') {
              await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription({ type: 'offer', sdp });
            await flushPendingCandidates();

            // Bind guest's local video track directly onto the offer's video transceiver
            // and force direction = 'sendrecv' so the answer ALWAYS sends guest video to creator.
            const videoTransceiver = pc
              .getTransceivers()
              .find(
                (t) =>
                  t.receiver.track?.kind === 'video' ||
                  t.sender.track?.kind === 'video'
              );
            const guestVideoTrack =
              localStreamRef.current?.getVideoTracks()[0] ?? null;

            if (videoTransceiver) {
              videoTransceiver.direction = 'sendrecv';
              videoSenderRef.current = videoTransceiver.sender;
              if (guestVideoTrack) {
                await videoTransceiver.sender.replaceTrack(guestVideoTrack);
              }
            } else if (guestVideoTrack && localStreamRef.current) {
              videoSenderRef.current = pc.addTrack(
                guestVideoTrack,
                localStreamRef.current
              );
            }

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            bumpDiag('answersSent', 'Answer sent (sendrecv)');
            if (pc.localDescription) {
              await emitSignal('answer', {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              });
            }
            return;
          }

          if (signalType === 'answer') {
            bumpDiag('answersReceived', 'Answer received');
            if (!isCreator) return;
            if (pc.signalingState !== 'have-local-offer') {
              return;
            }
            const sdp = String(payload.sdp ?? '');
            if (!sdp) return;
            await pc.setRemoteDescription({ type: 'answer', sdp });
            await flushPendingCandidates();
            patchDiag({ lastEvent: 'Remote answer applied — checking ICE' });
            return;
          }

          if (signalType === 'ice-candidate') {
            const candidate = payload.candidate as RTCIceCandidateInit | undefined;
            if (!candidate || !candidate.candidate) return;
            bumpDiag('iceCandidatesReceived');
            if (pc.remoteDescription && pc.remoteDescription.type) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
                bumpDiag('iceCandidatesAdded');
              } catch {
                // Ignore stale candidate
              }
            } else {
              pendingCandidatesRef.current.push(candidate);
              patchDiag({ iceCandidatesQueued: pendingCandidatesRef.current.length });
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Signaling error';
          patchDiag({ lastEvent: `Signal error (${signalType}): ${msg}` });
        }
      };

      // PeerConnection event handlers
      pc.ontrack = (event) => {
        if (cancelled || !mountedRef.current) return;
        const tracks =
          event.streams && event.streams[0]
            ? event.streams[0].getVideoTracks()
            : [event.track];
        const freshStream = new MediaStream(tracks.length > 0 ? tracks : [event.track]);
        setRemoteStream(freshStream);
        setPhase('connected');
        setErrorMessage(null);
        clearTimers();
        patchDiag({
          hasRemoteStream: true,
          remoteTrackCount: freshStream.getTracks().length,
          lastEvent: 'Remote video track received',
        });
      };

      pc.onicecandidate = (event) => {
        if (cancelled || !event.candidate) return;
        bumpDiag('iceCandidatesSent');
        void emitSignal('ice-candidate', {
          candidate: event.candidate.toJSON(),
        });
      };

      pc.onsignalingstatechange = () => {
        patchDiag({ signalingState: pc.signalingState });
      };

      pc.onicegatheringstatechange = () => {
        patchDiag({ iceGatheringState: pc.iceGatheringState });
      };

      pc.oniceconnectionstatechange = () => {
        if (cancelled || !mountedRef.current) return;
        const state = pc.iceConnectionState;
        setIceState(state);
        patchDiag({
          iceConnectionState: state,
          lastEvent: `ICE state → ${state}`,
        });

        if (state === 'connected' || state === 'completed') {
          clearTimers();
          setPhase('connected');
          setErrorMessage(null);
          void inspectSelectedCandidatePair();
        } else if (state === 'checking') {
          setPhase('connecting');
        } else if (state === 'disconnected') {
          setPhase('reconnecting');
          if (iceRestartTimerRef.current === null) {
            iceRestartTimerRef.current = window.setTimeout(() => {
              iceRestartTimerRef.current = null;
              if (pcRef.current === pc && pc.iceConnectionState === 'disconnected') {
                if (isCreator) {
                  void sendCreatorOffer(true);
                } else {
                  void emitSignal('renegotiate', { ts: Date.now() });
                }
              }
            }, 2500);
          }
        } else if (state === 'failed') {
          clearTimers();
          setPhase('failed');
          setErrorMessage(
            iceConfig.hasTurnConfigured
              ? 'Peer video connection failed across these networks. Click Reconnect Video to retry.'
              : 'Direct P2P connection failed (likely strict Wi-Fi/cellular NAT). Configure a server-side TURN relay or click Reconnect Video.'
          );
        } else if (state === 'closed') {
          setPhase('disconnected');
        }
      };

      pc.onconnectionstatechange = () => {
        if (cancelled || !mountedRef.current) return;
        patchDiag({ connectionState: pc.connectionState });
        if (pc.connectionState === 'connected') {
          clearTimers();
          setPhase('connected');
          setErrorMessage(null);
          void inspectSelectedCandidatePair();
        } else if (pc.connectionState === 'failed') {
          clearTimers();
          setPhase('failed');
          setErrorMessage(
            iceConfig.hasTurnConfigured
              ? 'Video connection failed. Click Reconnect Video to retry.'
              : 'Direct P2P connection failed across networks. Configure server-side TURN or click Reconnect Video.'
          );
        }
      };

      // Connection timeout guard so UI never hangs indefinitely on "Connecting Video..."
      connectTimeoutRef.current = window.setTimeout(() => {
        if (
          !cancelled &&
          mountedRef.current &&
          pcRef.current === pc &&
          pc.iceConnectionState !== 'connected' &&
          pc.iceConnectionState !== 'completed'
        ) {
          setPhase('failed');
          setErrorMessage(
            iceConfig.hasTurnConfigured
              ? 'Timed out connecting peer video. Click Reconnect Video to try again.'
              : 'Timed out establishing direct P2P video. Different networks (Wi-Fi ↔ mobile data) often require a TURN relay server.'
          );
          patchDiag({ lastEvent: 'Connection timed out (18s)' });
        }
      }, 18_000);

      // Subscribe to dedicated Supabase Realtime Broadcast channel for instant signaling
      if (!supabase) return;
      const channelName = `webrtc-live:${sessionId}`;
      const channel = supabase
        .channel(channelName, {
          config: { broadcast: { self: false } },
        })
        .on('broadcast', { event: 'webrtc_signal' }, ({ payload }) => {
          const env = payload as BroadcastSignalEnvelope | undefined;
          if (!env || !env.clientSignalId || !env.senderId) return;
          void processSignal(
            env.clientSignalId,
            env.senderId,
            env.signalType,
            env.payload ?? {}
          );
        })
        .subscribe(async (status) => {
          if (cancelled || !mountedRef.current) return;
          patchDiag({ signalingChannelStatus: status });

          if (status !== 'SUBSCRIBED') return;

          // Catch up only the latest relevant signals (prevents offer storms from stale history)
          const recent = await getRecentWebRtcSignals(invitationToken, 20);
          if (cancelled || !mountedRef.current) return;

          if (isCreator) {
            // Creator ignores historical 'ready' bursts and sends ONE clean initial offer
            await sendCreatorOffer(reconnectNonce > 0, true);
          } else {
            // Guest applies ONLY the single most recent offer (and subsequent ICE candidates)
            let latestOfferIdx = -1;
            for (let i = recent.length - 1; i >= 0; i--) {
              if (recent[i].signal_type === 'offer') {
                latestOfferIdx = i;
                break;
              }
            }

            if (latestOfferIdx >= 0 && reconnectNonce === 0) {
              for (let i = latestOfferIdx; i < recent.length; i++) {
                const sig = recent[i];
                if (sig.signal_type !== 'offer' && sig.signal_type !== 'ice-candidate') {
                  continue;
                }
                const dedupId =
                  typeof sig.payload?.clientSignalId === 'string'
                    ? sig.payload.clientSignalId
                    : sig.id;
                await processSignal(
                  dedupId,
                  sig.sender_id,
                  sig.signal_type,
                  sig.payload ?? {}
                );
              }
            } else {
              // Request ONE fresh offer from creator
              patchDiag({ lastEvent: 'Signaling ready — requesting offer from host' });
              await emitSignal('ready', { ts: Date.now(), reconnect: reconnectNonce > 0 });
            }
          }
        });

      channelRef.current = channel;
    };

    void startPeerSession();

    return () => {
      cancelled = true;
      if (channelRef.current && supabase) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      cleanupPeerConnection(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, sessionId, invitationToken, callerId, callerRole, peerPresent, reconnectNonce]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reconnect = useCallback(() => {
    const now = Date.now();
    // Prevent rapid overlapping reconnect clicks
    if (now - lastReconnectAtRef.current < 800) return;
    lastReconnectAtRef.current = now;
    setReconnectNonce((n) => n + 1);
  }, []);

  const disconnect = useCallback(() => {
    if (channelRef.current && supabase) {
      void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    cleanupPeerConnection(true);
    setPhase('disconnected');
  }, [cleanupPeerConnection]);

  return {
    remoteStream,
    phase,
    iceState,
    hasTurnConfigured,
    errorMessage,
    diagnostics,
    reconnect,
    disconnect,
  };
}
