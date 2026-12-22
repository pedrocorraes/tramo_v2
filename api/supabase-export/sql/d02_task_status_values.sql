-- Valores reais de status/task_status/completed em project_tasks. O CLAUDE.md documenta dois campos
-- paralelos (status e task_status) e sinonimos (blocked = stuck): aqui se ve o que existe de fato.
select to_jsonb(t) ->> 'status' as status,
       to_jsonb(t) ->> 'task_status' as task_status,
       to_jsonb(t) ->> 'completed' as completed,
       count(*)::bigint as n
from public.project_tasks t
group by 1, 2, 3
order by 4 desc, 1, 2, 3;
