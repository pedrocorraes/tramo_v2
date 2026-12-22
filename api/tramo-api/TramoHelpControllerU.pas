unit TramoHelpControllerU;

// Central de Ajuda: "Este artigo foi util?" (Bloco 61 do v1). A pessoa grava e troca a propria resposta e le so a dela,
// pelas funcoes ajuda_responder e ajuda_minha_resposta do banco, como ela mesma (RunAsUser): o escritorio, o papel e se e
// Socio vem do banco, nunca do pedido. A tabela ajuda_respostas nao se le pela API do escritorio (sem permissao e sem
// regra); a coleta das respostas e nossa, por uma conexao de servico, fora daqui. Sem gatilho de somente leitura: com a
// licenca vencida a pessoa continua respondendo.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/help/feedback')]
  THelpFeedbackController = class(TTramoController)
  public
    // GET ?artigo=<slug> -> { util, observacao, versao_artigo, atualizado_em } ou null (ainda nao respondeu)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure Mine;

    // PUT { artigo, util, observacao?, versao? } -> { ok: true }. observacao ausente ou null = nao mexe na que ja existe;
    //   '' = apaga; o banco recusa mais de 1.000 caracteres (HINT ajuda_*)
    [MVCPath]
    [MVCHTTPMethod([httpPUT])]
    procedure Answer;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoFinanceCoreU,
  TramoPermissionsU,
  TramoQueryU,
  TramoUtilU;

const
  MAX_ARTIGO = 80; // o mesmo limite do check ajuda_respostas_artigo_check

function ArtigoValido(const AArtigo: string): Boolean;
var
  C: Char;
begin
  Result := (AArtigo <> '') and (Length(AArtigo) <= MAX_ARTIGO);
  if Result then
    for C in AArtigo do
      if not CharInSet(C, ['a'..'z', '0'..'9', '-']) then
        Exit(False);
end;

procedure THelpFeedbackController.Mine;
var
  LCaller: TTramoCaller;
  LArtigo: string;
begin
  try
    LCaller := Authenticate;
    LArtigo := Trim(Context.Request.QueryStringParam('artigo'));
    if not ArtigoValido(LArtigo) then
      raise ETramoHttp.Create(400, 'VAL-ARTIGO', Pt('Artigo inv\u00e1lido'));
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(to_jsonb(r) AS text) AS j FROM public.ajuda_minha_resposta(:a) r LIMIT 1',
      [TFwkParam.Create('a', LArtigo)]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure THelpFeedbackController.Answer;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LArtigo, LVersao, LObs, LTemObs: string;
  LUtil, LObsValue: TJSONValue;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['artigo', 'util', 'observacao', 'versao']);
    LArtigo := Trim(JsonStr(LBody, 'artigo'));
    if not ArtigoValido(LArtigo) then
      raise ETramoHttp.Create(400, 'VAL-ARTIGO', Pt('Artigo inv\u00e1lido'));
    LUtil := LBody.GetValue('util');
    if not (LUtil is TJSONBool) then
      raise ETramoHttp.Create(400, 'VAL-UTIL', Pt('Informe se o artigo foi \u00fatil (util: true ou false)'));
    LVersao := Trim(JsonStr(LBody, 'versao'));
    { observacao: ausente ou null = nao mexe (a funcao recebe NULL); texto (inclusive '') = grava ou apaga. }
    LObsValue := LBody.GetValue('observacao');
    LTemObs := 'false';
    LObs := '';
    if LObsValue is TJSONString then
    begin
      LTemObs := 'true';
      LObs := TJSONString(LObsValue).Value;
    end
    else if (LObsValue <> nil) and not (LObsValue is TJSONNull) then
      raise ETramoHttp.Create(400, 'VAL-OBS', Pt('observacao deve ser texto ou nulo'));
    { A funcao escreve as recusas para a pessoa, com o codigo no HINT (ajuda_*). }
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''ok'', true) AS text) AS j FROM (SELECT public.ajuda_responder(:a, ' +
      'CAST(:u AS boolean), CASE WHEN :t = ''true'' THEN CAST(:o AS text) END, CAST(NULLIF(:v, '''') AS text))) x',
      [TFwkParam.Create('a', LArtigo), TFwkParam.Create('u', LowerCase(LUtil.ToString)),
       TFwkParam.Create('t', LTemObs), TFwkParam.Create('o', LObs), TFwkParam.Create('v', LVersao)]));
  except
    on E: Exception do
      RenderRuleException(E);
  end;
  LBody.Free;
end;

end.
