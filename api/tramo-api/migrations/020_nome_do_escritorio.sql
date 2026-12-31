-- tramo-api 020: o cadastro pode informar o nome do escritorio (opcional). Sem ele, vale o "Escritório de <primeiro nome>"
-- do handle_new_user. Gatilho a parte, que roda depois daquele (ordem pelo nome) e so renomeia o escritorio que acabou de
-- nascer nesta transacao: quem entra por convite nao muda o nome de ninguem. Desfaz: 020_nome_do_escritorio.down.sql.

CREATE OR REPLACE FUNCTION public.name_new_office()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office text;
BEGIN
  v_office := left(btrim(COALESCE(new.raw_user_meta_data->>'office_name', '')), 200);
  IF v_office <> '' THEN
    UPDATE public.offices o SET name = v_office
      FROM public.profiles p
     WHERE p.id = new.id AND p.role = 'owner' AND o.id = p.office_id AND o.created_at = now();
  END IF;
  RETURN new;
END;
$function$;

CREATE TRIGGER zz_name_new_office AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.name_new_office();
