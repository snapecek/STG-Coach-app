begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001');
insert into public.clubs(id,name) values ('20000000-0000-4000-8000-000000000001','Testovací klub');
insert into public.club_roles values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','coach');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001"}',true);
select id from public.create_training_series_with_notice(
 '20000000-0000-4000-8000-000000000001',
 jsonb_build_array(jsonb_build_object(
  'id',gen_random_uuid(),'name','Jarní soustředění','starts_at',now()+interval '2 days',
  'place','Hory','type','Soustředění','duration_minutes',2820,'training_icon','training-camp'
 ))
);
select id from public.create_training_series(
 '20000000-0000-4000-8000-000000000001',
 jsonb_build_array(jsonb_build_object(
  'id',gen_random_uuid(),'name','Setkání klubu','starts_at',now()+interval '3 days',
  'place','Klubovna','type','Společenská akce','duration_minutes',90,'training_icon','social-event'
 ))
);

do $$begin
 if (select duration_minutes from public.events where training_icon='training-camp') is distinct from 2820
  or not exists(select 1 from public.events where training_icon='social-event')
 then raise exception 'Special event or icon was not saved'; end if;

 update public.events set duration_minutes=3000 where training_icon='training-camp';
 if not found then raise exception 'Camp could not be updated'; end if;

 begin
  update public.events set duration_minutes=2820 where training_icon='social-event';
  raise exception 'An ordinary duration exceeded its limit';
 exception when check_violation then null;
 end;
end$$;
select public.update_event_with_notice(
 '20000000-0000-4000-8000-000000000001',
 (select id from public.events where training_icon='training-camp'),
 '{"duration_minutes":3060}'
);
select public.update_event_with_notice(
 '20000000-0000-4000-8000-000000000001',
 (select id from public.events where training_icon='training-camp'),
 '{"duration_minutes":3060}'
);
select public.update_event_with_notice(
 '20000000-0000-4000-8000-000000000001',
 (select id from public.events where training_icon='social-event'),
 '{"duration_minutes":120}'
);
reset role;
do $$begin
 if (select count(*) from public.event_change_notices)<>2
  or not exists(select 1 from public.event_change_notices where body like '%Konec:%→%')
 then raise exception 'Expected one end change notice in addition to the creation notice'; end if;
end$$;
rollback;
