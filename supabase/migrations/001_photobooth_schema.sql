-- DuetBooth Collaborative Photobooth Schema
-- Run this migration in your Supabase SQL Editor

create extension if not exists pgcrypto;

-- 1. Sessions table
create table if not exists public.photobooth_sessions (
  id uuid primary key default gen_random_uuid(),
  invitation_token text unique not null,
  creator_name text not null check (char_length(trim(creator_name)) between 1 and 40),
  template_id text not null,
  photo_count smallint not null check (photo_count in (2, 3, 4)),
  status text not null default 'created' check (
    status in (
      'created',
      'awaiting_guest',
      'guest_joined',
      'guest_capturing',
      'processing',
      'completed',
      'cancelled',
      'expired'
    )
  ),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  completed_at timestamptz
);

create index if not exists idx_photobooth_sessions_token on public.photobooth_sessions (invitation_token);
create index if not exists idx_photobooth_sessions_status on public.photobooth_sessions (status);

-- 2. Participants table (max 2 per session: 1 creator, 1 guest)
create table if not exists public.photobooth_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.photobooth_sessions(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  participant_role text not null check (participant_role in ('creator', 'guest')),
  participant_secret text not null,
  auth_uid uuid,
  status text not null default 'joined' check (
    status in ('joined', 'camera_ready', 'capturing', 'submitted', 'left')
  ),
  joined_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (session_id, participant_role)
);

create index if not exists idx_photobooth_participants_session on public.photobooth_participants (session_id);
create index if not exists idx_photobooth_participants_auth on public.photobooth_participants (auth_uid);

-- 3. Photos table
create table if not exists public.photobooth_photos (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.photobooth_sessions(id) on delete cascade,
  participant_id uuid not null references public.photobooth_participants(id) on delete cascade,
  photo_url text not null,
  photo_order smallint not null check (photo_order between 1 and 4),
  created_at timestamptz not null default now(),
  unique (participant_id, photo_order)
);

create index if not exists idx_photobooth_photos_session on public.photobooth_photos (session_id);
create index if not exists idx_photobooth_photos_participant on public.photobooth_photos (participant_id);

-- 4. Results table
create table if not exists public.photobooth_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid unique not null references public.photobooth_sessions(id) on delete cascade,
  final_image_url text not null,
  template_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_photobooth_results_session on public.photobooth_results (session_id);

-- Enable Row Level Security
alter table public.photobooth_sessions enable row level security;
alter table public.photobooth_participants enable row level security;
alter table public.photobooth_photos enable row level security;
alter table public.photobooth_results enable row level security;

-- Helper function to check if current auth.uid() is a participant in a session
create or replace function public.is_session_participant(p_session_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from public.photobooth_participants
    where session_id = p_session_id
      and auth_uid = auth.uid()
  );
$$;

-- RLS Policies: only authorized session participants (matching auth.uid()) can read directly
create policy "Participants can read their session"
  on public.photobooth_sessions for select
  using (public.is_session_participant(id));

create policy "Participants can read session participants"
  on public.photobooth_participants for select
  using (public.is_session_participant(session_id));

create policy "Participants can read session photos"
  on public.photobooth_photos for select
  using (public.is_session_participant(session_id));

create policy "Participants can read session results"
  on public.photobooth_results for select
  using (public.is_session_participant(session_id));

-- Enable Realtime on session tables
alter publication supabase_realtime add table public.photobooth_sessions;
alter publication supabase_realtime add table public.photobooth_participants;
alter publication supabase_realtime add table public.photobooth_photos;
alter publication supabase_realtime add table public.photobooth_results;

-- Secure RPCs for session lifecycle (SECURITY DEFINER so unauthorized 3rd parties cannot bypass 2-person limit)

