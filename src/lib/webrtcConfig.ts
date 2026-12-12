/**
 * WebRTC ICE (STUN / TURN) configuration loader.
 *
 * Reads ICE server settings exclusively from environment variables — never
 * hardcodes private TURN credentials in source code.
 *
 * Supported env vars (see .env.example):
 * - VITE_WEBRTC_ICE_SERVERS: JSON-encoded RTCIceServer[]
 * - VITE_STUN_URLS: comma-separated STUN URLs (defaults to public Google STUN)
 * - VITE_TURN_URL, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL: TURN relay config
 */

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

export interface WebRtcIceConfigResult {
  iceServers: RTCIceServer[];
  hasTurnConfigured: boolean;
}

export function getWebRtcIceConfig(): WebRtcIceConfigResult {
  const rawJson = import.meta.env.VITE_WEBRTC_ICE_SERVERS as string | undefined;
  if (rawJson && rawJson.trim()) {
    try {
      const parsed = JSON.parse(rawJson) as RTCIceServer[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const hasTurn = parsed.some((srv) => {
          const urls = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
          return urls.some((u) => /^turns?:/i.test(String(u)));
        });
        return { iceServers: parsed, hasTurnConfigured: hasTurn };
      }
    } catch {
      // Fall through to individual STUN/TURN env vars if JSON is malformed
    }
  }

  const stunEnv = import.meta.env.VITE_STUN_URLS as string | undefined;
  const stunUrls =
    stunEnv && stunEnv.trim()
      ? stunEnv
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean)
      : DEFAULT_STUN_URLS;

  const iceServers: RTCIceServer[] = [{ urls: stunUrls }];

  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  const turnUsername = (
    import.meta.env.VITE_TURN_USERNAME as string | undefined
  )?.trim();
  const turnCredential = (
    import.meta.env.VITE_TURN_CREDENTIAL as string | undefined
  )?.trim();

  let hasTurnConfigured = false;
  if (turnUrl) {
    const turnUrls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (turnUrls.length > 0) {
      const turnServer: RTCIceServer = { urls: turnUrls };
      if (turnUsername) turnServer.username = turnUsername;
      if (turnCredential) turnServer.credential = turnCredential;
      iceServers.push(turnServer);
      hasTurnConfigured = true;
    }
  }

  return { iceServers, hasTurnConfigured };
}
