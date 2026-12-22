-- Extracao (ORIGEM, somente leitura): usuarios, arquivos e baldes. Roda em container (psql) com /out montado.
-- Os dados de public saem pelo pg_dump (extract, em migrate.cjs); aqui ficam so as tabelas que o pg_dump nao serve:
--   * auth.users no Supabase tem dezenas de colunas do GoTrue; o destino tem so as 11 que o Tramo usa;
--   * storage.objects so existe no Supabase; vira uma lista (o conteudo vem da API de Storage, ver "files-fetch").
\set ON_ERROR_STOP on
SET default_transaction_read_only = on;

\copy (SELECT id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at, banned_until, deleted_at FROM auth.users ORDER BY id) TO '/out/auth_users.csv' WITH (FORMAT csv, HEADER true)

SELECT to_regclass('storage.objects') IS NOT NULL AS has_storage \gset
\if :has_storage
-- ".emptyFolderPlaceholder" e o marcador de pasta vazia do painel do Supabase: nao e arquivo do usuario.
\copy (SELECT bucket_id, name, id, created_at, updated_at, (metadata->>'size')::bigint AS size, metadata->>'mimetype' AS mime, metadata->>'eTag' AS etag FROM storage.objects WHERE name NOT LIKE '%.emptyFolderPlaceholder' ORDER BY bucket_id, name) TO '/out/storage_objects.csv' WITH (FORMAT csv, HEADER true)
\copy (SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets ORDER BY id) TO '/out/storage_buckets.csv' WITH (FORMAT csv, HEADER true)
\else
\echo AVISO: a origem nao tem storage.objects (ensaio sem Storage?). Nenhuma lista de arquivos foi gerada.
\endif
