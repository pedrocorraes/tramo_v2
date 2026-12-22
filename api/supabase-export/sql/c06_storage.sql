-- Buckets de storage: publico/privado, limites e volume (so metadados; nenhum arquivo e lido).
select b.id as bucket,
       b.public as is_public,
       to_jsonb(b) ->> 'file_size_limit' as file_size_limit,
       to_jsonb(b) ->> 'allowed_mime_types' as allowed_mime_types,
       count(o.id)::bigint as objects,
       coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint as total_bytes
from storage.buckets b
left join storage.objects o on o.bucket_id = b.id
group by b.id, b.public, to_jsonb(b) ->> 'file_size_limit', to_jsonb(b) ->> 'allowed_mime_types'
order by b.id;
