-- Real-Time Collaborative Photobooth (WebRTC Signaling + Synced Capture + Shared Customization)
-- Idempotent migration preserving all existing sessions and async/in-person workflows.

-- 1. Extend photobooth_sessions with capture_mode, capture_state, and shared_customization
alter table public.photobooth_sessions
  add column if not exists capture_mode text not null default 'async',
  add column if not exists capture_state jsonb not null default '{}'::jsonb,
  add column if not exists shared_customization jsonb not null default '{}'::jsonb;

alter table public.photobooth_sessions
  drop constraint if exists photobooth_sessions_capture_mode_check;

alter table public.photobooth_sessions
  add constraint photobooth_sessions_capture_mode_check
  check (capture_mode in ('async', 'live'));

-- 2. Extend photobooth_participants with real-time connection & camera state
alter table public.photobooth_participants
  add column if not exists is_connected boolean not null default false,
  add column if not exists camera_ready boolean not null default false,
  add column if not exists last_seen_at timestamptz not null default now();

-- 3. WebRTC signaling table (strictly scoped to the 2 authorized session participants)
create table if not exists public.photobooth_webrtc_signals (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.photobooth_sessions(id) on delete cascade,
  sender_id uuid not null references public.photobooth_participants(id) on delete cascade,
  signal_type text not null check (
    signal_type in ('offer', 'answer', 'ice-candidate', 'bye', 'renegotiate')
  ),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_photobooth_webrtc_signals_session_created
  on public.photobooth_webrtc_signals (session_id, created_at desc);

alter table public.photobooth_webrtc_signals enable row level security;

drop policy if exists "Participants can read session signals" on public.photobooth_webrtc_signals;
create policy "Participants can read session signals"
  on public.photobooth_webrtc_signals for select
  to authenticated
  using (public.is_session_participant(session_id));

-- Add signaling table to Realtime publication safely
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'photobooth_webrtc_signals'
  ) then
    alter publication supabase_realtime add table public.photobooth_webrtc_signals;
  end if;
end $$;

-- 4. Authoritative server timestamp RPC for countdown clock-offset sync
create or replace function public.get_server_time()
returns timestamptz
language sql
stable
set search_path = public, extensions
as $$
  select now();
$$;

grant execute on function public.get_server_time()
  to anon, authenticated;

-- 5. Update create_photobooth_session to support optional p_capture_mode ('async' | 'live')
drop function if exists public.create_photobooth_session(text, text, smallint, text);

