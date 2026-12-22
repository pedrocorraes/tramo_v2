unit AdminNotifyU;

// Registros que a cobranca deixa para pessoas e para outros servicos: excecoes (o que precisa de uma pessoa), fila de
// e-mails (o TIPO e os DADOS; o texto vem do modelo do tipo, em AdminEmailU) e o historico de cada assinatura.
//
// Excecao (billing_exceptions): dedupe_key evita abrir a mesma duas vezes quando o aviso do provedor chega repetido.
// Chamadas sem ATx gravam por conexao propria (agendador, entrega de fila); com ATx entram na transacao de quem chama.

interface

uses
  System.SysUtils,
  Fwk.Database;

const
  EMAIL_MAX_ATTEMPTS = 3;

{ Abre uma excecao (ou nao faz nada se ja existe uma com a mesma ADedupeKey). Ids 0 = sem ligacao. ADetailJson: texto JSON de
  um objeto ('' = objeto vazio). Devolve true se abriu uma nova. }
function RaiseBillingException(const AKind, ADedupeKey: string; const ACustomerId, ASubscriptionId, AInvoiceId: Int64;
  const APaymentId, ADetailJson: string; const ANow: TDateTime; const ATx: IFwkTransaction = nil): Boolean;

{ Poe um e-mail na fila. ADedupeKey vazia = sempre um novo. Devolve o id (do que ja existia, se a chave repetiu). }
function QueueEmail(const ATx: IFwkTransaction; const AKind: string; const ACustomerId: Int64; const AToEmail,
  ADataJson, ADedupeKey: string; const ANow: TDateTime): Int64;

{ Linha no historico da assinatura. }
procedure AddSubscriptionEvent(const ATx: IFwkTransaction; const ASubscriptionId: Int64; const AKind, ADetailJson: string;
  const ANow: TDateTime);

{ Envia o que esta na fila de e-mail (servico de e-mail simulado). Devolve quantos foram enviados. }
function SendPendingEmails(const ANow: TDateTime): Integer;

implementation

uses
  System.JSON,
  AdminClockU,
  AdminDbU,
  AdminEmailU,
  AdminGlobalsU,
  AdminProviderU,
  AdminUtilU;

function NullableId(const AId: Int64): string;
begin
  if AId <= 0 then
    Result := ''
  else
    Result := IntToStr(AId);
end;

function RaiseBillingException(const AKind, ADedupeKey: string; const ACustomerId, ASubscriptionId, AInvoiceId: Int64;
  const APaymentId, ADetailJson: string; const ANow: TDateTime; const ATx: IFwkTransaction): Boolean;
var
  LDetail: string;
  LRows: TFwkRowSet;
