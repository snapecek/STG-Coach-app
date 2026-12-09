begin;
create or replace function public.read_notification_inbox(target_club uuid, clear_finished_events boolean default false)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.can_use_club_communication(target_club) then
  raise insufficient_privilege;
 end if;

 if clear_finished_events then
  delete from event_change_notices n using events e
  where n.user_id=auth.uid() and n.club_id=target_club
   and e.id=n.event_id and e.club_id=n.club_id
   and e.starts_at+make_interval(mins=>e.duration_minutes)<=now()
   and public.can_receive_event_change(n.club_id,n.event_id,auth.uid());
 end if;

 update event_change_notices n set read_at=now()
 where n.user_id=auth.uid() and n.club_id=target_club and n.read_at is null
  and public.can_receive_event_change(n.club_id,n.event_id,auth.uid());

 update chat_mentions n set read_at=now()
 from chat_messages m
 where n.user_id=auth.uid() and n.read_at is null
  and m.id=n.message_id and m.club_id=target_club
  and public.can_read_conversation(target_club,m.event_id,m.conversation_id);
end $$;

revoke all on function public.read_notification_inbox(uuid,boolean) from public,anon;
grant execute on function public.read_notification_inbox(uuid,boolean) to authenticated;
commit;
