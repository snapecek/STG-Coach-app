begin;
create table public.race_schedule (
 club_id uuid not null references public.clubs on delete cascade,
 event_id uuid primary key references public.events on delete cascade,
 category text not null check(category in ('Spartan','Běžecké','Triatlon','Ostatní')),
 increases date[] not null default '{}'
);
create table public.race_registrations (
 club_id uuid not null references public.clubs on delete cascade,
 event_id uuid references public.events on delete cascade,
 member_id uuid references public.members on delete cascade,
 status text not null check(status in ('interest','request','unpaid','paid','cancelled')),
 due date, amount numeric(10,2) check(amount>=0 and amount<'Infinity'::numeric),
 updated_at timestamptz not null default clock_timestamp(),
 primary key(event_id,member_id),
 check(status<>'unpaid' or due is not null)
);
create index race_registration_club on public.race_registrations(club_id,member_id);
alter table public.race_schedule enable row level security;
alter table public.race_registrations enable row level security;
revoke all on public.race_schedule,public.race_registrations from public,anon,authenticated;
grant select on public.race_schedule,public.race_registrations to authenticated;
create policy registration_access on public.race_registrations for select to authenticated using (
 public.has_club_role(club_id,array['owner','coach']) or (
 public.can_read_club_event(club_id,event_id) and exists(
  select from public.my_club_member(race_registrations.club_id) m
  where m.id=race_registrations.member_id and m.kind='member')));
create policy schedule_access on public.race_schedule for select to authenticated using (
 public.has_club_role(club_id,array['owner','coach']) or public.can_read_club_event(club_id,event_id));
create trigger club_archive_write_guard before insert or update or delete on public.race_registrations
 for each row execute function public.guard_active_club_data();
create trigger club_archive_write_guard before insert or update or delete on public.race_schedule
 for each row execute function public.guard_active_club_data();

alter table public.event_change_notices add column race_notice_key text;
create unique index race_notice_once on public.event_change_notices(event_id,user_id,race_notice_key)
 where race_notice_key is not null;

create function public.save_race_schedule(target_club uuid,target_event uuid,category_name text,dates date[])
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare race_day date;
begin
 if not has_club_role(target_club,array['owner','coach']) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('club-state:'||target_club::text,0));
 select (starts_at at time zone 'Europe/Prague')::date into race_day from events
 where id=target_event and club_id=target_club and event_kind='race' for update;
 if not found or cardinality(dates)>50 or exists(select from unnest(dates) d where d is null or d>race_day or not isfinite(d))
 then raise invalid_parameter_value;end if;
 insert into race_schedule values(target_club,target_event,category_name,
 case when category_name='Spartan' then array(select distinct d from unnest(dates) d order by d) else '{}' end)
 on conflict(event_id) do update set category=excluded.category,increases=excluded.increases;
 if category_name<>'Spartan' then
  delete from event_change_notices where event_id=target_event and race_notice_key like 'pay:%';
 end if;
 delete from event_change_notices n where n.event_id=target_event and n.race_notice_key like 'price:%'
 and not exists(select from race_schedule s,unnest(s.increases) d where s.event_id=target_event and split_part(n.race_notice_key,':',2)=d::text);
end $$;

create function public.save_race_registration(target_club uuid,target_event uuid,target_member uuid,
 new_status text,deadline date default null,fee numeric default null,expected timestamptz default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare staff boolean:=has_club_role(target_club,array['owner','coach']);
 previous race_registrations; participant members; race events;
begin
 if auth.uid() is null or not can_receive_event_change(target_club,target_event,auth.uid()) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('club-state:'||target_club::text,0));
 select * into race from events where id=target_event and club_id=target_club and event_kind='race' for update;
 if not found then raise insufficient_privilege;end if;
 select * into participant from members where id=target_member and club_id=target_club and kind='member'
 and removed_at is null and (purge_after is null or purge_after>now());
 if not found then raise insufficient_privilege;end if;
 select * into previous from race_registrations where event_id=target_event and member_id=target_member;
 if staff and new_status='withdraw' then raise insufficient_privilege;end if;
 if not staff and (participant.user_id is distinct from auth.uid() or new_status not in ('interest','request','withdraw')
 or previous.status in ('paid','unpaid','cancelled') or deadline is not null or fee is not null
 or race.starts_at<=now() or race.status<>'scheduled') then raise insufficient_privilege;end if;
 if previous.updated_at is distinct from expected then raise exception 'Registration changed';end if;
 if deadline is not null and (not isfinite(deadline) or deadline>(race.starts_at at time zone 'Europe/Prague')::date)
 then raise invalid_parameter_value;end if;
 if new_status='withdraw' then
  delete from race_registrations where event_id=target_event and member_id=target_member;
 else
  insert into race_registrations(club_id,event_id,member_id,status,due,amount)
  values(target_club,target_event,target_member,new_status,deadline,fee)
  on conflict(event_id,member_id) do update set status=excluded.status,due=excluded.due,
   amount=excluded.amount,updated_at=clock_timestamp();
 end if;
 delete from event_change_notices where event_id=target_event and user_id=participant.user_id and
 ((race_notice_key like 'pay:%' and (new_status<>'unpaid' or previous.due is distinct from deadline))
 or (race_notice_key like 'price:%' and new_status not in ('interest','request')));
