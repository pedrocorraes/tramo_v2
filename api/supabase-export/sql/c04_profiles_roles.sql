-- Perfis por escritorio, role e situacao. has_auth_user = false indica convite pendente
-- (teamService.inviteMember insere profile com UUID aleatorio, sem usuario em auth.users).
-- to_jsonb(p)->>'col' devolve NULL se a coluna nao existir, em vez de falhar.
select to_jsonb(p) ->> 'office_id' as office_id,
       to_jsonb(p) ->> 'role' as role,
       coalesce(to_jsonb(p) ->> 'is_active', '(sem coluna)') as is_active,
       exists (select 1 from auth.users u where u.id = p.id) as has_auth_user,
       count(*)::bigint as n
from public.profiles p
group by 1, 2, 3, 4
order by 1, 2, 3, 4;
