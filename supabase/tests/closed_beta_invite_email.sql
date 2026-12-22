begin;
insert into public.clubs(id,name) values('20000000-0000-4000-8000-000000000057','Beta test');
insert into public.club_join_links(club_id,token_hash,expires_at,revoked_at) values
 ('20000000-0000-4000-8000-000000000057',encode(digest(repeat('a',64),'sha256'),'hex'),now()+interval '1 day',null),
 ('20000000-0000-4000-8000-000000000057',encode(digest(repeat('b',64),'sha256'),'hex'),now()-interval '1 day',null),
 ('20000000-0000-4000-8000-000000000057',encode(digest(repeat('c',64),'sha256'),'hex'),now()+interval '1 day',now());
insert into public.club_join_invitations(club_id,email,token_hash) values('20000000-0000-4000-8000-000000000057','invited@example.invalid',encode(digest(repeat('d',64),'sha256'),'hex'));
set local role anon;
do $$begin begin perform public.reserve_beta_invite_email(repeat('a',64),'x@example.invalid');raise exception 'FAIL anon can reserve';exception when insufficient_privilege then null;end;end$$;
set local role authenticated;
do $$begin begin perform public.reserve_beta_invite_email(repeat('a',64),'x@example.invalid');raise exception 'FAIL authenticated can reserve';exception when insufficient_privilege then null;end;end$$;
set local role service_role;
do $$begin
 if public.reserve_beta_invite_email(repeat('z',64),'x@example.invalid')<>'invalid' then raise exception 'FAIL malformed';end if;
 if public.reserve_beta_invite_email(repeat('e',64),'x@example.invalid')<>'invalid' then raise exception 'FAIL unknown';end if;
 if public.reserve_beta_invite_email(repeat('b',64),'x@example.invalid')<>'invalid' then raise exception 'FAIL expired';end if;
 if public.reserve_beta_invite_email(repeat('c',64),'x@example.invalid')<>'invalid' then raise exception 'FAIL revoked';end if;
 if public.reserve_beta_invite_email(repeat('d',64),'wrong@example.invalid')<>'invalid' then raise exception 'FAIL wrong email';end if;
 if public.reserve_beta_invite_email(repeat('d',64),' INVITED@EXAMPLE.INVALID ')<>'allowed' then raise exception 'FAIL matching invitation';end if;
 for i in 1..3 loop if public.reserve_beta_invite_email(repeat('a',64),'x@example.invalid')<>'allowed' then raise exception 'FAIL shared invite';end if;end loop;
 if public.reserve_beta_invite_email(repeat('a',64),'x@example.invalid')<>'limited' then raise exception 'FAIL email limit';end if;
 for i in 1..17 loop if public.reserve_beta_invite_email(repeat('a',64),'x'||i||'@example.invalid')<>'allowed' then raise exception 'FAIL per link before limit';end if;end loop;
 if public.reserve_beta_invite_email(repeat('a',64),'new@example.invalid')<>'limited' then raise exception 'FAIL per link limit';end if;
end$$;
reset role;
rollback;
