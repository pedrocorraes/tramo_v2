-- 003_api_hardening: primeira migration PROPRIA da API (depois do baseline 001/002 gerado do Supabase).
--
-- _schema_migrations e a tabela de controle do Migrate do Framework. Ela nasce antes do baseline, entao o
-- "GRANT ALL ON ALL TABLES IN SCHEMA public" da 001 a entrega a anon e authenticated. Nao e dado do Tramo:
-- nenhum usuario da API precisa ler ou gravar nela (e apagar uma linha faria o Migrate reaplicar migrations).
REVOKE ALL ON TABLE public._schema_migrations FROM PUBLIC, anon, authenticated;
