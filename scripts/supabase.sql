-- Supabase only. The API owns all reads and writes to application tables.
do $$ begin
  if not exists (select 1 from pg_constraint where conname='colaminar_auth_user') then
    alter table public.profiles add constraint colaminar_auth_user foreign key (id) references auth.users(id) on delete cascade;
  end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('study-pdfs','study-pdfs',false,5242880,array['application/pdf'])
on conflict (id) do nothing;
create or replace function public.colaminar_member(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.room_participants where user_id=auth.uid() and topic='study:'||room_id::text)
$$;
revoke all on function public.colaminar_member(text) from public;
grant execute on function public.colaminar_member(text) to authenticated;
drop policy if exists colaminar_receive on realtime.messages;
create policy colaminar_receive on realtime.messages for select to authenticated using (public.colaminar_member((select realtime.topic())));
drop policy if exists colaminar_publish on realtime.messages;
create policy colaminar_publish on realtime.messages for insert to authenticated with check (extension = 'presence' and public.colaminar_member((select realtime.topic())));
-- Notify room members to fetch their own filtered view. No answer or chat payload goes over this channel.
create or replace function public.colaminar_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 perform realtime.send('{}'::jsonb,'refresh','study:'||new.room_id::text,true);
 return new;
end $$;
drop trigger if exists colaminar_change on public.session_events;
create trigger colaminar_change after insert on public.session_events for each row execute function public.colaminar_notify();
drop trigger if exists colaminar_stream on public.room_messages;
create trigger colaminar_stream after update of content on public.room_messages for each row
when (new.sender_type = 'ai') execute function public.colaminar_notify();