create or replace function public.create_photobooth_session(
  p_creator_name text,
  p_template_id text,
  p_photo_count smallint,
  p_photo_style text default 'free-style',
  p_capture_mode text default 'async'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_secret text;
  v_style text;
  v_mode text;
  v_session public.photobooth_sessions;
  v_participant public.photobooth_participants;
begin
  if char_length(trim(p_creator_name)) < 1 or char_length(trim(p_creator_name)) > 40 then
    raise exception 'Display name must be between 1 and 40 characters';
  end if;

  if p_photo_count not in (2, 3, 4) then
    raise exception 'Photo count must be 2, 3, or 4';
  end if;

  v_style := coalesce(nullif(trim(p_photo_style), ''), 'free-style');
  v_mode := coalesce(nullif(trim(p_capture_mode), ''), 'async');

  if v_mode not in ('async', 'live') then
    raise exception 'Capture mode must be async or live';
  end if;

  if v_style in ('together-heart', 'guided-heart-pose') and p_photo_count not in (2, 3) then
    raise exception 'Heart Guide is available only for 2 or 3 photos per person';
  end if;

  v_token := encode(gen_random_bytes(18), 'base64');
  v_token := replace(replace(replace(v_token, '+', '-'), '/', '_'), '=', '');
  v_secret := encode(gen_random_bytes(24), 'hex');

  insert into public.photobooth_sessions (
    invitation_token,
    creator_name,
    template_id,
    photo_count,
    photo_style,
    capture_mode,
    status
  )
  values (
    v_token,
    trim(p_creator_name),
    p_template_id,
    p_photo_count,
    v_style,
    v_mode,
    case when v_mode = 'live' then 'awaiting_guest' else 'created' end
  )
  returning * into v_session;

  insert into public.photobooth_participants (
    session_id,
    display_name,
    participant_role,
    participant_secret,
    auth_uid,
    status,
    is_connected,
    last_seen_at
  )
  values (
    v_session.id,
    trim(p_creator_name),
    'creator',
    v_secret,
    auth.uid(),
    'joined',
    v_mode = 'live',
    now()
  )
  returning * into v_participant;

  return jsonb_build_object(
    'session', to_jsonb(v_session),
    'participant', jsonb_build_object(
      'id', v_participant.id,
      'session_id', v_participant.session_id,
      'display_name', v_participant.display_name,
      'participant_role', v_participant.participant_role,
      'status', v_participant.status,
      'is_connected', v_participant.is_connected,
      'camera_ready', v_participant.camera_ready,
      'last_seen_at', v_participant.last_seen_at,
      'joined_at', v_participant.joined_at
    ),
    'participant_secret', v_secret
  );
end;
$$;

grant execute on function public.create_photobooth_session(text, text, smallint, text, text)
  to anon, authenticated;

-- 6. Update get_session_by_token to include participant live connection/camera fields + server_now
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

-- 7. Send WebRTC signal (authorized session participants only)
create or replace function public.send_webrtc_signal(
  p_invitation_token text,
  p_participant_secret text,
  p_signal_type text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_signal public.photobooth_webrtc_signals;
begin
  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token;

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

  if p_signal_type not in ('offer', 'answer', 'ice-candidate', 'bye', 'renegotiate') then
    raise exception 'Invalid WebRTC signal type';
  end if;

  insert into public.photobooth_webrtc_signals (
    session_id, sender_id, signal_type, payload
  )
  values (
    v_session.id, v_caller.id, p_signal_type, coalesce(p_payload, '{}'::jsonb)
  )
  returning * into v_signal;

  -- Keep signaling table tidy per session (retain most recent 120 signals)
  delete from public.photobooth_webrtc_signals
  where session_id = v_session.id
    and id not in (
      select id from public.photobooth_webrtc_signals
      where session_id = v_session.id
      order by created_at desc
      limit 120
    );

  return jsonb_build_object('ok', true, 'signal', to_jsonb(v_signal));
end;
$$;

grant execute on function public.send_webrtc_signal(text, text, text, jsonb)
  to anon, authenticated;

-- 8. Update live participant connection & camera availability
create or replace function public.update_live_presence(
  p_invitation_token text,
  p_participant_secret text,
  p_is_connected boolean,
  p_camera_ready boolean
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
  set is_connected = coalesce(p_is_connected, is_connected),
      camera_ready = coalesce(p_camera_ready, camera_ready),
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

grant execute on function public.update_live_presence(text, text, boolean, boolean)
  to anon, authenticated;

-- 9. Schedule a server-timestamp-synchronized countdown capture
create or replace function public.schedule_synced_capture(
  p_invitation_token text,
  p_participant_secret text,
  p_photo_order smallint,
  p_delay_ms int default 3400,
  p_target text default 'both'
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

  -- Prevent overlapping countdowns if one is already actively counting down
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
    'initiated_by', v_caller.id::text,
    'initiated_role', v_caller.participant_role,
    'scheduled_at', v_now,
    'capture_at', v_capture_at,
    'delay_ms', v_delay_clamped,
    'status', 'counting'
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

grant execute on function public.schedule_synced_capture(text, text, smallint, int, text)
  to anon, authenticated;

-- 10. Upsert a single live-captured photo (idempotent per slot, supports individual retakes)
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

  if p_photo_order < 1 or p_photo_order > v_session.photo_count then
    raise exception 'Photo order must be between 1 and %', v_session.photo_count;
  end if;

  insert into public.photobooth_photos (
    session_id, participant_id, photo_url, photo_order
  )
  values (
    v_session.id, v_caller.id, p_photo_path, p_photo_order
  )
  on conflict (participant_id, photo_order)
  do update set
    photo_url = excluded.photo_url,
    created_at = now();

  -- Mark capture_state as captured if this matches the active capture_id
  if p_capture_id is not null and (v_session.capture_state->>'capture_id') = p_capture_id then
    update public.photobooth_sessions
    set capture_state = jsonb_set(capture_state, '{status}', '"captured"'::jsonb, true)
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
    'both_ready', (v_creator_count >= v_session.photo_count and v_guest_count >= v_session.photo_count)
  );
end;
$$;

grant execute on function public.upsert_live_photo(text, text, smallint, text, text)
  to anon, authenticated;

-- 11. Finalize live captures once BOTH participants have all required photos -> unlock Customize Templates
create or replace function public.finalize_live_session(
  p_invitation_token text,
  p_participant_secret text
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
  v_participant_count int;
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

  select count(*) into v_participant_count
  from public.photobooth_participants
  where session_id = v_session.id;

  if v_participant_count < 2 then
    return jsonb_build_object('error', 'WAITING_FOR_PARTICIPANT');
  end if;

  select count(*) into v_creator_count
  from public.photobooth_photos ph
  join public.photobooth_participants pa on pa.id = ph.participant_id
  where ph.session_id = v_session.id and pa.participant_role = 'creator';

  select count(*) into v_guest_count
  from public.photobooth_photos ph
  join public.photobooth_participants pa on pa.id = ph.participant_id
  where ph.session_id = v_session.id and pa.participant_role = 'guest';

  if v_creator_count < v_session.photo_count or v_guest_count < v_session.photo_count then
    return jsonb_build_object(
      'error', 'INCOMPLETE_CAPTURES',
      'creator_count', v_creator_count,
      'guest_count', v_guest_count,
      'required', v_session.photo_count
    );
  end if;

  update public.photobooth_participants
  set status = 'submitted',
      submitted_at = coalesce(submitted_at, now())
  where session_id = v_session.id;

  update public.photobooth_sessions
  set status = 'processing'
  where id = v_session.id and status not in ('completed', 'cancelled', 'expired');

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.finalize_live_session(text, text)
  to anon, authenticated;

-- 12. Persist shared template & text customization in real time (synced to both participants)
create or replace function public.update_shared_customization(
  p_invitation_token text,
  p_participant_secret text,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_merged jsonb;
  v_next_template text;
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

  v_merged := coalesce(v_session.shared_customization, '{}'::jsonb) || coalesce(p_patch, '{}'::jsonb);
  v_next_template := coalesce(nullif(v_merged->>'templateId', ''), v_session.template_id);

  update public.photobooth_sessions
  set shared_customization = v_merged,
      template_id = v_next_template
  where id = v_session.id;

  return jsonb_build_object('ok', true, 'shared_customization', v_merged);
end;
$$;

grant execute on function public.update_shared_customization(text, text, jsonb)
  to anon, authenticated;
