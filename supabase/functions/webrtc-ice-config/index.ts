import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEFAULT_STUN_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

async function generateCoturnHmacCredentials(
  turnUrls: string[],
  staticSecret: string,
  ttlSeconds = 3600
) {
  const expiry = Math.floor(Date.now() / 1000) + ttlSeconds;
  const username = `${expiry}:duetbooth`;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(staticSecret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(username));
  const bytes = new Uint8Array(sig);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const credential = btoa(binary);

  return {
    urls: turnUrls,
    username,
    credential,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const invitationToken =
      typeof body?.invitationToken === "string" ? body.invitationToken : "";
    const participantSecret =
      typeof body?.participantSecret === "string" ? body.participantSecret : "";

    if (!invitationToken || !participantSecret) {
      return new Response(
        JSON.stringify({ error: "Missing session credentials" }),
        {
          status: 401,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    // Verify caller is an authorized participant of this session via RPC
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (supabaseUrl && supabaseAnonKey) {
      const verifyRes = await fetch(
        `${supabaseUrl}/rest/v1/rpc/get_session_by_token`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
          },
          body: JSON.stringify({
            p_invitation_token: invitationToken,
            p_participant_secret: participantSecret,
          }),
        }
      );

      if (!verifyRes.ok) {
        return new Response(
          JSON.stringify({ error: "Session verification failed" }),
          {
            status: 403,
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          }
        );
      }

      const verifyData = await verifyRes.json();
      if (verifyData?.error || !verifyData?.caller_id) {
        return new Response(
          JSON.stringify({ error: "Unauthorized session participant" }),
          {
            status: 403,
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          }
        );
      }
    }

    // Provider 1: Cloudflare Calls TURN (ephemeral credentials via API, UDP + TCP + TLS)
    const cfTokenId = Deno.env.get("CLOUDFLARE_TURN_TOKEN_ID")?.trim();
    const cfApiToken = Deno.env.get("CLOUDFLARE_TURN_API_TOKEN")?.trim();
    if (cfTokenId && cfApiToken) {
      const cfRes = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${cfTokenId}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfApiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ttl: 3600 }),
        }
      );
      if (cfRes.ok) {
        const cfJson = await cfRes.json();
        const cfServers = Array.isArray(cfJson?.iceServers)
          ? cfJson.iceServers
          : cfJson?.iceServers
          ? [cfJson.iceServers]
          : [];
        if (cfServers.length > 0) {
          return new Response(
            JSON.stringify({
              iceServers: [...DEFAULT_STUN_SERVERS, ...cfServers],
              hasTurnConfigured: true,
              provider: "cloudflare-turn",
              ttlSeconds: 3600,
            }),
            {
              headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            }
          );
        }
      }
    }

    // Provider 2: Metered.ca TURN (short-lived ICE credentials via REST API)
    const meteredApp = Deno.env.get("METERED_APP_NAME")?.trim();
    const meteredKey = Deno.env.get("METERED_API_KEY")?.trim();
    if (meteredApp && meteredKey) {
      const mRes = await fetch(
        `https://${meteredApp}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`
      );
      if (mRes.ok) {
        const mServers = await mRes.json();
        if (Array.isArray(mServers) && mServers.length > 0) {
          return new Response(
            JSON.stringify({
              iceServers: [...DEFAULT_STUN_SERVERS, ...mServers],
              hasTurnConfigured: true,
              provider: "metered-turn",
              ttlSeconds: 3600,
            }),
            {
              headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
            }
          );
        }
      }
    }

    // Provider 3: Self-hosted coturn with HMAC-SHA1 temporary credentials
    const turnUrlsRaw = Deno.env.get("TURN_URLS")?.trim();
    const turnStaticSecret = Deno.env.get("TURN_STATIC_AUTH_SECRET")?.trim();
    if (turnUrlsRaw && turnStaticSecret) {
      const urls = turnUrlsRaw
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length > 0) {
        const turnServer = await generateCoturnHmacCredentials(
          urls,
          turnStaticSecret,
          3600
        );
        return new Response(
          JSON.stringify({
            iceServers: [...DEFAULT_STUN_SERVERS, turnServer],
            hasTurnConfigured: true,
            provider: "coturn-hmac",
            ttlSeconds: 3600,
          }),
          {
            headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
          }
        );
      }
    }

    // Fallback: STUN only (no TURN secrets configured server-side yet)
    return new Response(
      JSON.stringify({
        iceServers: DEFAULT_STUN_SERVERS,
        hasTurnConfigured: false,
        provider: "stun-only",
        ttlSeconds: 3600,
      }),
      {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        iceServers: DEFAULT_STUN_SERVERS,
        hasTurnConfigured: false,
        provider: "stun-fallback",
        error: err instanceof Error ? err.message : "ICE config error",
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  }
});
