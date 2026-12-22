-- Resumo de auth.users SEM expor e-mail, nome ou hash: so contagens e o formato do hash.
-- hash_format mostra prefixo e custo do bcrypt (o GoTrue grava $2a$10$...): define se o
-- Framework consegue verificar as senhas atuais ou se sera preciso reset em massa.
select metric, value
from (
  select 1 as o, 'auth_users_total' as metric, count(*)::text as value from auth.users
  union all select 2, 'email_confirmed', count(*)::text from auth.users where email_confirmed_at is not null
  union all select 3, 'never_signed_in', count(*)::text from auth.users where last_sign_in_at is null
  union all select 4, 'signed_in_last_30d', count(*)::text from auth.users where last_sign_in_at > now() - interval '30 days'
  union all select 5, 'soft_deleted_or_banned', count(*)::text from auth.users u
                     where to_jsonb(u) ->> 'deleted_at' is not null or to_jsonb(u) ->> 'banned_until' is not null
  union all select 6, 'without_password_hash', count(*)::text from auth.users where coalesce(encrypted_password, '') = ''
  union all select 7, 'users_without_profile', count(*)::text from auth.users u
                     where not exists (select 1 from public.profiles p where p.id = u.id)
  union all select 8, 'profiles_without_auth_user', count(*)::text from public.profiles p
                     where not exists (select 1 from auth.users u where u.id = p.id)
  union all select 9, 'hash_format:' || left(encrypted_password, 4) || ' cost=' || substring(encrypted_password from 5 for 2), count(*)::text
                     from auth.users where coalesce(encrypted_password, '') <> ''
                     group by left(encrypted_password, 4), substring(encrypted_password from 5 for 2)
  union all select 10, 'provider:' || coalesce(raw_app_meta_data ->> 'provider', '(null)'), count(*)::text
                     from auth.users group by raw_app_meta_data ->> 'provider'
  union all select 11, 'identity:' || provider, count(*)::text from auth.identities group by provider
) t
order by o, metric;
