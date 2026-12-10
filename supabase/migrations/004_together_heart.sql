-- Safe, idempotent migration: allow 2, 3, or 4 photos per participant across ALL photo styles (4, 6, or 8 combined)
-- Preserves existing historical sessions (using NOT VALID on the check constraint) without deleting or overwriting data.
-- Run this entire script in your Supabase Dashboard -> SQL Editor.

alter table public.photobooth_sessions
  add column if not exists photo_style text not null default 'free-style';

alter table public.photobooth_sessions
  drop constraint if exists photobooth_sessions_together_heart_count_check;

alter table public.photobooth_sessions
  drop constraint if exists photobooth_sessions_photo_count_check;

-- NOT VALID enforces 2/3/4 for all new sessions while preserving any older photo_count = 1 rows
alter table public.photobooth_sessions
  add constraint photobooth_sessions_photo_count_check
  check (photo_count in (2, 3, 4)) not valid;

alter table public.photobooth_sessions
  drop constraint if exists photobooth_sessions_heart_guide_count_check;

-- Heart Guide styles are available only for 2 or 3 photos per person
alter table public.photobooth_sessions
  add constraint photobooth_sessions_heart_guide_count_check
  check (
    photo_style not in ('together-heart', 'guided-heart-pose')
    or photo_count in (2, 3)
  ) not valid;

-- Drop legacy 3-argument overload if present so PostgREST always resolves the 4-argument function cleanly
drop function if exists public.create_photobooth_session(text, text, smallint);

create or replace function public.create_photobooth_session(
  p_creator_name text,
  p_template_id text,
  p_photo_count smallint,
  p_photo_style text default 'free-style'
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_token text;
  v_secret text;
  v_style text;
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

  if v_style in ('together-heart', 'guided-heart-pose') and p_photo_count not in (2, 3) then
    raise exception 'Heart Guide is available only for 2 or 3 photos per person';
  end if;
  v_token := encode(gen_random_bytes(18), 'base64');
  v_token := replace(replace(replace(v_token, '+', '-'), '/', '_'), '=', '');
  v_secret := encode(gen_random_bytes(24), 'hex');

  insert into public.photobooth_sessions (
    invitation_token, creator_name, template_id, photo_count, photo_style, status
  )
  values (
    v_token, trim(p_creator_name), p_template_id, p_photo_count, v_style, 'created'
  )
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

grant execute on function public.create_photobooth_session(text, text, smallint, text)
  to anon, authenticated;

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
  v_participant public.photobooth_participants;
  v_expected_count int;
  v_received_count int;
  v_both_submitted boolean;
  v_idx int;
begin
  select * into v_session
  from public.photobooth_sessions
  where invitation_token = p_invitation_token;

  if not found then
    return jsonb_build_object('error', 'NOT_FOUND');
  end if;

  select * into v_participant
  from public.photobooth_participants
  where session_id = v_session.id
    and participant_secret = p_participant_secret;

  if not found then
    return jsonb_build_object('error', 'UNAUTHORIZED');
  end if;

  v_expected_count := v_session.photo_count;
  v_received_count := coalesce(array_length(p_photo_paths, 1), 0);

  if v_received_count <> v_expected_count then
    raise exception 'Expected % photos, received %', v_expected_count, v_received_count;
  end if;

  -- Replace only this participant's prior photos cleanly (supports retakes without duplicating)
  delete from public.photobooth_photos
  where session_id = v_session.id
    and participant_id = v_participant.id;

  for v_idx in 1..v_received_count loop
    insert into public.photobooth_photos (
      session_id, participant_id, photo_url, photo_order
    )
    values (
      v_session.id, v_participant.id, p_photo_paths[v_idx], v_idx
    );
  end loop;

  update public.photobooth_participants
  set status = 'submitted',
      submitted_at = now()
  where id = v_participant.id;

  select count(*) = 2 into v_both_submitted
  from public.photobooth_participants
  where session_id = v_session.id
    and status = 'submitted';

  update public.photobooth_sessions
  set status = case
      when v_both_submitted then 'processing'
      when v_participant.participant_role = 'creator' then 'awaiting_guest'
      else status
    end
  where id = v_session.id;

  return jsonb_build_object('both_submitted', v_both_submitted);
end;
$$;

grant execute on function public.submit_participant_photos(text, text, text[])
  to anon, authenticated;
