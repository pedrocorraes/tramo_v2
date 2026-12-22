-- Todas as colunas das tabelas de public (schema real, que o repositorio nao reproduz).
select c.table_name as "table",
       c.ordinal_position as pos,
       c.column_name as "column",
       c.data_type,
       c.udt_name,
       c.is_nullable,
       c.column_default,
       c.character_maximum_length as max_len,
       c.numeric_precision as num_precision,
       c.numeric_scale as num_scale,
       c.is_generated,
       c.generation_expression,
       c.is_identity,
       c.identity_generation
from information_schema.columns c
join information_schema.tables t
  on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
where c.table_schema = 'public'
order by 1, 2;
