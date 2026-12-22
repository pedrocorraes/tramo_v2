-- ---- dados do Bloco 54 (depois das funcoes e dos gatilhos novos): a linha da DRE do Titular e dos Administradores ativos
-- pela regra do Socio, com "Distribuicao de lucros" para os socios (os arquivados e os outros papeis nao mudam); o nome
-- antigo "Socio-administrador" sai dos nomes dos papeis, para valer o padrao "Administrador"
SELECT count(public.socio_dre_acertar(p.id)) FROM public.profiles p
 WHERE p.role IN ('owner', 'admin') AND p.office_id IS NOT NULL AND p.is_active IS NOT FALSE AND p.archived_at IS NULL;
UPDATE public.offices o SET role_labels = o.role_labels - 'admin'
 WHERE jsonb_typeof(o.role_labels) = 'object' AND jsonb_typeof(o.role_labels -> 'admin') = 'object'
   AND (lower(btrim(coalesce(o.role_labels -> 'admin' ->> 'singular', ''))) = 'sócio-administrador'
        OR lower(btrim(coalesce(o.role_labels -> 'admin' ->> 'plural', ''))) = 'sócios-administradores');

-- No Supabase o Bloco 54 (o acerto acima) rodou ANTES do 58, sem historico: a linha mudou em todos os meses e a tabela dos
-- periodos nasceu vazia (a D5 do 58). Aqui as funcoes do 58 ja existem e o acerto anota "a partir de hoje"; para ficar igual
-- ao banco do Pedro, o que o acerto anotou sai. A tabela e nova nesta migration: tudo nela veio do acerto.
DELETE FROM public.transaction_category_dre_periods;

-- ---- conferencias depois: todo escritorio com uma raiz marcada; ninguem fora da regra do Socio (a A3 do Bloco 58)
DO $pos$
BEGIN
  IF EXISTS (SELECT 1 FROM public.offices o WHERE (SELECT count(*) FROM public.transaction_categories r
              WHERE r.office_id = o.id AND r.system_key = 'aportes_socios' AND r.parent_id IS NULL AND r.tipo = 'receita'
                AND r.dre_group = 'fora_dre' AND r.exclude_from_project_health) <> 1) THEN
    RAISE EXCEPTION '014: ficou escritorio sem uma (e so uma) raiz "Aportes dos socios" marcada (Bloco 56)';
  END IF;
  -- a A3 do Bloco 58, como o Pedro a escreveu: socio = Titular ou Administrador com a chave ligada
  IF EXISTS (SELECT 1 FROM public.profiles p JOIN public.transaction_categories c ON c.office_id = p.office_id AND c.profile_id = p.id
              WHERE p.is_active IS NOT FALSE AND p.archived_at IS NULL
                AND ((p.role = 'owner' OR (p.role = 'admin' AND EXISTS (SELECT 1 FROM public.office_admin_keys k
                       WHERE k.admin_id = p.id AND k.office_id = p.office_id AND k.ligada)))
                     IS DISTINCT FROM coalesce(c.dre_group = 'remuneracao_socios', false)))
     OR EXISTS (SELECT 1 FROM public.transaction_categories c
              WHERE c.profile_id IS NOT NULL AND c.dre_group IS NOT NULL AND c.dre_group <> 'remuneracao_socios') THEN
    RAISE EXCEPTION '014: ficou pessoa fora da regra da linha da DRE do Socio, ou com outra linha (a A3 do Bloco 58)';
  END IF;
END
$pos$;
