-- Fix Storage RLS policies to use SECURITY DEFINER helpers
-- Run this in your Supabase SQL Editor

create or replace function public.can_preview_creator_media(p_session_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.photobooth_sessions s
    where s.id = p_session_id
      and s.status in ('created', 'awaiting_guest')
      and s.expires_at > now()
      and not exists (
        select 1 from public.photobooth_participants g
        where g.session_id = s.id and g.participant_role = 'guest'
      )
  );
$$;

drop policy if exists "Session participants can upload media" on storage.objects;
drop policy if exists "Session participants can read media" on storage.objects;

create policy "Session participants can upload media"
  on storage.objects for insert
  with check (
    bucket_id = 'photobooth-media'
    and public.is_session_participant(((storage.foldername(name))[2])::uuid)
  );

create policy "Session participants can read media"
  on storage.objects for select
  using (
    bucket_id = 'photobooth-media'
    and (
      public.is_session_participant(((storage.foldername(name))[2])::uuid)
      or (
        (storage.foldername(name))[3] = 'creator'
        and public.can_preview_creator_media(((storage.foldername(name))[2])::uuid)
      )
    )
  );
