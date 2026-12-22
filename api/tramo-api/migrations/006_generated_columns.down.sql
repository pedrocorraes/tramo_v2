-- Desfaz a 006: volta pergunta_norm a ser uma coluna comum (como o baseline antigo a criava), com os valores que ja tinha.
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('public.office_learned_questions') AND attname = 'pergunta_norm' AND attgenerated = 's') THEN
    ALTER TABLE public.office_learned_questions DROP COLUMN pergunta_norm;
    ALTER TABLE public.office_learned_questions ADD COLUMN pergunta_norm text;
    UPDATE public.office_learned_questions SET pergunta_norm = lower(btrim(pergunta));
    ALTER TABLE public.office_learned_questions ADD CONSTRAINT uq_office_learned_questions_template_pergunta UNIQUE (office_id, template_id, pergunta_norm);
  END IF;
END
$mig$;
