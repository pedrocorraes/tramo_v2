-- Todas as policies de public e storage, com sinalizadores das anomalias conhecidas:
-- USING(true), INSERT sem WITH CHECK, policy aplicada a PUBLIC e isolamento so por usuario.
-- Esta e a matriz de acesso real que a API Delphi precisa reproduzir.
select schemaname as schema,
       tablename as "table",
       policyname as policy,
       permissive,
       array_to_string(roles, ',') as roles,
       cmd,
       qual as using_expr,
       with_check as with_check_expr,
       concat_ws('; ',
         case when lower(regexp_replace(coalesce(qual, ''), '[()\s]', '', 'g')) = 'true' then 'USING(true)' end,
         case when lower(regexp_replace(coalesce(with_check, ''), '[()\s]', '', 'g')) = 'true' then 'WITH CHECK(true)' end,
         case when cmd = 'INSERT' and with_check is null then 'INSERT sem WITH CHECK' end,
         case when roles = '{public}' then 'aplica a PUBLIC (inclui anon)' end,
         case when regexp_replace(lower(coalesce(qual, '')), '[()\s]', '', 'g') = 'auth.uid()isnotnull'
              then 'USING so exige estar logado (sem filtro de tenant)' end,
         case when coalesce(qual, '') ~ 'auth\.uid\(\)'
                   and coalesce(qual, '') !~ 'office_id'
                   and coalesce(with_check, '') !~ 'office_id' then 'isola por usuario, nao por escritorio' end
       ) as flags
from pg_policies
where schemaname in ('public', 'storage')
order by 1, 2, 6, 3;
