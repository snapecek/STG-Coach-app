begin;
-- No membership or account changes here; only reserve a bounded email attempt for valid invitations.
create table public.beta_invite_email_attempts(
 id uuid primary key default gen_random_uuid(),
 invitation_hash text not null check(invitation_hash ~ '^[0-9a-f]{64}$'),
 email_hash text not null check(email_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default clock_timestamp()
);
create index beta_invite_email_attempts_time on public.beta_invite_email_attempts(created_at);
create index beta_invite_email_attempts_invite on public.beta_invite_email_attempts(invitation_hash,created_at);
create index beta_invite_email_attempts_email on public.beta_invite_email_attempts(email_hash,created_at);
alter table public.beta_invite_email_attempts enable row level security;
revoke all on public.beta_invite_email_attempts from public,anon,authenticated,service_role;
create function public.reserve_beta_invite_email(invitation_token text,target_email text) returns text
language plpgsql security definer set search_path=pg_catalog,public,extensions as $$
declare normalized text:=lower(trim(target_email)); token_digest text; email_digest text; checked_at timestamptz;
begin
 if invitation_token is null or invitation_token !~ '^[0-9a-f]{64}$' or normalized is null or length(normalized)>254 or normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then return 'invalid';end if;
 token_digest:=encode(digest(invitation_token,'sha256'),'hex');
 email_digest:=encode(digest(normalized,'sha256'),'hex');
 -- One transaction-level lock enforces all the rate limits even on simultaneous requests.
 perform pg_advisory_xact_lock(hashtextextended('beta-invite-email-rate-v1',0));
 checked_at:=clock_timestamp();
 if not exists(select 1 from public.club_join_links l join public.clubs c on c.id=l.club_id where l.token_hash=token_digest and l.revoked_at is null and l.expires_at>checked_at and c.archived_at is null)
 and not exists(select 1 from public.club_join_invitations i join public.clubs c on c.id=i.club_id where i.token_hash=token_digest and i.email=normalized and i.revoked_at is null and i.submitted_at is null and i.expires_at>checked_at and c.archived_at is null) then return 'invalid';end if;
 delete from public.beta_invite_email_attempts where created_at<checked_at-interval '24 hours';
 if (select count(*) from public.beta_invite_email_attempts where created_at>checked_at-interval '1 hour')>=200
 or (select count(*) from public.beta_invite_email_attempts where invitation_hash=token_digest and created_at>checked_at-interval '1 hour')>=20
 or (select count(*) from public.beta_invite_email_attempts where email_hash=email_digest)>=3 then return 'limited';end if;
 insert into public.beta_invite_email_attempts(invitation_hash,email_hash,created_at) values(token_digest,email_digest,checked_at);
 return 'allowed';
end $$;
revoke all on function public.reserve_beta_invite_email(text,text) from public,anon,authenticated;
grant execute on function public.reserve_beta_invite_email(text,text) to service_role;
commit;
