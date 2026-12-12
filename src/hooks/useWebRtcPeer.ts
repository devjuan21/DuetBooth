import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getWebRtcIceConfig } from '../lib/webrtcConfig';
import { sendWebRtcSignal } from '../services/photoboothService';
import type {
  ParticipantRole,
  WebRtcSignalRecord,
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
  reconnect: () => void;
  disconnect: () => void;
}

/**
 * Real peer-to-peer WebRTC camera streaming hook using MDN Perfect Negotiation
 * over Supabase Realtime + RLS-protected `photobooth_webrtc_signals`.
 *
 * - `guest` acts as the polite peer; `creator` acts as the impolite peer.
 * - Independent from photo capture & Supabase Storage synchronization.
 * - Automatically replaces video tracks when switching front/rear camera.
 * - Handles glare, queued ICE candidates, transient ICE restarts, and teardown.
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
  const { iceServers, hasTurnConfigured } = getWebRtcIceConfig();

  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [phase, setPhase] = useState<PeerConnectionPhase>('idle');
  const [iceState, setIceState] = useState<RTCIceConnectionState>('new');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reconnectNonce, setReconnectNonce] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const isSettingRemoteAnswerPendingRef = useRef(false);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const iceRestartTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const isPolite = callerRole === 'guest';

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  const emitSignal = useCallback(
    async (type: WebRtcSignalType, payload: Record<string, unknown>) => {
      if (!invitationToken) return;
      try {
        await sendWebRtcSignal(invitationToken, type, payload);
      } catch (err) {
        if (mountedRef.current) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Signaling error occurred.'
          );
        }
      }
    },
    [invitationToken]
  );

  const cleanupPeerConnection = useCallback((sendBye = false) => {
    if (iceRestartTimerRef.current !== null) {
      window.clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }

    if (sendBye && pcRef.current) {
      void emitSignal('bye', { ts: Date.now() });
    }

    if (pcRef.current) {
      pcRef.current.onnegotiationneeded = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.onconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {
        // Ignore already-closed peer connection
      }
      pcRef.current = null;
    }

    videoSenderRef.current = null;
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;
    pendingCandidatesRef.current = [];

    if (mountedRef.current) {
      setRemoteStream(null);
      setIceState('closed');
    }
  }, [emitSignal]);

  const attachLocalTracks = useCallback((pc: RTCPeerConnection, stream: MediaStream | null) => {
    const videoTrack = stream?.getVideoTracks()[0] ?? null;

    if (videoSenderRef.current) {
      void videoSenderRef.current.replaceTrack(videoTrack).catch(() => {
        // If replaceTrack fails on an old sender, re-add on next negotiation
      });
      return;
    }

    if (videoTrack && stream) {
      try {
        videoSenderRef.current = pc.addTrack(videoTrack, stream);
      } catch {
        // Ignore duplicate track errors
      }
    }
  }, []);

  // Seamlessly hot-swap local video track when user activates camera or flips front/rear
  useEffect(() => {
    const pc = pcRef.current;
    if (!pc || pc.signalingState === 'closed') return;
    attachLocalTracks(pc, localStream);
  }, [localStream, attachLocalTracks]);

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingCandidatesRef.current.splice(0);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates from superseded offers
      }
    }
  }, []);

  const handleIncomingSignal = useCallback(
    async (record: WebRtcSignalRecord) => {
      if (!record || !record.id) return;
      if (callerId && record.sender_id === callerId) return;
      if (processedSignalIdsRef.current.has(record.id)) return;
      processedSignalIdsRef.current.add(record.id);

      const pc = pcRef.current;
      if (!pc || pc.signalingState === 'closed') return;

      try {
        if (record.signal_type === 'bye') {
          if (mountedRef.current) {
            setRemoteStream(null);
            setPhase('disconnected');
          }
          return;
        }

        if (record.signal_type === 'renegotiate') {
          if (!isPolite && pc.signalingState === 'stable') {
            makingOfferRef.current = true;
            try {
              const offer = await pc.createOffer({ iceRestart: true });
              await pc.setLocalDescription(offer);
              if (pc.localDescription) {
                await emitSignal('offer', {
                  type: pc.localDescription.type,
                  sdp: pc.localDescription.sdp,
                });
              }
            } finally {
              makingOfferRef.current = false;
            }
          }
          return;
        }

        if (record.signal_type === 'offer' || record.signal_type === 'answer') {
          const description: RTCSessionDescriptionInit = {
            type: record.signal_type,
            sdp: String(record.payload.sdp ?? ''),
          };

          const readyForOffer =
            !makingOfferRef.current &&
            (pc.signalingState === 'stable' || isSettingRemoteAnswerPendingRef.current);
          const offerCollision = description.type === 'offer' && !readyForOffer;

          ignoreOfferRef.current = !isPolite && offerCollision;
          if (ignoreOfferRef.current) {
            return;
          }

          isSettingRemoteAnswerPendingRef.current = description.type === 'answer';
          await pc.setRemoteDescription(description);
          isSettingRemoteAnswerPendingRef.current = false;

          await flushPendingCandidates(pc);

          if (description.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              await emitSignal('answer', {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              });
            }
          }
          return;
        }

        if (record.signal_type === 'ice-candidate') {
          const candidate = record.payload.candidate as RTCIceCandidateInit | undefined;
          if (!candidate) return;
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              if (!ignoreOfferRef.current) {
                // Ignore harmless stale candidate
              }
            }
          } else {
            pendingCandidatesRef.current.push(candidate);
          }
        }
      } catch (err) {
        if (mountedRef.current) {
          setErrorMessage(
            err instanceof Error ? err.message : 'WebRTC negotiation error.'
          );
        }
      }
    },
    [callerId, emitSignal, flushPendingCandidates, isPolite]
  );

  // Main PeerConnection + Supabase Realtime signaling lifecycle
  useEffect(() => {
    mountedRef.current = true;

    if (!enabled || !sessionId || !invitationToken || !callerId || !callerRole) {
      cleanupPeerConnection(false);
      setPhase('idle');
      return;
    }

    if (!peerPresent) {
      cleanupPeerConnection(false);
      setPhase('waiting-for-peer');
      setErrorMessage(null);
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

    const pc = new RTCPeerConnection({
      iceServers,
      iceCandidatePoolSize: 4,
    });
    pcRef.current = pc;
    setIceState(pc.iceConnectionState);

    // Ensure bidirectional video transceiver so peer receives video even if one camera is temporarily off
    if (localStreamRef.current?.getVideoTracks().length) {
      attachLocalTracks(pc, localStreamRef.current);
    } else {
      const transceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
      videoSenderRef.current = transceiver.sender;
    }

    pc.ontrack = (event) => {
      if (!mountedRef.current) return;
      const incomingStream =
        event.streams && event.streams[0]
          ? event.streams[0]
          : new MediaStream([event.track]);
      setRemoteStream(incomingStream);
      setPhase('connected');
      setErrorMessage(null);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void emitSignal('ice-candidate', {
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.onnegotiationneeded = async () => {
      if (pc.signalingState === 'closed') return;
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          await emitSignal('offer', {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          });
        }
      } catch {
        // Handled by Perfect Negotiation retry
      } finally {
        makingOfferRef.current = false;
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!mountedRef.current) return;
      const state = pc.iceConnectionState;
      setIceState(state);

      if (state === 'connected' || state === 'completed') {
        if (iceRestartTimerRef.current !== null) {
          window.clearTimeout(iceRestartTimerRef.current);
          iceRestartTimerRef.current = null;
        }
        setPhase('connected');
        setErrorMessage(null);
      } else if (state === 'checking') {
        setPhase('connecting');
      } else if (state === 'disconnected') {
        setPhase('reconnecting');
        // Attempt graceful ICE restart if still disconnected after 2.5s
        if (iceRestartTimerRef.current === null) {
          iceRestartTimerRef.current = window.setTimeout(() => {
            iceRestartTimerRef.current = null;
            if (pcRef.current === pc && pc.iceConnectionState === 'disconnected') {
              try {
                pc.restartIce();
                void emitSignal('renegotiate', { ts: Date.now() });
              } catch {
                // Ignore
              }
            }
          }, 2500);
        }
      } else if (state === 'failed') {
        setPhase('failed');
        setErrorMessage(
          hasTurnConfigured
            ? 'Peer video connection failed. Click Reconnect to try again.'
            : 'Direct peer-to-peer connection failed across these networks. Configure a TURN server in .env or click Reconnect.'
        );
      } else if (state === 'closed') {
        setPhase('disconnected');
      }
    };

    pc.onconnectionstatechange = () => {
      if (!mountedRef.current) return;
      if (pc.connectionState === 'connected') {
        setPhase('connected');
      } else if (pc.connectionState === 'failed') {
        setPhase('failed');
      }
    };

    // Subscribe to Realtime INSERTs on photobooth_webrtc_signals for this session
    const signalChannel = supabase
      ? supabase
          .channel(`webrtc-signals:${sessionId}:${reconnectNonce}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'photobooth_webrtc_signals',
              filter: `session_id=eq.${sessionId}`,
            },
            (payload) => {
              const row = payload.new as WebRtcSignalRecord;
              void handleIncomingSignal(row);
            }
          )
          .subscribe(async (status) => {
            if (status !== 'SUBSCRIBED') return;

            // Fetch any recent signals from the last 15 seconds so late-joining peer catches the offer
            const sinceIso = new Date(Date.now() - 15_000).toISOString();
            const { data: recentSignals } = await supabase!
              .from('photobooth_webrtc_signals')
              .select('*')
              .eq('session_id', sessionId)
              .gte('created_at', sinceIso)
              .order('created_at', { ascending: true });

            if (recentSignals && recentSignals.length > 0) {
              for (const sig of recentSignals as WebRtcSignalRecord[]) {
                await handleIncomingSignal(sig);
              }
            }

            // If we are the creator (impolite peer) and no offer was sent yet, kick off negotiation
            if (!isPolite && pc.signalingState === 'stable' && !pc.remoteDescription) {
              try {
                makingOfferRef.current = true;
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                if (pc.localDescription) {
                  await emitSignal('offer', {
                    type: pc.localDescription.type,
                    sdp: pc.localDescription.sdp,
                  });
                }
              } catch {
                // Ignore
              } finally {
                makingOfferRef.current = false;
              }
            }
          })
      : null;

    return () => {
      if (signalChannel && supabase) {
        void supabase.removeChannel(signalChannel);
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
    setReconnectNonce((n) => n + 1);
  }, []);

  const disconnect = useCallback(() => {
    cleanupPeerConnection(true);
    setPhase('disconnected');
  }, [cleanupPeerConnection]);

  return {
    remoteStream,
    phase,
    iceState,
    hasTurnConfigured,
    errorMessage,
    reconnect,
    disconnect,
  };
}
