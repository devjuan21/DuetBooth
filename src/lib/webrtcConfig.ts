import { supabase } from './supabase';
import { getParticipantSecret } from './sessionStorage';

/**
 * WebRTC ICE (STUN / TURN) configuration loader.
 *
 * Security: Permanent TURN credentials are NEVER exposed in frontend env vars.
 * Temporary TURN credentials are fetched server-side from the `webrtc-ice-config`
 * Supabase Edge Function (authorized per session participant), falling back cleanly
 * to public STUN servers when no server-side TURN provider is configured.
 */

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

export interface WebRtcIceConfigResult {
  iceServers: RTCIceServer[];
  hasTurnConfigured: boolean;
  provider: string;
}

export function getFallbackStunConfig(): WebRtcIceConfigResult {
  const stunEnv = import.meta.env.VITE_STUN_URLS as string | undefined;
  const stunUrls =
    stunEnv && stunEnv.trim()
      ? stunEnv
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean)
      : DEFAULT_STUN_URLS;

  return {
    iceServers: [{ urls: stunUrls }],
    hasTurnConfigured: false,
    provider: 'stun-only',
  };
}

export async function fetchWebRtcIceConfig(
  invitationToken: string | undefined
): Promise<WebRtcIceConfigResult> {
  const fallback = getFallbackStunConfig();
  if (!supabase || !invitationToken) return fallback;

  const participantSecret = getParticipantSecret(invitationToken);
  if (!participantSecret) return fallback;

  try {
    const { data, error } = await supabase.functions.invoke('webrtc-ice-config', {
      body: { invitationToken, participantSecret },
    });

    if (error || !data || !Array.isArray(data.iceServers) || data.iceServers.length === 0) {
      return fallback;
    }

    return {
      iceServers: data.iceServers as RTCIceServer[],
      hasTurnConfigured: Boolean(data.hasTurnConfigured),
      provider: String(data.provider ?? (data.hasTurnConfigured ? 'server-turn' : 'stun-only')),
    };
  } catch {
    return fallback;
  }
}
