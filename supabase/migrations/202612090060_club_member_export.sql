begin;

create function public.export_club_members(target_club uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.has_club_role(target_club, array['owner', 'coach']) then
    raise insufficient_privilege using message = 'Club member export requires club staff access';
  end if;

  return (
    with invitation_details as (
      select i.member_id, i.id, i.email, i.created_at, i.expires_at, i.accepted_at, i.revoked_at,
        case
          when i.accepted_at is not null then 'accepted'
          when i.revoked_at is not null then 'revoked'
          when i.expires_at <= now() then 'expired'
          else 'pending'
        end as status
      from public.club_invitations i
      where i.club_id = target_club
    ), invitation_history as (
      select member_id, jsonb_agg(jsonb_build_object(
        'email', email,
        'status', status,
        'createdAt', created_at,
        'expiresAt', expires_at,
        'acceptedAt', accepted_at,
        'revokedAt', revoked_at
      ) order by created_at desc, id desc) as invitations
      from invitation_details
      group by member_id
    )
    select jsonb_build_object(
      'schemaVersion', 1,
      'exportedAt', now(),
      'clubId', target_club,
      'members', coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'kind', m.kind,
        'joinedAt', m.joined_at,
        'removedAt', m.removed_at,
        'loginEmail', u.email,
        'clubRole', r.role,
        'accountStatus', case
          when u.id is not null then 'linked'
          else coalesce(h.invitations #>> '{0,status}', 'none')
        end,
        'invitations', coalesce(h.invitations, '[]'::jsonb)
      ) order by m.name, m.id), '[]'::jsonb)
    )
    from public.members m
    left join auth.users u on u.id = m.user_id
    left join public.club_roles r on r.club_id = m.club_id and r.user_id = m.user_id
    left join invitation_history h on h.member_id = m.id
    where m.club_id = target_club
      and (m.purge_after is null or m.purge_after > now())
  );
end;
$$;

revoke all on function public.export_club_members(uuid) from public, anon, authenticated;
grant execute on function public.export_club_members(uuid) to authenticated;

commit;
