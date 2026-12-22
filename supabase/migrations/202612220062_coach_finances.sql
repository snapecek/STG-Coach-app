begin;

-- Retain the previous member-facing visibility of the ledger.

create or replace function public.require_fee_staff(target_club uuid) returns void language plpgsql security definer set search_path=public as $$begin
 perform pg_advisory_xact_lock(hashtextextended('club-state:'||target_club::text,0));
 if not public.has_club_role(target_club,array['owner','coach']) then raise insufficient_privilege;end if;
end $$;

create or replace function public.can_read_club_fee(target_club uuid,target_member uuid) returns boolean language sql stable security definer set search_path=public as $$
 select
 public.has_club_role(target_club,array['owner','coach']) or (
 coalesce((select enabled from club_fee_settings where club_id=target_club),false) and public.has_club_role(target_club,array['member']) and exists(select 1 from members m where m.club_id=target_club and m.id=target_member and m.user_id=auth.uid() and m.removed_at is null and (m.purge_after is null or m.purge_after>now())));
$$;

create or replace function public.get_club_fees_enabled(target_club uuid) returns boolean language plpgsql stable security definer set search_path=public as $$begin
 if not public.has_club_role(target_club,array['owner','coach','member']) then raise insufficient_privilege;end if;
 return public.has_club_role(target_club,array['owner','coach']) or coalesce((select enabled from club_fee_settings where club_id=target_club),false);
end $$;

-- A club that paused billing must explicitly resume its recurring plans.
update public.club_fee_plans p
set auto_monthly=false
where p.auto_monthly and not exists (
 select 1 from public.club_fee_settings s where s.club_id=p.club_id and s.enabled
);

create or replace function public.generate_club_fee_months(target_club uuid,through_month date) returns integer language plpgsql security definer set search_path=public as $$
declare p club_fee_plans;period_value date;due_value date;month_end date;n integer;total integer:=0;begin
 perform pg_advisory_xact_lock(hashtextextended('club-state:'||target_club::text,0));
 if through_month is null or through_month<>date_trunc('month',through_month)::date or through_month not between date '2000-01-01' and date '2200-12-01' then raise exception 'Invalid fee input';end if;
 if not exists(select 1 from clubs c where c.id=target_club and c.archived_at is null) then return 0;end if;
 for p in select * from club_fee_plans where club_id=target_club and auto_monthly and archived_at is null and deleted_at is null and auto_next_month<=through_month order by id for update loop
  period_value:=p.auto_next_month;
  while period_value<=through_month loop
   month_end:=(period_value+interval '1 month -1 day')::date;
   due_value:=period_value+(least(p.auto_due_day,extract(day from month_end)::integer)-1);
   insert into club_fee_charges(club_id,member_id,member_name,kind,title,amount_cents,due_date,plan_id,period_start,is_automatic)
   select target_club,m.id,m.name,'membership',p.name||' · '||to_char(period_value,'MM/YYYY'),p.amount_cents,due_value,p.id,period_value,true
   from club_fee_plan_members a join members m on m.id=a.member_id and m.club_id=a.club_id
   where a.club_id=target_club and a.plan_id=p.id and m.kind='member' and m.removed_at is null and (m.purge_after is null or m.purge_after>now())
   and (m.joined_at is null or (m.joined_at at time zone 'Europe/Prague')::date<=month_end)
   and not exists(select 1 from club_fee_charges c where c.club_id=target_club and c.member_id=m.id and c.plan_id=p.id and c.period_start=period_value)
   on conflict do nothing;
   get diagnostics n=row_count;total:=total+n;period_value:=(period_value+interval '1 month')::date;
  end loop;
  update club_fee_plans set auto_next_month=period_value where id=p.id;
 end loop;
 return total;
end $$;

create or replace function public.run_club_fee_recurring() returns integer language plpgsql security definer set search_path=public as $$declare target uuid;total integer:=0;this_month date:=date_trunc('month',now() at time zone 'Europe/Prague')::date;begin
 for target in select distinct p.club_id from club_fee_plans p join clubs c on c.id=p.club_id where p.auto_monthly and p.archived_at is null and p.deleted_at is null and p.auto_next_month<=this_month and c.archived_at is null order by p.club_id loop
  total:=total+public.generate_club_fee_months(target,this_month);
 end loop;return total;
end $$;

revoke execute on function public.set_club_fees_enabled(uuid,boolean) from authenticated;

commit;