-- Create a new photobooth session
create or replace function public.create_photobooth_session(
  p_creator_name text,
  p_template_id text,
  p_photo_count smallint
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_token text;
  v_secret text;
  v_session public.photobooth_sessions;
  v_participant public.photobooth_participants;
begin
  if char_length(trim(p_creator_name)) < 1 or char_length(trim(p_creator_name)) > 40 then
    raise exception 'Display name must be between 1 and 40 characters';
  end if;

  if p_photo_count not in (2, 3, 4) then
    raise exception 'Photo count must be 2, 3, or 4';
  end if;

  v_token := encode(gen_random_bytes(18), 'base64');
  v_token := replace(replace(replace(v_token, '+', '-'), '/', '_'), '=', '');
  v_secret := encode(gen_random_bytes(24), 'hex');

  insert into public.photobooth_sessions (invitation_token, creator_name, template_id, photo_count, status)
  values (v_token, trim(p_creator_name), p_template_id, p_photo_count, 'created')
  returning * into v_session;

  insert into public.photobooth_participants (
    session_id, display_name, participant_role, participant_secret, auth_uid, status
  )
  values (
    v_session.id, trim(p_creator_name), 'creator', v_secret, auth.uid(), 'joined'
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
      'joined_at', v_participant.joined_at
    ),
    'participant_secret', v_secret
  );
end;
$$;

-- Fetch session state by invitation token (with optional participant secret for auth/reconnection)
create or replace function public.get_session_by_token(
  p_invitation_token text,
  p_participant_secret text default null
)
returns jsonb
language plpgsql
security definer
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

  -- Check expiration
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

  -- Check if caller has a valid secret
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

  -- Block unauthorized 3rd user if guest already joined and caller is neither creator nor guest
  if v_caller.id is null and v_has_guest then
    return jsonb_build_object('error', 'SESSION_FULL');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'session_id', session_id,
    'display_name', display_name,
    'participant_role', participant_role,
    'status', status,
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
    'caller_id', v_caller.id
  );
end;
$$;

