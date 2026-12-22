-- 012_drop_sobras_supabase: apaga tres tabelas antigas que vieram do Supabase no baseline e nao tem uso.
--
-- _seed_traco_vivo      ids dos dados de teste de um escritorio (auxiliar de teste do v1)
-- backup_templates_json copia antiga dos modelos, em texto
-- extracao_matriz       sobra de uma extracao de modelo
--
-- Por que: nenhuma tela, rota, funcao, view ou chave usa as tres; o Pedro decidiu em 27-28/10/2026 que nao migram
-- (DEFAULT_EXCLUDED do migrate-data/migrate.cjs). No v2 estavam vazias, mas liberadas para anon e authenticated, com RLS
-- e nenhuma policy (achado K3b do security-sweep/seguranca.cjs, 21/11/2026).
-- Seguranca: se alguma tiver linha, PARA sem apagar nada (o dado seria perdido; confira antes).
-- Desfazer: 012_drop_sobras_supabase.down.sql recria as tres como no 001_baseline (vazias).

DO $$
DECLARE
  n bigint;
BEGIN
  IF to_regclass('public._seed_traco_vivo') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public._seed_traco_vivo' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'PARE: public._seed_traco_vivo tem % linha(s); confira antes de apagar', n; END IF;
  END IF;
  IF to_regclass('public.backup_templates_json') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.backup_templates_json' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'PARE: public.backup_templates_json tem % linha(s); confira antes de apagar', n; END IF;
  END IF;
  IF to_regclass('public.extracao_matriz') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.extracao_matriz' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'PARE: public.extracao_matriz tem % linha(s); confira antes de apagar', n; END IF;
  END IF;
END $$;

DROP TABLE IF EXISTS public._seed_traco_vivo;
DROP TABLE IF EXISTS public.backup_templates_json;
DROP TABLE IF EXISTS public.extracao_matriz;
