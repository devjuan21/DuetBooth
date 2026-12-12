import { ensureAnonymousAuth, supabase } from '../lib/supabase';
import {
  getParticipantSecret,
  saveParticipantSecret,
  saveSessionToHistory,
} from '../lib/sessionStorage';
import {
  isHeartGuideAvailable,
  isHeartGuideStyle,
  sanitizePhotoStyleForCount,
} from '../templates/heartLayout';
import type {
  CaptureMode,
  ParticipantRole,
  ParticipantStatus,
  PhotoCount,
  PhotoStyleId,
  PhotoboothSession,
  SessionStatePayload,
  SessionStatus,
  SyncedCaptureState,
  TemplateCustomization,
  TemplateId,
  WebRtcSignalType,
} from '../types/photobooth';

const MEDIA_BUCKET = 'photobooth-media';

function requireSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
    );
  }
  return supabase;
}

export async function createPhotoboothSession(
  creatorName: string,
  templateId: TemplateId,
  photoCount: PhotoCount,
  photoStyle: PhotoStyleId = 'free-style',
  captureMode: CaptureMode = 'async'
): Promise<{ session: PhotoboothSession; participantId: string }> {
  const client = requireSupabase();
  await ensureAnonymousAuth();

  if (isHeartGuideStyle(photoStyle) && !isHeartGuideAvailable(photoCount)) {
    throw new Error(
      'Heart Guide is available only for 2 or 3 photos per person.'
    );
  }

  let { data, error } = await client.rpc('create_photobooth_session', {
    p_creator_name: creatorName.trim(),
    p_template_id: templateId,
    p_photo_count: photoCount,
    p_photo_style: photoStyle,
    p_capture_mode: captureMode,
  });

  // Fallback if 005_webrtc_live_collaboration.sql migration has not been applied yet
  if (error && error.message.includes('create_photobooth_session')) {
    const fallback4 = await client.rpc('create_photobooth_session', {
      p_creator_name: creatorName.trim(),
      p_template_id: templateId,
      p_photo_count: photoCount,
      p_photo_style: photoStyle,
    });
    data = fallback4.data;
    error = fallback4.error;
  }

  // Fallback if 003_photo_style.sql migration has not been applied yet
  if (error && error.message.includes('create_photobooth_session')) {
    const fallback = await client.rpc('create_photobooth_session', {
      p_creator_name: creatorName.trim(),
      p_template_id: templateId,
      p_photo_count: photoCount,
    });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    throw new Error(error.message);
  }

  const session = {
    ...(data.session as PhotoboothSession),
    photo_style: (data.session as PhotoboothSession).photo_style ?? photoStyle,
    capture_mode: (data.session as PhotoboothSession).capture_mode ?? captureMode,
  };

  if (session.photo_count !== photoCount) {
    throw new Error(
      `Database session photo_count mismatch (expected ${photoCount}, database returned ${session.photo_count}). Please run the updated supabase/migrations/004_together_heart.sql in your Supabase SQL Editor.`
    );
  }
  const secret = data.participant_secret as string;
  const participantId = data.participant.id as string;

  saveParticipantSecret(session.invitation_token, secret);
  saveSessionToHistory({
    invitationToken: session.invitation_token,
    role: 'creator',
    displayName: creatorName.trim(),
    templateId,
    photoCount,
    createdAt: session.created_at,
  });

  return { session, participantId };
}

export type SessionLookupResult =
  | { ok: true; data: SessionStatePayload }
  | { ok: false; code: 'NOT_FOUND' | 'EXPIRED' | 'CANCELLED' | 'SESSION_FULL'; message: string };

