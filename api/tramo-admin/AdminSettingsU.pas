unit AdminSettingsU;

// Configuracoes de cobranca que o administrador ajusta sem programar (tabela settings, valor em jsonb). Cada chave tem
// tipo, valor padrao e limites aqui; o que nao foi gravado vale o padrao. Aviso minimo de 15 dias e o piso dos Termos de
// Uso: nao se configura abaixo disso.

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

const
  LEGAL_MIN_NOTICE_DAYS = 15;

type
  TSettingKind = (skInt, skBool, skIntList);

  TSettingDef = record
    Key: string;
    Kind: TSettingKind;
    DefaultInt: Int64;        { skInt e skBool (0/1); skIntList parte da lista vazia }
    MinValue: Int64;
    MaxValue: Int64;
    UnitName: string;
    LabelText: string;
    Description: string;
  end;

function SettingDefs: TArray<TSettingDef>;

{ GET /settings: um objeto por chave, com valor, padrao, limites e quem mudou por ultimo. Quem chama libera. }
function SettingsToJson(const ATx: IFwkTransaction): TJSONArray;

{ Valor de uma chave (o gravado ou o padrao). }
function SettingInt(const AKey: string; const ATx: IFwkTransaction = nil): Int64;
function SettingBool(const AKey: string; const ATx: IFwkTransaction = nil): Boolean;
function SettingIntList(const AKey: string; const ATx: IFwkTransaction = nil): TArray<Integer>;

{ As formas de pagamento oferecidas a quem contrata (card, pix, boleto), na ordem em que aparecem. Quem ja assina com uma
  forma desligada depois continua com ela. }
function EnabledPaymentMethods(const ATx: IFwkTransaction = nil): TArray<string>;
function PaymentMethodEnabled(const AMethod: string; const ATx: IFwkTransaction = nil): Boolean;

{ PATCH /settings: valida e grava as chaves do corpo (null volta ao padrao). Levanta EAdminHttp 422 se algo nao servir;
  nada e gravado nesse caso. Devolve um objeto com chave -> (de, para) do que mudou (auditoria). Quem chama libera. }
function ApplySettingsPatch(const ATx: IFwkTransaction; const AUser: string; const ABody: TJSONObject): TJSONObject;

implementation

uses
  System.Variants,
  System.Generics.Collections,
  AdminGlobalsU,
  AdminDbU,
  AdminUtilU;

var
  GDefs: TArray<TSettingDef>;

procedure AddDef(const AKey: string; const AKind: TSettingKind; const ADefault, AMin, AMax: Int64;
  const AUnit, ALabel, ADescription: string);
var
  LDef: TSettingDef;
begin
  LDef.Key := AKey;
  LDef.Kind := AKind;
  LDef.DefaultInt := ADefault;
  LDef.MinValue := AMin;
  LDef.MaxValue := AMax;
  LDef.UnitName := AUnit;
  LDef.LabelText := ALabel;
  LDef.Description := ADescription;
  SetLength(GDefs, Length(GDefs) + 1);
  GDefs[High(GDefs)] := LDef;
end;

