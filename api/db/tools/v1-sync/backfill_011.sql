-- ---- dados (antes dos gatilhos novos, para nao disparar as guardas nem o historico)
-- Bloco 23: os itens de checklist sem escritorio recebem o da tarefa
UPDATE public.task_checklists c SET office_id = t.office_id
  FROM public.project_tasks t
 WHERE t.id = c.task_id AND c.office_id IS NULL AND t.office_id IS NOT NULL;
-- Bloco 40: o comentario guarda o nome do autor
UPDATE public.task_comments c SET author_name = p.full_name
  FROM public.profiles p WHERE p.id = c.user_id AND c.author_name IS NULL;
-- Bloco 43: a lista de partida dos setores das Cotacoes nos escritorios que ja existem (o escritorio novo a recebe
-- pelo gatilho trg_offices_seed_quote_sectors)
INSERT INTO public.office_quote_sectors (office_id, name, position)
SELECT o.id, t.nome, t.ordem - 1
  FROM public.offices o
  CROSS JOIN unnest(ARRAY['Iluminação', 'Marmoraria', 'Marcenaria/Modulado', 'Cortina/Papel', 'Vidraçaria', 'Móvel/Adorno']) WITH ORDINALITY AS t(nome, ordem);