begin
  LDetail := ADetailJson;
  if LDetail = '' then
    LDetail := '{}';
  LRows := GDb.Query('INSERT INTO billing_exceptions (kind, customer_id, subscription_id, invoice_id, payment_id, detail, ' +
    'dedupe_key, created_at) VALUES (:k, CAST(NULLIF(:c, '''') AS bigint), CAST(NULLIF(:s, '''') AS bigint), ' +
    'CAST(NULLIF(:i, '''') AS bigint), :p, CAST(:d AS jsonb), :dk, CAST(:n AS timestamptz)) ' +
    'ON CONFLICT (dedupe_key) DO NOTHING RETURNING id',
    [PTxt('k', AKind), PTxt('c', NullableId(ACustomerId)), PTxt('s', NullableId(ASubscriptionId)),
     PTxt('i', NullableId(AInvoiceId)), PTxt('p', APaymentId), PTxt('d', LDetail), PTxt('dk', ADedupeKey),
     PTxt('n', IsoUtcMs(ANow))], ATx);
  try
    Result := LRows.Count > 0;
  finally
    LRows.Free;
  end;
  if Result and (GLog <> nil) then
    GLog.Warn('Excecao de cobranca aberta: ' + AKind);
end;

function QueueEmail(const ATx: IFwkTransaction; const AKind: string; const ACustomerId: Int64; const AToEmail,
  ADataJson, ADedupeKey: string; const ANow: TDateTime): Int64;
var
  LRows: TFwkRowSet;
  LData, LOffice: string;
begin
  LData := ADataJson;
  if LData = '' then
    LData := '{}';
  LOffice := QueryScalar('SELECT CAST(office_id AS text) FROM customers WHERE id = CAST(:c AS bigint)',
    [PNum('c', ACustomerId)], ATx);
  Result := 0;
  LRows := GDb.Query('INSERT INTO email_outbox (kind, customer_id, office_id, to_email, data, dedupe_key, created_at) ' +
    'VALUES (:k, CAST(:c AS bigint), CAST(NULLIF(:o, '''') AS uuid), :t, CAST(:d AS jsonb), NULLIF(:dk, ''''), ' +
    'CAST(:n AS timestamptz)) ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id',
    [PTxt('k', AKind), PNum('c', ACustomerId), PTxt('o', LOffice), PTxt('t', AToEmail), PTxt('d', LData),
     PTxt('dk', ADedupeKey), PTxt('n', IsoUtcMs(ANow))], ATx);
  try
    if LRows.Count > 0 then
      Result := Int64(LRows[0]['id']);
  finally
    LRows.Free;
  end;
  if (Result = 0) and (ADedupeKey <> '') then
    Result := StrToInt64Def(QueryScalar('SELECT CAST(id AS text) FROM email_outbox WHERE dedupe_key = :dk',
      [PTxt('dk', ADedupeKey)], ATx), 0);
end;

procedure AddSubscriptionEvent(const ATx: IFwkTransaction; const ASubscriptionId: Int64; const AKind, ADetailJson: string;
  const ANow: TDateTime);
var
  LDetail: string;
begin
  LDetail := ADetailJson;
  if LDetail = '' then
    LDetail := '{}';
  GDb.Execute('INSERT INTO subscription_events (subscription_id, at, kind, detail) VALUES (CAST(:s AS bigint), ' +
    'CAST(:n AS timestamptz), :k, CAST(:d AS jsonb))',
    [PNum('s', ASubscriptionId), PTxt('n', IsoUtcMs(ANow)), PTxt('k', AKind), PTxt('d', LDetail)], ATx);
end;

function SendPendingEmails(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LId, LAttempts, LCustomerId: Int64;
  LData: TJSONValue;
  LError, LSubject, LHtml, LKind, LTo: string;
  LOk: Boolean;
begin
  Result := 0;
  LRows := GDb.Query('SELECT id, kind, to_email, CAST(data AS text) AS data, attempts, COALESCE(customer_id, 0) AS customer_id ' +
    'FROM email_outbox WHERE status = ''pending'' ORDER BY id LIMIT 100', nil);
  try
    for LRow in LRows do
    begin
      LId := Int64(LRow['id']);
      LAttempts := Int64(LRow['attempts']) + 1;
      LCustomerId := Int64(LRow['customer_id']);
      LKind := VarText(LRow['kind']);
      LTo := VarText(LRow['to_email']);
      LData := TJSONObject.ParseJSONValue(VarText(LRow['data']));
      LError := '';
      LOk := True;
      LSubject := '';
      LHtml := '';
      try
        try
          { o texto vem do modelo do tipo (editavel no painel); sem modelo, nao ha o que enviar }
          if not RenderEmail(LKind, TJSONObject(LData), LCustomerId, False, '', '', LSubject, LHtml) then
            raise EProviderError.Create('Sem modelo de e-mail para o tipo ' + LKind + '.');
          Mailer.Send(LKind, LTo, LSubject, LHtml);
        except
          on E: EProviderError do
          begin
            LOk := False;
            LError := Copy(E.Message, 1, 300);
          end;
        end;
      finally
        LData.Free;
      end;
      if LOk then
      begin
        GDb.Execute('UPDATE email_outbox SET status = ''sent'', attempts = CAST(:a AS integer), last_error = '''', ' +
          'sent_at = CAST(:n AS timestamptz), subject = :s, html = :h WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PTxt('n', IsoUtcMs(ANow)), PTxt('s', LSubject), PTxt('h', LHtml), PNum('i', LId)]);
        Inc(Result);
      end
      else if LAttempts >= EMAIL_MAX_ATTEMPTS then
        GDb.Execute('UPDATE email_outbox SET status = ''failed'', attempts = CAST(:a AS integer), last_error = :e ' +
          'WHERE id = CAST(:i AS bigint)', [PNum('a', LAttempts), PTxt('e', LError), PNum('i', LId)])
      else
        GDb.Execute('UPDATE email_outbox SET attempts = CAST(:a AS integer), last_error = :e WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PTxt('e', LError), PNum('i', LId)]);
    end;
  finally
    LRows.Free;
  end;
end;


end.