function SettingDefs: TArray<TSettingDef>;
begin
  if Length(GDefs) = 0 then
  begin
    AddDef('notice_days_default', skInt, 30, LEGAL_MIN_NOTICE_DAYS, 365, 'dias',
      Pt('Aviso padr'#$00E3'o de reajuste'),
      Pt('Dias de aviso antes de uma mudan'#$00E7'a que prejudica quem j'#$00E1' assina (pre'#$00E7'o maior, fun'#$00E7''#$00E3'o ou limite a menos). ' +
        'O m'#$00ED'nimo dos Termos de Uso '#$00E9' 15. Cada publica'#$00E7''#$00E3'o pode usar outro valor.'));
    AddDef('reminder_days', skIntList, 0, 1, 365, 'dias',
      Pt('Lembretes antes da mudan'#$00E7'a'),
      Pt('Quantos dias antes da data em que a mudan'#$00E7'a passa a valer o cliente recebe um lembrete (ex.: 90 e 30). ' +
        'Vazio = s'#$00F3' o aviso da publica'#$00E7''#$00E3'o. At'#$00E9' 6 datas.'));
    AddDef('keep_existing_default', skBool, 0, 0, 1, '',
      Pt('Manter quem j'#$00E1' assina (padr'#$00E3'o)'),
      Pt('Valor inicial da escolha ao publicar uma vers'#$00E3'o nova: ligado = quem j'#$00E1' assina continua na vers'#$00E3'o antiga; ' +
        'desligado = chega '#$00E0' vers'#$00E3'o nova na renova'#$00E7''#$00E3'o, depois do aviso.'));
    AddDef('late_fee_bps', skInt, 200, 0, 1000, 'bps',
      Pt('Multa por atraso'),
      Pt('Em cent'#$00E9'simos de por cento: 200 = 2%. Cobrada uma vez sobre o valor em atraso. O C'#$00F3'digo de Defesa do Consumidor ' +
        'limita a multa a 2% nas rela'#$00E7''#$00F5'es de consumo.'));
    AddDef('late_interest_monthly_bps', skInt, 100, 0, 500, 'bps',
      Pt('Juros de mora ao m'#$00EA's'),
      Pt('Em cent'#$00E9'simos de por cento ao m'#$00EA's: 100 = 1% ao m'#$00EA's, proporcional aos dias de atraso (m'#$00EA's de 30 dias).'));
    AddDef('annual_cancel_fee_bps', skInt, 2000, 0, 5000, 'bps',
      Pt('Multa de cancelamento do plano anual'),
      Pt('Em cent'#$00E9'simos de por cento, sobre o saldo dos meses n'#$00E3'o iniciados: 2000 = 20%.'));
    AddDef('first_purchase_refund_days', skInt, 7, 0, 30, 'dias',
      Pt('Desist'#$00EA'ncia na primeira compra'),
      Pt('Dias, a partir da primeira contrata'#$00E7''#$00E3'o, em que o cliente desiste e recebe tudo de volta, sem multa.'));
    AddDef('renewal_charge_days_before', skInt, 10, 0, 60, 'dias',
      Pt('Cobran'#$00E7'a antes da renova'#$00E7''#$00E3'o'),
      Pt('Quantos dias antes do vencimento a cobran'#$00E7'a da renova'#$00E7''#$00E3'o '#$00E9' gerada (Pix, boleto e anual parcelado).'));
    AddDef('prorata_min_cents', skInt, 0, 0, 1000000, 'centavos',
      Pt('Valor m'#$00ED'nimo da cobran'#$00E7'a proporcional'),
      Pt('Cobran'#$00E7'a proporcional (troca de plano no meio do ciclo) abaixo deste valor n'#$00E3'o '#$00E9' feita. 0 = cobra qualquer valor.'));
    AddDef('checkout_expire_days', skInt, 3, 1, 30, 'dias',
      Pt('Validade do link da primeira cobran'#$00E7'a'),
      Pt('Quantos dias o link de pagamento da primeira cobran'#$00E7'a (Pix, boleto, cart'#$00E3'o) vale. Passado o prazo sem pagar, a contrata'#$00E7''#$00E3'o ' +
        'pendente '#$00E9' cancelada e o cliente contrata de novo.'));
    AddDef('rescission_days_late', skInt, 30, 8, 120, 'dias',
      Pt('Atraso at'#$00E9' o aviso formal de rescis'#$00E3'o'),
      Pt('Dias de atraso para a assinatura ser suspensa e sair o aviso formal de rescis'#$00E3'o (Termos 6.2). Os 7 primeiros dias ' +
        'de atraso o Tramo mant'#$00E9'm tudo funcionando, com aviso; no 8'#$00BA' vira somente leitura (regra do Tramo).'));
    AddDef('export_days', skInt, 30, 0, 120, 'dias',
      Pt('Prazo para exportar os dados'),
      Pt('Dias, depois do aviso formal de rescis'#$00E3'o, que o cliente tem para exportar os dados antes de a assinatura ser encerrada. ' +
        'Pagar nesse prazo devolve o acesso como estava.'));
    AddDef('tax_cancel_window_days', skInt, 30, 0, 365, 'dias',
      Pt('Prazo para cancelar a nota fiscal'),
      Pt('Dias, desde a emiss'#$00E3'o, em que um estorno ainda pede o cancelamento da nota ao munic'#$00ED'pio. Depois disso, ' +
        'o caso vai para revis'#$00E3'o manual. Confirmar com o contador.'));
    AddDef('pay_card', skBool, 1, 0, 1, '',
      Pt('Cart'#$00E3'o de cr'#$00E9'dito'),
      Pt('Oferecer cart'#$00E3'o na contrata'#$00E7''#$00E3'o e nas renova'#$00E7''#$00F5'es. S'#$00F3' no cart'#$00E3'o o anual pode ser parcelado.'));
    AddDef('pay_pix', skBool, 1, 0, 1, '',
      Pt('Pix'),
      Pt('Oferecer Pix na contrata'#$00E7''#$00E3'o e nas renova'#$00E7''#$00F5'es.'));
    AddDef('pay_boleto', skBool, 0, 0, 1, '',
      Pt('Boleto'),
      Pt('Oferecer boleto na contrata'#$00E7''#$00E3'o e nas renova'#$00E7''#$00F5'es.'));
    AddDef('tax_auto_issue', skBool, 0, 0, 1, '',
      Pt('Criar a nota fiscal sozinha'),
      Pt('Ligado: cada pagamento confirmado vira nota no Bling em at'#$00E9' um minuto. Desligado: a nota fica aguardando em Notas fiscais ' +
        'at'#$00E9' voc'#$00EA' mandar emitir, ou informar que emitiu direto no Bling.'));
    AddDef('reconcile_hours', skInt, 1, 1, 24, 'horas',
      Pt('Conferir pagamentos no Mercado Pago'),
      Pt('De quantas em quantas horas o sistema pergunta ao Mercado Pago pelas cobran'#$00E7'as em aberto, para achar um pagamento cujo ' +
        'aviso n'#$00E3'o chegou. 1 = de hora em hora; 24 = uma vez por dia. O aviso do Mercado Pago continua valendo na hora.'));
  end;
  Result := GDefs;
end;

const
  PAYMENT_METHODS: array [0 .. 2] of string = ('card', 'pix', 'boleto');

function EnabledPaymentMethods(const ATx: IFwkTransaction): TArray<string>;
var
  LMethod: string;
begin
  Result := [];
  for LMethod in PAYMENT_METHODS do
    if SettingBool('pay_' + LMethod, ATx) then
      Result := Result + [LMethod];
end;

function PaymentMethodEnabled(const AMethod: string; const ATx: IFwkTransaction): Boolean;
var
  LMethod: string;
begin
  for LMethod in EnabledPaymentMethods(ATx) do
    if LMethod = AMethod then
      Exit(True);
  Result := False;
end;

function FindDef(const AKey: string; out ADef: TSettingDef): Boolean;
var
  LDef: TSettingDef;
begin
  for LDef in SettingDefs do
    if LDef.Key = AKey then
    begin
      ADef := LDef;
      Exit(True);
    end;
  Result := False;
end;

{ chave -> (texto JSON, atualizado em, atualizado por) }
type
  TStoredSetting = record
    Json: string;
    UpdatedAt: string;
    UpdatedBy: string;
  end;

function LoadStored(const ATx: IFwkTransaction): TDictionary<string, TStoredSetting>;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LItem: TStoredSetting;
begin
  Result := TDictionary<string, TStoredSetting>.Create;
  LRows := GDb.Query('SELECT key, CAST(value AS text) AS v, ' + SqlIso('updated_at') + ' AS upd_at, updated_by FROM settings',
    nil, ATx);
  try
    for LRow in LRows do
    begin
      LItem.Json := VarText(LRow['v']);
      LItem.UpdatedAt := VarText(LRow['upd_at']);
      LItem.UpdatedBy := VarText(LRow['updated_by']);
      Result.AddOrSetValue(VarText(LRow['key']), LItem);
    end;
  finally
    LRows.Free;
  end;
end;

function DefaultValueJson(const ADef: TSettingDef): TJSONValue;
begin
  case ADef.Kind of
    skInt: Result := TJSONNumber.Create(ADef.DefaultInt);
    skBool: Result := TJSONBool.Create(ADef.DefaultInt <> 0);
  else
    Result := TJSONArray.Create;
  end;
end;

function SettingsToJson(const ATx: IFwkTransaction): TJSONArray;
var
  LStored: TDictionary<string, TStoredSetting>;
  LDef: TSettingDef;
  LItem: TJSONObject;
  LSaved: TStoredSetting;
  LValue: TJSONValue;
  LKind: string;
begin
  Result := TJSONArray.Create;
  LStored := LoadStored(ATx);
  try
    for LDef in SettingDefs do
    begin
      LItem := TJSONObject.Create;
      Result.AddElement(LItem);
      LItem.AddPair('key', LDef.Key);
      LItem.AddPair('label', LDef.LabelText);
      LItem.AddPair('description', LDef.Description);
      case LDef.Kind of
        skInt: LKind := 'integer';
        skBool: LKind := 'boolean';
      else
        LKind := 'integer_list';
      end;
      LItem.AddPair('type', LKind);
      LItem.AddPair('unit', LDef.UnitName);
      if LDef.Kind <> skBool then
      begin
        LItem.AddPair('min', TJSONNumber.Create(LDef.MinValue));
        LItem.AddPair('max', TJSONNumber.Create(LDef.MaxValue));
      end;
      LItem.AddPair('default', DefaultValueJson(LDef));
      if LStored.TryGetValue(LDef.Key, LSaved) then
      begin
        LValue := TJSONObject.ParseJSONValue(LSaved.Json);
        if LValue = nil then
          LValue := DefaultValueJson(LDef);
        LItem.AddPair('value', LValue);
        LItem.AddPair('is_default', TJSONBool.Create(False));
        LItem.AddPair('updated_at', LSaved.UpdatedAt);
        LItem.AddPair('updated_by', LSaved.UpdatedBy);
      end
      else
      begin
        LItem.AddPair('value', DefaultValueJson(LDef));
        LItem.AddPair('is_default', TJSONBool.Create(True));
        LItem.AddPair('updated_at', TJSONNull.Create);
        LItem.AddPair('updated_by', TJSONNull.Create);
      end;
    end;
  finally
    LStored.Free;
  end;
end;

function StoredJson(const AKey: string; const ATx: IFwkTransaction): string;
begin
  Result := QueryScalar('SELECT CAST(value AS text) AS v FROM settings WHERE key = :k', [TFwkParam.Create('k', AKey)], ATx);
end;

function SettingInt(const AKey: string; const ATx: IFwkTransaction): Int64;
var
  LDef: TSettingDef;
  LText: string;
begin
  if not FindDef(AKey, LDef) then
    raise Exception.Create('Configuracao desconhecida: ' + AKey);
  Result := LDef.DefaultInt;
  LText := StoredJson(AKey, ATx);
  if LText <> '' then
    Result := StrToInt64Def(LText, LDef.DefaultInt);
end;

function SettingBool(const AKey: string; const ATx: IFwkTransaction): Boolean;
var
  LDef: TSettingDef;
  LText: string;
begin
  if not FindDef(AKey, LDef) then
    raise Exception.Create('Configuracao desconhecida: ' + AKey);
  Result := LDef.DefaultInt <> 0;
  LText := StoredJson(AKey, ATx);
  if LText <> '' then
    Result := SameText(LText, 'true');
end;

function SettingIntList(const AKey: string; const ATx: IFwkTransaction): TArray<Integer>;
var
  LText: string;
  LValue: TJSONValue;
  LItem: TJSONValue;
  LInt: Int64;
begin
  SetLength(Result, 0);
  LText := StoredJson(AKey, ATx);
  if LText = '' then
    Exit;
  LValue := TJSONObject.ParseJSONValue(LText);
  try
    if LValue is TJSONArray then
      for LItem in TJSONArray(LValue) do
        if JIntOf(LItem, LInt) then
        begin
          SetLength(Result, Length(Result) + 1);
          Result[High(Result)] := Integer(LInt);
        end;
  finally
    LValue.Free;
  end;
end;

procedure BadSetting(const AKey, AMessage: string);
begin
  raise EAdminHttp.Create(422, 'VAL-CONFIG', AKey + ': ' + AMessage);
end;

{ Valida o valor do corpo e devolve o texto JSON que vai para o banco. }
function ValidateValue(const ADef: TSettingDef; const AVal: TJSONValue): string;
var
  LInt, LItemInt: Int64;
  LArr: TJSONArray;
  LItem: TJSONValue;
  LSeen: TList<Int64>;
  LParts: TArray<Int64>;
  I, J: Integer;
  LTmp: Int64;
begin
  case ADef.Kind of
    skInt:
      begin
        if not JIntOf(AVal, LInt) then
          BadSetting(ADef.Key, Pt('precisa ser um n'#$00FA'mero inteiro.'));
        if (LInt < ADef.MinValue) or (LInt > ADef.MaxValue) then
          BadSetting(ADef.Key, Format(Pt('precisa estar entre %d e %d.'), [ADef.MinValue, ADef.MaxValue]));
        Result := IntToStr(LInt);
      end;
    skBool:
      begin
        if not (AVal is TJSONBool) then
          BadSetting(ADef.Key, Pt('precisa ser verdadeiro ou falso.'));
        if TJSONBool(AVal).AsBoolean then
          Result := 'true'
        else
          Result := 'false';
      end;
  else
    begin
      if not (AVal is TJSONArray) then
        BadSetting(ADef.Key, Pt('precisa ser uma lista de n'#$00FA'meros inteiros.'));
      LArr := TJSONArray(AVal);
      if LArr.Count > 6 then
        BadSetting(ADef.Key, Pt('aceita no m'#$00E1'ximo 6 datas.'));
      LSeen := TList<Int64>.Create;
      try
        for LItem in LArr do
        begin
          if not JIntOf(LItem, LItemInt) then
            BadSetting(ADef.Key, Pt('precisa ser uma lista de n'#$00FA'meros inteiros.'));
          if (LItemInt < ADef.MinValue) or (LItemInt > ADef.MaxValue) then
            BadSetting(ADef.Key, Format(Pt('cada valor precisa estar entre %d e %d.'), [ADef.MinValue, ADef.MaxValue]));
          if LSeen.Contains(LItemInt) then
            BadSetting(ADef.Key, Pt('tem valor repetido.'));
          LSeen.Add(LItemInt);
        end;
        LParts := LSeen.ToArray;
      finally
        LSeen.Free;
      end;
      { do mais distante para o mais perto }
      for I := 0 to High(LParts) - 1 do
        for J := I + 1 to High(LParts) do
          if LParts[J] > LParts[I] then
          begin
            LTmp := LParts[I];
            LParts[I] := LParts[J];
            LParts[J] := LTmp;
          end;
      Result := '[';
      for I := 0 to High(LParts) do
      begin
        if I > 0 then
          Result := Result + ',';
        Result := Result + IntToStr(LParts[I]);
      end;
      Result := Result + ']';
    end;
  end;
end;

function ApplySettingsPatch(const ATx: IFwkTransaction; const AUser: string; const ABody: TJSONObject): TJSONObject;
var
  LPair: TJSONPair;
  LDef: TSettingDef;
  LNewText, LOldText: string;
  LChange: TJSONObject;
  LOldVal, LNewVal: TJSONValue;
  LPlan: TList<TPair<string, string>>;
  LStep: TPair<string, string>;
begin
  Result := TJSONObject.Create;
  LPlan := TList<TPair<string, string>>.Create;
  try
    if ABody.Count = 0 then
      raise EAdminHttp.Create(422, 'VAL-CONFIG', Pt('Envie ao menos uma configura'#$00E7''#$00E3'o.'));
    { primeiro valida tudo; so depois grava }
    for LPair in ABody do
    begin
      if not FindDef(LPair.JsonString.Value, LDef) then
        raise EAdminHttp.Create(422, 'VAL-CONFIG', Pt('Configura'#$00E7''#$00E3'o desconhecida: ') + Copy(LPair.JsonString.Value, 1, 60));
      if LPair.JsonValue is TJSONNull then
        LNewText := ''
      else
        LNewText := ValidateValue(LDef, LPair.JsonValue);
      LPlan.Add(TPair<string, string>.Create(LDef.Key, LNewText));
    end;
    for LStep in LPlan do
    begin
      LOldText := StoredJson(LStep.Key, ATx);
      if LStep.Value = '' then
      begin
        GDb.Execute('DELETE FROM settings WHERE key = :k', [TFwkParam.Create('k', LStep.Key)], ATx);
        LNewVal := nil;
      end
      else
      begin
        GDb.Execute('INSERT INTO settings (key, value, updated_by) VALUES (:k, CAST(:v AS jsonb), :u) ' +
          'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by',
          [TFwkParam.Create('k', LStep.Key), TFwkParam.Create('v', LStep.Value), TFwkParam.Create('u', AUser)], ATx);
        LNewVal := TJSONObject.ParseJSONValue(LStep.Value);
      end;
      LChange := TJSONObject.Create;
      Result.AddPair(LStep.Key, LChange);
      if LOldText = '' then
        LOldVal := nil
      else
        LOldVal := TJSONObject.ParseJSONValue(LOldText);
      if LOldVal = nil then
        LChange.AddPair('from', 'default')
      else
        LChange.AddPair('from', LOldVal);
      if LNewVal = nil then
        LChange.AddPair('to', 'default')
      else
        LChange.AddPair('to', LNewVal);
    end;
    if Length(EnabledPaymentMethods(ATx)) = 0 then
      raise EAdminHttp.Create(422, 'VAL-CONFIG', Pt('Deixe ao menos uma forma de pagamento ligada: sem nenhuma, ningu'#$00E9'm consegue contratar.'));
  except
    Result.Free;
    LPlan.Free;
    raise;
  end;
  LPlan.Free;
end;

end.
