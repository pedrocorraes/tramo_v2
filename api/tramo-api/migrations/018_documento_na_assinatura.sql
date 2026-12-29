-- 018: o CPF ou CNPJ do escritorio, gravado na hora de assinar (29/12/2026).
--
-- A tela da assinatura pergunta o documento quando ele falta. Quem assina costuma ser justamente quem esta com o teste
-- vencido, ou seja, com o escritorio em somente leitura: a trava (guard_somente_leitura) recusa a gravacao feita como a
-- pessoa. Por isso ela e feita por esta funcao, sem pessoa logada, so com esta coluna e so para o Titular ativo do proprio
-- escritorio (conferido aqui dentro tambem). A API confere os digitos antes.

CREATE OR REPLACE FUNCTION app.set_office_document(p_person uuid, p_office uuid, p_document text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_document IS NULL OR p_document ~ '[^0-9]' OR length(p_document) NOT IN (11, 14) THEN
    RAISE EXCEPTION 'documento fora do formato' USING ERRCODE = '22023';
  END IF;
  UPDATE public.offices o SET cnpj = p_document
   WHERE o.id = p_office
     AND EXISTS (SELECT 1 FROM public.profiles p
                  WHERE p.id = p_person AND p.office_id = o.id AND p.role = 'owner' AND p.is_active IS NOT FALSE);
  RETURN FOUND;
END
$function$;

REVOKE ALL ON FUNCTION app.set_office_document(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.set_office_document(uuid, uuid, text) TO tramo_app;
