-- 006_generated_columns: a coluna office_learned_questions.pergunta_norm e GERADA no Supabase e o baseline a criou como coluna comum.
--
--  No Supabase:  pergunta_norm text GENERATED ALWAYS AS (lower(btrim(pergunta))) STORED
--  No baseline:  pergunta_norm text   (nada a preenche)
--
--  Por que passou: o export do schema (information_schema.columns) nao trazia is_generated / generation_expression, e a prova de
--  equivalencia compara o que o export traz. Consequencia no banco novo: pergunta_norm ficava NULL, a constraint UNIQUE
--  (office_id, template_id, pergunta_norm) nunca acusava conflito (NULL nunca e igual a NULL) e a mesma pergunta aprendida entrava
--  repetida, em vez de somar o uso (record_learned_questions faz ON CONFLICT nessa constraint). Achado pelos testes da fatia 2.5.
--
--  Conferido no script do Pedro (tramo_migracao_script_273.sql, gerado do catalogo vivo COM attgenerated e attidentity): esta e a
--  UNICA coluna gerada do schema public, e nao ha coluna de identidade. O export e o gerador do baseline agora trazem a geracao
--  (parte3_schema.sql e generate-baseline.cjs); um volume criado do baseline regenerado ja nasce certo e esta migration nao faz nada.
--
-- Idempotente: se a coluna ja e gerada, nao faz nada. Soltar a coluna leva junto a constraint UNIQUE que a usa (e recriada igual);
-- como a coluna nova e gerada, as linhas que ja existem saem com o valor certo.

DO $mig$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('public.office_learned_questions') AND attname = 'pergunta_norm' AND attgenerated = 's') THEN
    ALTER TABLE public.office_learned_questions DROP COLUMN pergunta_norm;
    ALTER TABLE public.office_learned_questions ADD COLUMN pergunta_norm text GENERATED ALWAYS AS (lower(btrim(pergunta))) STORED;
    ALTER TABLE public.office_learned_questions ADD CONSTRAINT uq_office_learned_questions_template_pergunta UNIQUE (office_id, template_id, pergunta_norm);
  END IF;
END
$mig$;
