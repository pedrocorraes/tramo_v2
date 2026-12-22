-- Carga no DESTINO, numa transacao so (psql --single-transaction -v ON_ERROR_STOP=1). Falhou em qualquer linha = nada entra.
--
-- session_replication_role = replica desliga TODOS os gatilhos da sessao, inclusive os de chave estrangeira. E isso que se quer:
--   * handle_new_user (gatilho de auth.users) criaria um escritorio novo para cada usuario copiado;
--   * os gatilhos de progresso, historico, atividade e notificacao reescreveriam dado que ja esta pronto;
--   * a ordem das tabelas deixa de importar. A integridade e conferida depois, por sql/invariants.sql.
-- Exige superusuario (o usuario do compose e).
SET session_replication_role = replica;

\copy auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at, banned_until, deleted_at) FROM '/out/auth_users.csv' WITH (FORMAT csv, HEADER true)

\i /out/public_data.sql
