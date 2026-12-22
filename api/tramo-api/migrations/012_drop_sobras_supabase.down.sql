-- Desfaz a 012: recria as tres tabelas como no 001_baseline/002_rls_policies (vazias; o conteudo nao volta).
-- Permissoes iguais as de antes da 012: DML para anon, authenticated e tramo_app.

CREATE TABLE IF NOT EXISTS public._seed_traco_vivo (
  key text NOT NULL,
  value uuid DEFAULT gen_random_uuid() NOT NULL,
  CONSTRAINT _seed_traco_vivo_pkey PRIMARY KEY (key)
);
CREATE TABLE IF NOT EXISTS public.backup_templates_json (
  template_nome text,
  estrutura_completa text
);
CREATE TABLE IF NOT EXISTS public.extracao_matriz (
  estrutura_do_template text
);

ALTER TABLE public._seed_traco_vivo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_templates_json ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extracao_matriz ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public._seed_traco_vivo, public.backup_templates_json, public.extracao_matriz TO anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tramo_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public._seed_traco_vivo, public.backup_templates_json, public.extracao_matriz TO tramo_app;
  END IF;
END $$;
