-- Backend WebRTC Capture Readiness Gate:
-- Enforces that Capture Together can ONLY be scheduled when BOTH participants
-- have active local cameras, healthy WebRTC connections, playable remote video,
-- and fresh heartbeats (no stale connected states).

alter table public.photobooth_participants
  add column if not exists webrtc_connected boolean not null default false,
  add column if not exists remote_video_ready boolean not null default false;

-- Update get_session_by_token to expose webrtc_connected & remote_video_ready
create or replace function public.get_session_by_token(
  p_invitation_token text,
  p_participant_secret text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_has_guest boolean;
  v_participants jsonb;
  v_photos jsonb;
  v_result jsonb;
begin
  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token;

  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  if v_session.expires_at < now() and v_session.status not in ('completed', 'cancelled') then
    update public.photobooth_sessions set status = 'expired' where id = v_session.id;
    v_session.status := 'expired';
  end if;

  if v_session.status = 'cancelled' then
    return jsonb_build_object('error', 'CANCELLED', 'session', to_jsonb(v_session));
  end if;

  if v_session.status = 'expired' then
    return jsonb_build_object('error', 'EXPIRED', 'session', to_jsonb(v_session));
  end if;

  if p_participant_secret is not null then
    select * into v_caller
    from public.photobooth_participants
    where session_id = v_session.id and participant_secret = p_participant_secret;

    if found and auth.uid() is not null and v_caller.auth_uid is distinct from auth.uid() then
      update public.photobooth_participants set auth_uid = auth.uid() where id = v_caller.id;
    end if;
  end if;

  select exists (
    select 1 from public.photobooth_participants
    where session_id = v_session.id and participant_role = 'guest'
  ) into v_has_guest;

  if v_caller.id is null and v_has_guest then
    return jsonb_build_object('error', 'SESSION_FULL');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'session_id', session_id,
    'display_name', display_name,
    'participant_role', participant_role,
    'status', status,
    'is_connected', is_connected,
    'camera_ready', camera_ready,
    'webrtc_connected', webrtc_connected,
    'remote_video_ready', remote_video_ready,
    'last_seen_at', last_seen_at,
    'joined_at', joined_at,
    'submitted_at', submitted_at
  ) order by joined_at asc), '[]'::jsonb)
  into v_participants
  from public.photobooth_participants
  where session_id = v_session.id;

  select coalesce(jsonb_agg(to_jsonb(p) order by p.photo_order asc), '[]'::jsonb)
  into v_photos
  from public.photobooth_photos p
  where p.session_id = v_session.id;

  select to_jsonb(r) into v_result
  from public.photobooth_results r
  where r.session_id = v_session.id;

  return jsonb_build_object(
    'session', to_jsonb(v_session),
    'participants', v_participants,
    'photos', v_photos,
    'result', v_result,
    'caller_role', v_caller.participant_role,
    'caller_id', v_caller.id,
    'server_now', now()
  );
end;
$$;

grant execute on function public.get_session_by_token(text, text)
  to anon, authenticated;

-- Update update_live_presence to persist full two-way WebRTC readiness + fresh heartbeat
drop function if exists public.update_live_presence(text, text, boolean, boolean);

