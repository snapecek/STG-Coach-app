begin;
insert into auth.users(id) select ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,6)n;
insert into clubs(id,name) values('20000000-0000-4000-8000-000000000001','Klub nových událostí'),('20000000-0000-4000-8000-000000000002','Cizí klub');
insert into club_roles values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','member'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','member'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','coach'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005','owner');
insert into members(id,club_id,user_id,name,kind) select ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'20000000-0000-4000-8000-000000000001',('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Člen '||n,'member' from generate_series(2,3)n;
insert into events(id,club_id,name,place,type,event_kind,starts_at,duration_minutes)
values('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Sprint','Praha','OCR','race',now()+interval '20 days',90);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001"}',true);
select save_race_schedule('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','Spartan',array[current_date+7]);
select save_race_registration('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','unpaid',current_date+3,900);
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003"}',true);
do $$begin
 if exists(select from race_registrations) then raise exception 'other member visible';end if;
 begin
  perform save_race_registration('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','paid');
  raise exception 'member set paid';
 exception when insufficient_privilege then null;end;
end $$;
select save_race_registration('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','interest');
do $$begin
 if (select count(*) from race_registrations)<>1 or not exists(select from race_registrations where status='interest')
 then raise exception 'member cannot read own interest';end if;
 if (select count(*) from race_schedule)<>1 then raise exception 'missing schedule';end if;
end $$;
select register_event_push('https://fcm.googleapis.com/fcm/send/race-member',repeat('A',87),repeat('A',22));
reset role;
select queue_race_reminders((current_date+time '08:00') at time zone 'Europe/Prague');
select queue_race_reminders((current_date+time '08:00') at time zone 'Europe/Prague');
select queue_race_reminders((current_date+time '18:00') at time zone 'Europe/Prague');
do $$begin
 if (select count(*) from event_change_notices where race_notice_key like 'price:%')<>3 then raise exception 'price recipients';end if;
 if (select count(*) from event_change_notices where race_notice_key like 'pay:%')<>2 then raise exception 'payment count';end if;
 if (select count(*) from coach_push_jobs)<>1 then raise exception 'push count';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001"}',true);
select save_race_registration(club_id,event_id,member_id,'paid',due,amount,updated_at) from race_registrations where status='unpaid';
select queue_race_reminders((current_date+1+time '08:00') at time zone 'Europe/Prague');
select queue_race_reminders((current_date+5+time '08:00') at time zone 'Europe/Prague');
select queue_race_reminders((current_date+6+time '08:00') at time zone 'Europe/Prague');
do $$begin
 if exists(select from event_change_notices where race_notice_key like 'pay:%') or
 (select count(*) from event_change_notices where race_notice_key like 'price:%')<>9 then raise exception 'reminder windows';end if;
end $$;
rollback;
