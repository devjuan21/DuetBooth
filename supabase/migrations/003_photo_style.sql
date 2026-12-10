-- Add optional photo_style column to photobooth_sessions
-- Run this in your Supabase SQL Editor

alter table public.photobooth_sessions
  add column if not exists photo_style text not null default 'free-style';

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

  insert into public.photobooth_sessions (
    invitation_token, creator_name, template_id, photo_count, photo_style, status
  )
  values (
    v_token, trim(p_creator_name), p_template_id, p_photo_count, coalesce(nullif(trim(p_photo_style), ''), 'free-style'), 'created'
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