-- Join a photobooth session as guest (User 2)
create or replace function public.join_photobooth_session(
  p_invitation_token text,
  p_guest_name text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_session public.photobooth_sessions;
  v_secret text;
  v_guest public.photobooth_participants;
begin
  if char_length(trim(p_guest_name)) < 1 or char_length(trim(p_guest_name)) > 40 then
    raise exception 'Display name must be between 1 and 40 characters';
  end if;

  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token
  for update;

  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  if v_session.status = 'cancelled' then
    return jsonb_build_object('error', 'CANCELLED');
  end if;

  if v_session.expires_at < now() or v_session.status = 'expired' then
    update public.photobooth_sessions set status = 'expired' where id = v_session.id;
    return jsonb_build_object('error', 'EXPIRED');
  end if;

  if exists (
    select 1 from public.photobooth_participants
    where session_id = v_session.id and participant_role = 'guest'
  ) then
    return jsonb_build_object('error', 'SESSION_FULL');
  end if;

  v_secret := encode(gen_random_bytes(24), 'hex');

  insert into public.photobooth_participants (
    session_id, display_name, participant_role, participant_secret, auth_uid, status
  )
  values (
    v_session.id, trim(p_guest_name), 'guest', v_secret, auth.uid(), 'joined'
  )
  returning * into v_guest;

  update public.photobooth_sessions
  set status = 'guest_joined'
  where id = v_session.id and status in ('created', 'awaiting_guest')
  returning * into v_session;

  return jsonb_build_object(
    'session', to_jsonb(v_session),
    'participant', jsonb_build_object(
      'id', v_guest.id,
      'session_id', v_guest.session_id,
      'display_name', v_guest.display_name,
      'participant_role', v_guest.participant_role,
      'status', v_guest.status,
      'joined_at', v_guest.joined_at
    ),
    'participant_secret', v_secret
  );
end;
$$;

-- Update participant status
create or replace function public.update_participant_status(
  p_invitation_token text,
  p_participant_secret text,
  p_status text,
  p_session_status text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
begin
  select * into v_session from public.photobooth_sessions where invitation_token = p_invitation_token;
  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  update public.photobooth_participants
  set status = p_status
  where id = v_caller.id;

  if p_session_status is not null then
    update public.photobooth_sessions
    set status = p_session_status
    where id = v_session.id and status not in ('completed', 'cancelled', 'expired');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- Submit photos for a participant
create or replace function public.submit_participant_photos(
  p_invitation_token text,
  p_participant_secret text,
  p_photo_paths text[]
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_other_submitted boolean;
  i int;
begin
  select * into v_session from public.photobooth_sessions where invitation_token = p_invitation_token;
  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  if v_caller.status = 'submitted' then
    return jsonb_build_object('error', 'ALREADY_SUBMITTED');
  end if;

  if array_length(p_photo_paths, 1) is distinct from v_session.photo_count then
    raise exception 'Expected % photos, received %', v_session.photo_count, coalesce(array_length(p_photo_paths, 1), 0);
  end if;

  for i in 1..array_length(p_photo_paths, 1) loop
    insert into public.photobooth_photos (session_id, participant_id, photo_url, photo_order)
    values (v_session.id, v_caller.id, p_photo_paths[i], i)
    on conflict (participant_id, photo_order) do update set photo_url = excluded.photo_url;
  end loop;

  update public.photobooth_participants
  set status = 'submitted', submitted_at = now()
  where id = v_caller.id;

  select exists (
    select 1 from public.photobooth_participants
    where session_id = v_session.id and id <> v_caller.id and status = 'submitted'
  ) into v_other_submitted;

  if v_other_submitted then
    update public.photobooth_sessions set status = 'processing' where id = v_session.id;
  elsif v_caller.participant_role = 'creator' then
    update public.photobooth_sessions set status = 'awaiting_guest' where id = v_session.id;
  end if;

  return jsonb_build_object('ok', true, 'both_submitted', v_other_submitted);
end;
$$;

-- Save final collage result
create or replace function public.save_photobooth_result(
  p_invitation_token text,
  p_participant_secret text,
  p_final_image_path text,
  p_template_id text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_result public.photobooth_results;
begin
  select * into v_session from public.photobooth_sessions where invitation_token = p_invitation_token;
  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  insert into public.photobooth_results (session_id, final_image_url, template_id)
  values (v_session.id, p_final_image_path, p_template_id)
  on conflict (session_id) do update set final_image_url = public.photobooth_results.final_image_url
  returning * into v_result;

  update public.photobooth_sessions
  set status = 'completed', completed_at = coalesce(completed_at, now())
  where id = v_session.id;

  return jsonb_build_object('ok', true, 'result', to_jsonb(v_result));
end;
$$;

-- Cancel session (creator only)
create or replace function public.cancel_photobooth_session(
  p_invitation_token text,
  p_participant_secret text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
begin
  select * into v_session from public.photobooth_sessions where invitation_token = p_invitation_token;
  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_caller
  from public.photobooth_participants
  where session_id = v_session.id
    and participant_secret = p_participant_secret
    and participant_role = 'creator';

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  update public.photobooth_sessions
  set status = 'cancelled'
  where id = v_session.id and status <> 'completed';

  return jsonb_build_object('ok', true);
end;
$$;

-- Storage bucket for photobooth media (private)
insert into storage.buckets (id, name, public)
values ('photobooth-media', 'photobooth-media', false)
on conflict (id) do nothing;

-- Storage RLS policies: only participants of that session (matched via auth.uid()) can upload/read
create policy "Session participants can upload media"
  on storage.objects for insert
  with check (
    bucket_id = 'photobooth-media'
    and exists (
      select 1 from public.photobooth_participants p
      where p.session_id::text = (storage.foldername(name))[2]
        and p.auth_uid = auth.uid()
    )
  );

create policy "Session participants can read media"
  on storage.objects for select
  using (
    bucket_id = 'photobooth-media'
    and (
      exists (
        select 1 from public.photobooth_participants p
        where p.session_id::text = (storage.foldername(name))[2]
          and p.auth_uid = auth.uid()
      )
      or (
        (storage.foldername(name))[3] = 'creator'
        and exists (
          select 1 from public.photobooth_sessions s
          where s.id::text = (storage.foldername(name))[2]
            and s.status in ('created', 'awaiting_guest')
            and s.expires_at > now()
            and not exists (
              select 1 from public.photobooth_participants g
              where g.session_id = s.id and g.participant_role = 'guest'
            )
        )
      )
    )
  );