export async function fetchSessionByToken(
  invitationToken: string
): Promise<SessionLookupResult> {
  const client = requireSupabase();
  await ensureAnonymousAuth();

  const secret = getParticipantSecret(invitationToken);

  const { data, error } = await client.rpc('get_session_by_token', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (data?.error) {
    const code = data.error as 'NOT_FOUND' | 'EXPIRED' | 'CANCELLED' | 'SESSION_FULL';
    const messages: Record<typeof code, string> = {
      NOT_FOUND: 'This photobooth invitation link does not exist or has been removed.',
      EXPIRED: 'This photobooth invitation has expired.',
      CANCELLED: 'The host cancelled this photobooth session.',
      SESSION_FULL: 'This two-person photobooth session already has both participants.',
    };
    return { ok: false, code, message: messages[code] };
  }

  const payload = data as SessionStatePayload;
  return {
    ok: true,
    data: {
      ...payload,
      session: {
        ...payload.session,
        photo_style: sanitizePhotoStyleForCount(
          payload.session.photo_style,
          payload.session.photo_count
        ),
      },
    },
  };
}

export async function joinPhotoboothSession(
  invitationToken: string,
  guestName: string
): Promise<{ session: PhotoboothSession; participantId: string }> {
  const client = requireSupabase();
  await ensureAnonymousAuth();

  const { data, error } = await client.rpc('join_photobooth_session', {
    p_invitation_token: invitationToken,
    p_guest_name: guestName.trim(),
  });

  if (error) {
    throw new Error(error.message);
  }

  if (data?.error) {
    throw new Error(
      data.error === 'SESSION_FULL'
        ? 'This session already has two participants.'
        : 'Unable to join this photobooth session.'
    );
  }

  const session = data.session as PhotoboothSession;
  saveParticipantSecret(invitationToken, data.participant_secret as string);
  saveSessionToHistory({
    invitationToken: session.invitation_token,
    role: 'guest',
    displayName: guestName.trim(),
    templateId: session.template_id,
    photoCount: session.photo_count,
    createdAt: session.created_at,
  });

  return { session, participantId: data.participant.id as string };
}

export async function updateParticipantStatus(
  invitationToken: string,
  status: ParticipantStatus,
  sessionStatus?: SessionStatus
): Promise<void> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) return;

  const { error } = await client.rpc('update_participant_status', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_status: status,
    p_session_status: sessionStatus ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function uploadAndSubmitPhotos(
  sessionId: string,
  invitationToken: string,
  role: ParticipantRole,
  blobs: Blob[]
): Promise<{ bothSubmitted: boolean }> {
  const client = requireSupabase();
  await ensureAnonymousAuth();

  const secret = getParticipantSecret(invitationToken);
  if (!secret) {
    throw new Error('Missing participant authorization for this session.');
  }

  const uploadedPaths = await Promise.all(
    blobs.map(async (blob, index) => {
      const order = index + 1;
      const path = `sessions/${sessionId}/${role}/${order}-${Date.now()}.jpg`;
      const { error: uploadError } = await client.storage
        .from(MEDIA_BUCKET)
        .upload(path, blob, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        throw new Error(`Failed to upload photo ${order}: ${uploadError.message}`);
      }
      return path;
    })
  );

  const { data, error } = await client.rpc('submit_participant_photos', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_photo_paths: uploadedPaths,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (data?.error) {
    throw new Error(
      data.error === 'ALREADY_SUBMITTED'
        ? 'Your photos have already been submitted for this session.'
        : `Submission error: ${data.error}`
    );
  }

  return { bothSubmitted: Boolean(data?.both_submitted) };
}

export async function getSignedMediaUrls(paths: string[]): Promise<Record<string, string>> {
  const client = requireSupabase();
  if (paths.length === 0) return {};

  const { data, error } = await client.storage
    .from(MEDIA_BUCKET)
    .createSignedUrls(paths, 3600);

  if (error || !data) {
    throw new Error(error?.message || 'Failed to sign media URLs');
  }

  const urlMap: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl) {
      urlMap[item.path] = item.signedUrl;
    }
  }
  return urlMap;
}

