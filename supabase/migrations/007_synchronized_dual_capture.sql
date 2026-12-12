-- Synchronized Dual Capture:
-- 1. Track capture_id on photobooth_photos so both participants' photos share the same capture event ID.
-- 2. Track per-participant upload completion (creator_uploaded, guest_uploaded) in capture_state
--    so one participant uploading never prematurely marks the capture complete for the other.

alter table public.photobooth_photos
  add column if not exists capture_id text;

create index if not exists idx_photobooth_photos_session_capture
  on public.photobooth_photos (session_id, capture_id);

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

  if v_session.status in ('cancelled', 'expired') or v_session.expires_at < now() then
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

  if p_target not in ('both', 'creator', 'guest') then
    raise exception 'Invalid capture target';
  end if;

  v_now := now();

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
    'target', p_target,
    'is_retake', coalesce(p_is_retake, false),
    'initiated_by', v_caller.id::text,
    'initiated_role', v_caller.participant_role,
    'scheduled_at', v_now,
    'capture_at', v_capture_at,
    'delay_ms', v_delay_clamped,
    'status', 'counting',
    'creator_uploaded', (p_target = 'guest'),
    'guest_uploaded', (p_target = 'creator')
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

-- Drop old 5-arg overload so PostgREST resolves cleanly
drop function if exists public.schedule_synced_capture(text, text, smallint, int, text);

grant execute on function public.schedule_synced_capture(text, text, smallint, int, text, boolean)
  to anon, authenticated;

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

  v_state := coalesce(v_session.capture_state, '{}'::jsonb);

  if p_capture_id is not null and (v_state->>'capture_id') = p_capture_id then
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
  end if;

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