create or replace function public.update_live_presence(
  p_invitation_token text,
  p_participant_secret text,
  p_is_connected boolean,
  p_camera_ready boolean,
  p_webrtc_connected boolean default false,
  p_remote_video_ready boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
begin
  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token;

  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id
    and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  update public.photobooth_participants
  set is_connected = coalesce(p_is_connected, false),
      camera_ready = coalesce(p_camera_ready, false),
      webrtc_connected = coalesce(p_webrtc_connected, false),
      remote_video_ready = coalesce(p_remote_video_ready, false),
      last_seen_at = now(),
      status = case
        when status = 'submitted' then status
        when coalesce(p_camera_ready, false) then 'camera_ready'
        else 'joined'
      end
  where id = v_caller.id;

  return jsonb_build_object('ok', true, 'server_now', now());
end;
$$;

grant execute on function public.update_live_presence(text, text, boolean, boolean, boolean, boolean)
  to anon, authenticated;

-- Harden schedule_synced_capture: require BOTH participants connected, local cameras ready,
-- two-way WebRTC connected + playable remote video, and fresh heartbeats (< 30s).
create or replace function public.schedule_synced_capture(
  p_invitation_token text,
  p_participant_secret text,
  p_photo_order smallint,
  p_delay_ms int default 3400,
  p_target text default 'both',
  p_is_retake boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_participant_count int;
  v_ready_count int;
  v_delay_clamped int;
  v_capture_id uuid;
  v_now timestamptz;
  v_capture_at timestamptz;
  v_existing_at timestamptz;
  v_state jsonb;
begin
  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token
  for update;

  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  if v_session.status in ('cancelled', 'expired', 'completed') or v_session.expires_at < now() then
    return jsonb_build_object('error', 'EXPIRED');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id
    and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  if p_photo_order < 1 or p_photo_order > v_session.photo_count then
    raise exception 'Photo order must be between 1 and %', v_session.photo_count;
  end if;

  -- Collaborative captures must always include both participants
  if p_target <> 'both' then
    return jsonb_build_object(
      'error', 'COLLABORATIVE_REQUIRED',
      'message', 'Camera connection required. Both participants must have a working live video connection before taking photos together.'
    );
  end if;

  v_now := now();

  select count(*) into v_participant_count
  from public.photobooth_participants
  where session_id = v_session.id;

  if v_participant_count <> 2 then
    return jsonb_build_object(
      'error', 'WAITING_FOR_PARTICIPANT',
      'message', 'Both participants must join the booth before capturing together.'
    );
  end if;

  -- Strictly verify BOTH participants have live cameras, healthy two-way WebRTC, playable remote video, and non-stale heartbeats
  select count(*) into v_ready_count
  from public.photobooth_participants
  where session_id = v_session.id
    and is_connected = true
    and camera_ready = true
    and webrtc_connected = true
    and remote_video_ready = true
    and last_seen_at >= (v_now - interval '30 seconds');

  if v_ready_count < 2 then
    return jsonb_build_object(
      'error', 'WEBRTC_NOT_READY',
      'message', 'Camera connection required. Both participants must have a working live video connection before taking photos together.'
    );
  end if;

  -- Prevent overlapping active countdowns
  if (v_session.capture_state ? 'capture_at')
     and (v_session.capture_state->>'status') = 'counting' then
    v_existing_at := (v_session.capture_state->>'capture_at')::timestamptz;
    if v_existing_at > v_now then
      return jsonb_build_object(
        'ok', true,
        'deduplicated', true,
        'capture_state', v_session.capture_state,
        'server_now', v_now
      );
    end if;
  end if;

  v_delay_clamped := greatest(1500, least(coalesce(p_delay_ms, 3400), 6000));
  v_capture_id := gen_random_uuid();
  v_capture_at := v_now + make_interval(secs => v_delay_clamped / 1000.0);

  v_state := jsonb_build_object(
    'capture_id', v_capture_id::text,
    'photo_order', p_photo_order,
    'target', 'both',
    'is_retake', coalesce(p_is_retake, false),
    'initiated_by', v_caller.id::text,
    'initiated_role', v_caller.participant_role,
    'scheduled_at', v_now,
    'capture_at', v_capture_at,
    'delay_ms', v_delay_clamped,
    'status', 'counting',
    'creator_uploaded', false,
    'guest_uploaded', false
  );

  update public.photobooth_sessions
  set capture_state = v_state,
      status = case
        when status in ('created', 'awaiting_guest', 'guest_joined') then 'guest_capturing'
        else status
      end
  where id = v_session.id;

  return jsonb_build_object(
    'ok', true,
    'deduplicated', false,
    'capture_state', v_state,
    'server_now', v_now
  );
end;
$$;

grant execute on function public.schedule_synced_capture(text, text, smallint, int, text, boolean)
  to anon, authenticated;

-- Harden upsert_live_photo: reject uploads without a valid matching capture_id
create or replace function public.upsert_live_photo(
  p_invitation_token text,
  p_participant_secret text,
  p_photo_order smallint,
  p_photo_path text,
  p_capture_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_creator_count int;
  v_guest_count int;
  v_state jsonb;
  v_creator_done boolean;
  v_guest_done boolean;
  v_next_status text;
begin
  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token
  for update;

  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id
    and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  if p_photo_order < 1 or p_photo_order > v_session.photo_count then
    raise exception 'Photo order must be between 1 and %', v_session.photo_count;
  end if;

  v_state := coalesce(v_session.capture_state, '{}'::jsonb);

  if p_capture_id is null
     or (v_state->>'capture_id') is distinct from p_capture_id
     or (v_state->>'photo_order')::int is distinct from p_photo_order then
    return jsonb_build_object(
      'error', 'INVALID_CAPTURE_EVENT',
      'message', 'Capture event is no longer active or does not match this slot.'
    );
  end if;

  insert into public.photobooth_photos (
    session_id, participant_id, photo_url, photo_order, capture_id
  )
  values (
    v_session.id, v_caller.id, p_photo_path, p_photo_order, p_capture_id
  )
  on conflict (participant_id, photo_order)
  do update set
    photo_url = excluded.photo_url,
    capture_id = excluded.capture_id,
    created_at = now();

  if v_caller.participant_role = 'creator' then
    v_state := jsonb_set(v_state, '{creator_uploaded}', 'true'::jsonb, true);
  else
    v_state := jsonb_set(v_state, '{guest_uploaded}', 'true'::jsonb, true);
  end if;

  v_creator_done := coalesce((v_state->>'creator_uploaded')::boolean, false);
  v_guest_done := coalesce((v_state->>'guest_uploaded')::boolean, false);

  if v_creator_done and v_guest_done then
    v_next_status := 'synced';
  else
    v_next_status := 'partial';
  end if;

  v_state := jsonb_set(v_state, '{status}', to_jsonb(v_next_status), true);

  update public.photobooth_sessions
  set capture_state = v_state
  where id = v_session.id;

  select count(*) into v_creator_count
  from public.photobooth_photos ph
  join public.photobooth_participants pa on pa.id = ph.participant_id
  where ph.session_id = v_session.id and pa.participant_role = 'creator';

  select count(*) into v_guest_count
  from public.photobooth_photos ph
  join public.photobooth_participants pa on pa.id = ph.participant_id
  where ph.session_id = v_session.id and pa.participant_role = 'guest';

  return jsonb_build_object(
    'ok', true,
    'creator_count', v_creator_count,
    'guest_count', v_guest_count,
    'both_ready', (v_creator_count >= v_session.photo_count and v_guest_count >= v_session.photo_count),
    'capture_state', v_state
  );
end;
$$;

grant execute on function public.upsert_live_photo(text, text, smallint, text, text)
  to anon, authenticated;