export async function uploadAndSaveCollage(
  sessionId: string,
  invitationToken: string,
  templateId: TemplateId,
  collageBlob: Blob
): Promise<string> {
  const client = requireSupabase();
  await ensureAnonymousAuth();

  const secret = getParticipantSecret(invitationToken);
  if (!secret) {
    throw new Error('Missing participant authorization.');
  }

  const path = `sessions/${sessionId}/result/collage-${Date.now()}.png`;
  const { error: uploadError } = await client.storage
    .from(MEDIA_BUCKET)
    .upload(path, collageBlob, {
      contentType: 'image/png',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Failed to upload collage: ${uploadError.message}`);
  }

  const { data, error } = await client.rpc('save_photobooth_result', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_final_image_path: path,
    p_template_id: templateId,
  });

  if (error) {
    throw new Error(error.message);
  }

  return (data?.result?.final_image_url as string) || path;
}

export async function cancelPhotoboothSession(invitationToken: string): Promise<void> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) {
    throw new Error('Only the session creator can cancel this invitation.');
  }

  const { error } = await client.rpc('cancel_photobooth_session', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
  });

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Estimates (serverNowMs - localDateNowMs) using round-trip midpoint compensation.
 */
export async function measureServerClockOffsetMs(): Promise<number> {
  const client = requireSupabase();
  const t0 = Date.now();
  const { data, error } = await client.rpc('get_server_time');
  const t1 = Date.now();
  if (error || !data) return 0;
  const serverMs = new Date(String(data)).getTime();
  if (!Number.isFinite(serverMs)) return 0;
  const midpoint = (t0 + t1) / 2;
  return Math.round(serverMs - midpoint);
}

export async function sendWebRtcSignal(
  invitationToken: string,
  signalType: WebRtcSignalType,
  payload: Record<string, unknown>
): Promise<{ id?: string; error?: string }> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) return { error: 'UNAUTHORIZED' };

  const { data, error } = await client.rpc('send_webrtc_signal', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_signal_type: signalType,
    p_payload: payload,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (data?.error) {
    return { error: String(data.error) };
  }

  return { id: data?.signal?.id as string | undefined };
}

export async function getRecentWebRtcSignals(
  invitationToken: string,
  sinceSeconds = 30
): Promise<Array<{
  id: string;
  session_id: string;
  sender_id: string;
  signal_type: WebRtcSignalType;
  payload: Record<string, unknown>;
  created_at: string;
}>> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) return [];

  const { data, error } = await client.rpc('get_recent_webrtc_signals', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_since_seconds: sinceSeconds,
  });

  if (error || !data?.ok || !Array.isArray(data.signals)) {
    return [];
  }

  return data.signals;
}

export async function updateLivePresence(
  invitationToken: string,
  isConnected: boolean,
  cameraReady: boolean,
  webrtcConnected = false,
  remoteVideoReady = false
): Promise<void> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) return;

  await client.rpc('update_live_presence', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_is_connected: isConnected,
    p_camera_ready: cameraReady,
    p_webrtc_connected: webrtcConnected,
    p_remote_video_ready: remoteVideoReady,
  });
}

export async function scheduleSyncedCapture(
  invitationToken: string,
  photoOrder: number,
  delayMs = 3400,
  target: 'both' | 'creator' | 'guest' = 'both',
  isRetake = false
): Promise<{
  captureState: SyncedCaptureState;
  serverNow: string;
  deduplicated: boolean;
}> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) {
    throw new Error('Missing participant authorization for this session.');
  }

  const { data, error } = await client.rpc('schedule_synced_capture', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_photo_order: photoOrder,
    p_delay_ms: delayMs,
    p_target: target,
    p_is_retake: isRetake,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (data?.error) {
    throw new Error(
      typeof data.message === 'string'
        ? data.message
        : `Unable to schedule capture: ${String(data.error)}`
    );
  }

  return {
    captureState: data.capture_state as SyncedCaptureState,
    serverNow: String(data.server_now),
    deduplicated: Boolean(data.deduplicated),
  };
}

export async function uploadAndUpsertLivePhoto(
  sessionId: string,
  invitationToken: string,
  role: ParticipantRole,
  photoOrder: number,
  blob: Blob,
  captureId?: string
): Promise<{
  creatorCount: number;
  guestCount: number;
  bothReady: boolean;
  captureState?: SyncedCaptureState;
}> {
  const client = requireSupabase();
  await ensureAnonymousAuth();

  const secret = getParticipantSecret(invitationToken);
  if (!secret) {
    throw new Error('Missing participant authorization for this session.');
  }

  const path = `sessions/${sessionId}/${role}/${photoOrder}-${Date.now()}.jpg`;
  const { error: uploadError } = await client.storage
    .from(MEDIA_BUCKET)
    .upload(path, blob, {
      contentType: 'image/jpeg',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Failed to upload photo ${photoOrder}: ${uploadError.message}`);
  }

  const { data, error } = await client.rpc('upsert_live_photo', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_photo_order: photoOrder,
    p_photo_path: path,
    p_capture_id: captureId ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (data?.error) {
    throw new Error(`Photo save error: ${String(data.error)}`);
  }

  return {
    creatorCount: Number(data?.creator_count ?? 0),
    guestCount: Number(data?.guest_count ?? 0),
    bothReady: Boolean(data?.both_ready),
    captureState: data?.capture_state as SyncedCaptureState | undefined,
  };
}

export async function finalizeLiveSession(
  invitationToken: string
): Promise<void> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) {
    throw new Error('Missing participant authorization for this session.');
  }

  const { data, error } = await client.rpc('finalize_live_session', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (data?.error) {
    if (data.error === 'INCOMPLETE_CAPTURES') {
      throw new Error(
        'Both participants must complete all required photos before customizing templates.'
      );
    }
    throw new Error(`Unable to finalize session: ${String(data.error)}`);
  }
}

export async function updateSharedCustomization(
  invitationToken: string,
  patch: Partial<TemplateCustomization>
): Promise<void> {
  const client = requireSupabase();
  const secret = getParticipantSecret(invitationToken);
  if (!secret) return;

  await client.rpc('update_shared_customization', {
    p_invitation_token: invitationToken,
    p_participant_secret: secret,
    p_patch: patch,
  });
}
