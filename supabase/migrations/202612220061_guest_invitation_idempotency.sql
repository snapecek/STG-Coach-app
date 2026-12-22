begin;
create or replace function public.accept_club_invitation(invitation_token text) returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare inv public.club_invitations;m public.members;verified_email text;
begin
 if auth.uid() is null or invitation_token is null or invitation_token !~ '^[0-9a-f]{64}$' then raise exception 'Invitation unavailable';end if;
 select lower(email) into verified_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
 select * into inv from public.club_invitations where token_hash=encode(digest(invitation_token,'sha256'),'hex') for update;
 if not found or verified_email is null or verified_email<>inv.email or inv.expires_at<=now() or inv.revoked_at is not null then raise exception 'Invitation unavailable';end if;
 if not exists(select 1 from public.clubs c where c.id=inv.club_id and c.archived_at is null) then raise exception 'Invitation unavailable';end if;
 select * into m from public.members where id=inv.member_id and club_id=inv.club_id for update;
 if not found or m.removed_at is not null or (m.purge_after is not null and m.purge_after<=now()) or (m.user_id is not null and m.user_id<>auth.uid()) then raise exception 'Member unavailable';end if;
 -- Idempotent result for the original verified account only. Never restore roles,
 -- relink a member, or modify the accepted timestamp on a replay.
 if inv.accepted_at is not null then
  if m.user_id=auth.uid() and public.has_club_role(inv.club_id,array['owner','coach','member']) then return inv.club_id;end if;
  raise exception 'Invitation unavailable';
 end if;
 if exists(select 1 from public.members where club_id=inv.club_id and user_id=auth.uid() and id<>m.id) then raise exception 'This account already has a member record; ask the coach';end if;
 update public.members set user_id=auth.uid() where id=m.id;
 insert into public.club_roles(club_id,user_id,role) values(inv.club_id,auth.uid(),'member') on conflict do nothing;
 update public.club_invitations set accepted_at=now() where id=inv.id;
 return inv.club_id;
end $$;
-- Preserve existing privileges; explicitly exclude unauthenticated callers.
revoke all on function public.accept_club_invitation(text) from public,anon;
grant execute on function public.accept_club_invitation(text) to authenticated;
commit;
