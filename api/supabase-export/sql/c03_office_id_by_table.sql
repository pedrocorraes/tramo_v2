-- Linhas por (tabela, office_id) em toda tabela de public que tenha a coluna office_id.
-- office_id vazio = linha sem tenant (legado): precisa ser normalizado antes da migracao.
-- O \gexec executa a consulta gerada abaixo; nao coloque ';' antes dele.
select coalesce(
         string_agg(
           format('select %L::text as "table", office_id::text as office_id, count(*)::bigint as n from %I.%I group by office_id',
                  c.table_name, c.table_schema, c.table_name),
           E'\nunion all\n' order by c.table_name),
         'select ''(nenhuma tabela com office_id)''::text as "table", null::text as office_id, 0::bigint as n')
       || E'\norder by 1, 3 desc, 2'
from information_schema.columns c
join information_schema.tables t
  on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
where c.table_schema = 'public'
  and c.column_name = 'office_id'
\gexec
