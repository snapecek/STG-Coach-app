begin;
create or replace function public.queue_event_change_notices() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare details text:='';heading text;club_name text;kind_label text;old_end timestamptz;new_end timestamptz;camp_end_changed boolean:=false;
begin
 if new.event_kind='training' and new.type='Soustředění' then
  new_end:=new.starts_at+make_interval(mins=>new.duration_minutes);
  if old.event_kind='training' and old.type='Soustředění' then
   old_end:=old.starts_at+make_interval(mins=>old.duration_minutes);
   camp_end_changed:=old_end is distinct from new_end;
  end if;
 end if;
 if current_setting('trenomi.notify_event_changes',true) is distinct from 'on'
 or not has_club_role(new.club_id,array['owner','coach'])
 or (not camp_end_changed and (old.starts_at,old.place,old.event_location,old.status) is not distinct from (new.starts_at,new.place,new.event_location,new.status))
 then return null;end if;
 select c.name into club_name from clubs c where c.id=new.club_id and c.archived_at is null;
 if not found then return null;end if;
 kind_label:=case new.event_kind when 'race' then 'Závod' else 'Trénink' end;
 heading:=case when old.status is distinct from new.status then
  case when new.status='cancelled' then kind_label||' byl zrušen.' else kind_label||' byl obnoven.' end
  when new_end is not null then 'Soustředění se změnilo.'
  else kind_label||' se změnil.' end;
 if old.starts_at is distinct from new.starts_at then
  details:=details||E'\nTermín: '||to_char(old.starts_at at time zone 'Europe/Prague','DD. MM. YYYY HH24:MI')||' → '||to_char(new.starts_at at time zone 'Europe/Prague','DD. MM. YYYY HH24:MI')||'.';
 else details:=details||E'\nTermín: '||to_char(new.starts_at at time zone 'Europe/Prague','DD. MM. YYYY HH24:MI')||'.';end if;
 if new_end is not null then
  details:=details||E'\nKonec: '
   ||case when camp_end_changed then to_char(old_end at time zone 'Europe/Prague','DD. MM. YYYY HH24:MI')||' → ' else '' end
   ||to_char(new_end at time zone 'Europe/Prague','DD. MM. YYYY HH24:MI')||'.';
 end if;
 if old.place is distinct from new.place then details:=details||E'\nMísto: '||old.place||' → '||new.place||'.';
 else details:=details||E'\nMísto: '||new.place||'.';end if;
 if old.event_location is distinct from new.event_location then details:=details||E'\nMísto na mapě nebo pokyny k příchodu se změnily. Podrobnosti najdete v události.';end if;
 with notices as (
  insert into event_change_notices(club_id,event_id,user_id,title,body)
  select new.club_id,new.id,r.user_id,club_name||' · '||new.name,heading||details from club_roles r
  where r.club_id=new.club_id and can_receive_event_change(new.club_id,new.id,r.user_id)
  returning *
 ) insert into coach_push_jobs(club_id,event_id,user_id,subscription_id,notice_id,payload)
 select n.club_id,n.event_id,n.user_id,s.id,n.id,jsonb_build_object('title',n.title,'body',n.body,
  'expiresAt',now()+interval '1 day','url','/?push-club='||n.club_id||'&push-event='||n.event_id||'&push-kind=change')
 from notices n join coach_push_subscriptions s on s.user_id=n.user_id;
 return null;
end $$;
commit;
