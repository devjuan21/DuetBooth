-- WebRTC signaling reliability upgrade:
-- 1. Allow 'ready' signal type so guest can request a fresh offer from creator cleanly.
-- 2. Add secure get_recent_webrtc_signals RPC validated by invitation_token + participant_secret.

alter table public.photobooth_webrtc_signals
  drop constraint if exists photobooth_webrtc_signals_signal_type_check;

alter table public.photobooth_webrtc_signals
  add constraint photobooth_webrtc_signals_signal_type_check
  check (
    signal_type in ('ready', 'offer', 'answer', 'ice-candidate', 'bye', 'renegotiate')
  );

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

  if p_signal_type not in ('ready', 'offer', 'answer', 'ice-candidate', 'bye', 'renegotiate') then
    raise exception 'Invalid WebRTC signal type';
  end if;

  insert into public.photobooth_webrtc_signals (
    session_id, sender_id, signal_type, payload
  )
  values (
    v_session.id, v_caller.id, p_signal_type, coalesce(p_payload, '{}'::jsonb)
  )
  returning * into v_signal;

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

create or replace function public.get_recent_webrtc_signals(
  p_invitation_token text,
  p_participant_secret text,
  p_since_seconds int default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session public.photobooth_sessions;
  v_caller public.photobooth_participants;
  v_signals jsonb;
  v_window int;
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

  v_window := greatest(5, least(coalesce(p_since_seconds, 30), 120));

  select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at asc), '[]'::jsonb)
  into v_signals
  from public.photobooth_webrtc_signals s
  where s.session_id = v_session.id
    and s.sender_id <> v_caller.id
    and s.created_at >= now() - make_interval(secs => v_window);

  return jsonb_build_object('ok', true, 'signals', v_signals);
end;
$$;

grant execute on function public.get_recent_webrtc_signals(text, text, int)
  to anon, authenticated;
