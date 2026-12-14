begin;

insert into auth.users(id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner@example.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'coach@example.invalid'),
  ('10000000-0000-4000-8000-000000000003', 'login@example.invalid'),
  ('10000000-0000-4000-8000-000000000004', 'other-login@example.invalid');
insert into public.clubs(id, name) values
  ('20000000-0000-4000-8000-000000000001', 'Klub A'),
  ('20000000-0000-4000-8000-000000000002', 'Klub B'),
  ('20000000-0000-4000-8000-000000000003', 'Prázdný klub'),
  ('20000000-0000-4000-8000-000000000004', 'Archivovaný klub');
insert into public.club_roles values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'coach'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'member'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'member'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'coach'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'coach');
update public.clubs set archived_at = now() where id = '20000000-0000-4000-8000-000000000004';

insert into public.members(id, club_id, user_id, name, kind) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Propojený člen', 'member'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', null, 'Pozvaný člen', 'member'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004', 'Cizí člen', 'member'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', null, 'Archivovaný host', 'guest'),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001', null, 'Po retenci', 'member');

update public.members set removed_at = now() where name = 'Archivovaný host';
alter table public.members disable trigger members_retention;
update public.members set removed_at = now() - interval '3 years', purge_after = now() where name = 'Po retenci';
alter table public.members enable trigger members_retention;

insert into public.club_invitations(club_id, member_id, email, token_hash, created_at, expires_at, accepted_at, revoked_at) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'accepted@example.invalid', 'test-accepted', now() - interval '1 day', now() + interval '1 day', now(), null),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'pending@example.invalid', 'test-pending', now(), now() + interval '1 day', null, null),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'revoked@example.invalid', 'test-revoked', now() - interval '1 day', now() + interval '1 day', null, now()),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'expired@example.invalid', 'test-expired', now() - interval '2 days', now(), null, null),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'foreign@example.invalid', 'test-foreign', now(), now() + interval '1 day', null, null),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', 'purged@example.invalid', 'test-purged', now(), now() + interval '1 day', null, null);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002"}', true);
do $$
declare
  club constant uuid := '20000000-0000-4000-8000-000000000001';
  snapshot jsonb := public.export_club_members(club);
  blocked_club uuid;
begin
  if not (snapshot @> jsonb_build_object('schemaVersion', 1, 'clubId', club, 'members',
    '[
      {"name":"Propojený člen","accountStatus":"linked","clubRole":"member","loginEmail":"login@example.invalid",
       "invitations":[{"email":"accepted@example.invalid","status":"accepted"}]},
      {"name":"Pozvaný člen","accountStatus":"pending","clubRole":null,"loginEmail":null,
       "invitations":[{"email":"pending@example.invalid","status":"pending"},
                      {"email":"revoked@example.invalid","status":"revoked"},
                      {"email":"expired@example.invalid","status":"expired"}]},
      {"name":"Archivovaný host","kind":"guest","accountStatus":"none","loginEmail":null}
    ]'::jsonb))
    or jsonb_array_length(snapshot->'members') <> 3
    or snapshot::text like any (array['%test-accepted%', '%test-pending%', '%foreign@example.invalid%', '%purged@example.invalid%', '%other-login@example.invalid%'])
    or not exists(select 1 from jsonb_array_elements(snapshot->'members') m
      where m->>'name' = 'Archivovaný host' and m->>'removedAt' is not null and m->'invitations' = '[]')
  then raise exception 'Unexpected or unsafe member export'; end if;

  if public.export_club_members('20000000-0000-4000-8000-000000000003')->'members' is distinct from '[]'::jsonb then
    raise exception 'Empty club must export an empty member array';
  end if;

  foreach blocked_club in array array['20000000-0000-4000-8000-000000000002'::uuid,
    '20000000-0000-4000-8000-000000000004'::uuid, gen_random_uuid(), null]
  loop
    begin
      perform public.export_club_members(blocked_club);
      raise exception 'Export allowed for an unauthorized club';
    exception when insufficient_privilege then null;
    end;
  end loop;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001"}', true);
do $$begin
  if jsonb_array_length(public.export_club_members('20000000-0000-4000-8000-000000000001')->'members') is distinct from 3 then
    raise exception 'Owner could not export';
  end if;
end$$;

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003"}', true);
do $$begin
  perform public.export_club_members('20000000-0000-4000-8000-000000000001');
  raise exception 'Member could export';
exception when insufficient_privilege then null;
end$$;

set local role anon;
-- Even a residual staff claim cannot grant the anonymous database role execute permission.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001"}', true);
do $$begin
  perform public.export_club_members('20000000-0000-4000-8000-000000000001');
  raise exception 'Anonymous role could export';
exception when insufficient_privilege then null;
end$$;

rollback;