end $$;
revoke all on function public.save_race_schedule(uuid,uuid,text,date[]),public.save_race_registration(uuid,uuid,uuid,text,date,numeric,timestamptz) from public,anon;
grant execute on function public.save_race_schedule(uuid,uuid,text,date[]),public.save_race_registration(uuid,uuid,uuid,text,date,numeric,timestamptz) to authenticated;

create function public.queue_race_reminders(at_time timestamptz default now()) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare local_time timestamp:=at_time at time zone 'Europe/Prague'; today date:=local_time::date;
 slot int:=extract(hour from local_time); club uuid;
begin
 if slot not in (8,18) then return;end if;
 for club in select distinct s.club_id from race_schedule s join events e on e.id=s.event_id
 where s.category='Spartan' and e.starts_at>at_time and e.status='scheduled' order by s.club_id loop
  perform pg_advisory_xact_lock(hashtextextended('club-state:'||club::text,0));
  with races as (
   select e.id,e.name,s.increases from race_schedule s join events e on e.id=s.event_id and e.club_id=s.club_id
   where s.club_id=club and s.category='Spartan' and e.event_kind='race' and e.status='scheduled' and e.starts_at>at_time
  ), recipients as (
   select e.id,e.name,m.user_id,'pay:'||today||':'||slot as key,
    'Zaplaťte startovné do '||to_char(r.due,'DD. MM. YYYY')||', jinak bude registrace zrušena.' as message
   from races e join race_registrations r on r.event_id=e.id join members m on m.id=r.member_id and m.club_id=club
   where r.status='unpaid' and r.due>=today and m.removed_at is null and m.kind='member' and (m.purge_after is null or m.purge_after>at_time)
   union
   select e.id,e.name,a.user_id,'price:'||d||':'||today,
    'Dne '||to_char(d,'DD. MM. YYYY')||' se zvýší startovné. Zbývá '||case d-today when 1 then '1 den.' when 2 then '2 dny.' else '7 dní.' end
   from races e cross join lateral unnest(e.increases) d
   cross join lateral (
    select user_id from club_roles where club_id=club and role in ('owner','coach')
    union select m.user_id from race_registrations r join members m on m.id=r.member_id and m.club_id=club
    where r.event_id=e.id and r.status in ('interest','request') and m.removed_at is null and m.kind='member'
     and (m.purge_after is null or m.purge_after>at_time)
   ) a where slot=8 and d-today in (7,2,1)
  ), notices as (
   insert into event_change_notices(club_id,event_id,user_id,title,body,race_notice_key)
   select club,id,user_id,'Spartan · '||name,message,key from recipients
   where user_id is not null and can_receive_event_change(club,id,user_id)
   on conflict do nothing returning *
  )
  insert into coach_push_jobs(club_id,event_id,user_id,subscription_id,notice_id,payload)
  select club,n.event_id,n.user_id,s.id,n.id,jsonb_build_object('title',n.title,'body',n.body,
    'expiresAt',at_time+interval '1 hour','url','/?push-club='||club||'&push-event='||n.event_id||'&push-kind=change')
  from notices n join coach_push_subscriptions s on s.user_id=n.user_id;
 end loop;
end $$;
revoke all on function public.queue_race_reminders(timestamptz) from public,anon,authenticated;
do $$begin
 if to_regclass('cron.job') is not null then
  perform cron.schedule('trenomi-race-reminders','0 * * * *','select public.queue_race_reminders()');
 end if;
end $$;
commit;
