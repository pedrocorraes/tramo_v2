-- 011_v1_versao_2026_11_14: o banco do v1 na versao de 14/11/2026 (os Blocos 1 a 35 e 38 a 53 do Pedro).
--
-- O que e: tudo o que o Pedro aplicou no Supabase de 06/11 a 14/11/2026 (docs/plano_aplicacao_sql_2026-11-06.md do
-- tramo_v1, secoes 6 a 67): 12 tabelas novas (Cotacoes, Meu Kanban, atas dos setores, valor/hora por periodo, chave do
-- Titular, margem dos modelos por escritorio), colunas novas, 58 funcoes novas, 30 alteradas, os gatilhos de guarda
-- (somente leitura, plano, horas, exclusoes), as policies novas e as FKs que deixam de apagar em cascata.
--
-- Como foi feito: GERADO pela comparacao do catalogo de dois bancos (o v2 com 001..010 e o v1 montado pelo
-- tramo_migracao_script_273.sql, que tem a estrutura ate o Bloco 53), nao copiado das caixas do Pedro: as caixas
-- conferem impressoes md5 do Supabase e param com PARE. A prova: aplicar esta migration no v2 e comparar de novo da
-- zero diferenca.
--
-- O que fica de fora, de proposito:
--   * as policies de storage.objects (Blocos 6, 10, 18, 21 e 43): no v2 quem decide sobre os arquivos e a API;
--   * o Bloco 36 (colunas privadas de profiles e clients): decisao do Ralph de 15/11/2026, fica na API;
--   * o Bloco 37 (propostas so da gestao): o Pedro aplica na noite da troca;
--   * os dados: o roteiro de obra do sistema, os modelos do sistema novos e as linhas project_quotes de plan_features
--     vem na carga (migrate-data) ou no seed/v1-system-content.sql; a limpeza do Traco Vivo (Bloco 50) vem na carga;
--   * handle_new_user e seed_default_categories ficam como o v2 os deixou (009 e 010). Com o gatilho do Bloco 35 em
--     offices, o escritorio novo ja nasce com as categorias do Pedro e a seed_default_categories sai sem fazer nada.
--
-- Muda regra de negocio (decisao do Ralph, 15/11/2026):
--   * excluir cliente com projeto e recusado (Bloco 4); os lancamentos e as programacoes ficam, com cliente_avulso;
--   * programacao com lancamento pago nao se apaga (Bloco 5); a API passa a encerrar a programacao;
--   * sai a 005 em projects (policies e gatilho a_guard_projects_update): vale o Bloco 8, que deixa o Coordenador
--     editar as informacoes do projeto.
--
-- Desfaz: 011_v1_versao_2026_11_14.down.sql (gerado do mesmo jeito, no sentido contrario; as tabelas novas e o que
-- foi gravado nelas se perdem).

SET LOCAL check_function_bodies = off;

-- ---- conferencias: dado que impediria as regras novas. Nada e corrigido aqui; a migration para com a lista.
DO $pre$
DECLARE
  v text;
BEGIN
  SELECT string_agg(id::text, ', ') INTO v FROM public.profiles WHERE role = 'client';
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: perfis com o papel client, que deixa de existir (Bloco 1): %', v;
  END IF;

  SELECT string_agg(office_id::text || ' / ' || lower(btrim(title)), '; ') INTO v FROM (
    SELECT office_id, lower(btrim(title)) AS title FROM public.projects WHERE archived IS NOT TRUE
     GROUP BY 1, 2 HAVING count(*) > 1) d;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: projetos nao arquivados com o mesmo nome no escritorio (Bloco 22): %', v;
  END IF;

  SELECT string_agg(project_id::text, ', ') INTO v FROM (
    SELECT project_id FROM public.briefings WHERE project_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: projetos com mais de um briefing (Bloco 24): %', v;
  END IF;

  SELECT string_agg(DISTINCT n.actor_id::text, ', ') INTO v FROM public.notifications n
   WHERE n.actor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = n.actor_id);
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: avisos com autor que nao existe em profiles (Bloco 40): %', v;
  END IF;

  SELECT string_agg(c.id::text, ', ') INTO v FROM public.task_checklists c JOIN public.project_tasks t ON t.id = c.task_id
   WHERE c.office_id IS NOT NULL AND t.office_id IS NOT NULL AND c.office_id <> t.office_id;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: itens de checklist com escritorio diferente do da tarefa (Bloco 23): %', v;
  END IF;
END
$pre$;
