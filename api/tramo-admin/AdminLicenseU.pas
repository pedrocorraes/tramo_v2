unit AdminLicenseU;

// A licenca que o Tramo recebe: a "foto" da assinatura (plano, versao, recursos, limites ja somados com os pacotes e a
// validade) e a fila de eventos (license_outbox) que leva essa foto ao Tramo.
//
// Contrato v1 (C:\GitdigitallTI\tramo\tramo_contrato_licencas.md) com os pontos novos do PLANO-TECNICO secao 3:
//   - todo evento leva a licenca COMPLETA e atual, nunca so o que mudou; event_id unico; occurred_at para o Tramo descartar
//     o que for mais antigo que o ultimo aplicado;
//   - o evento e gravado na MESMA transacao da mudanca (se a mudanca desfaz, o evento tambem);
//   - license.canceled so no fim do periodo pago; valid_until = fim do ultimo periodo pago;
//   - a licenca ganha plan_name, plan_version e resources; limite "sem limite" vai como null.
// Catalogo: o evento catalog.published leva ao Tramo os planos que tem versao publicada (nome, ordem, se esta a venda, precos, funcoes e
// limites) e qual e o plano do teste gratis. E sempre o catalogo INTEIRO (o Tramo troca os planos que vem nele); nasce na mesma
// transacao da publicacao ou da mudanca do plano e vai pela mesma fila (license_outbox, sem escritorio).
// Entrega: POST assinado (X-App-Key, X-Timestamp, X-Signature = HMAC-SHA256(segredo, timestamp + "." + corpo)). 2xx entrega;
// 400/401/404/409/422 nao se repete (e abre uma excecao); 429, 5xx, rede e tempo esgotado repetem em 1 min, 5 min, 30 min,
// 2 h e 6 h (depois, a cada 6 h) por ate 72 horas.

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

const
  LICENSE_RETRY_LIMIT_HOURS = 72;

type
  TOutboxStats = record
    Delivered: Integer;
    Retry: Integer;
    Failed: Integer;
    Skipped: Integer;   { sem URL configurada: fica na fila }
  end;

{ A licenca da assinatura (objeto "license" do contrato). nil se a assinatura ainda nao foi paga (pending). Quem chama libera. }
function BuildLicense(const ATx: IFwkTransaction; const ASubscriptionId: Int64): TJSONObject;

{ Grava um evento de licenca na fila, na transacao de quem chama. Nao faz nada se a assinatura ainda for pending. }
procedure QueueLicenseEvent(const ATx: IFwkTransaction; const ASubscriptionId: Int64; const AEventType: string;
  const ANow: TDateTime);

// O catalogo atual no formato do evento: objeto com trial_plan e plans (cada plano: code, name, sort, on_sale, version,
// published_at, prices e resources). So entram planos (nao pacotes) com versao publicada. nil se nao ha nenhum. Quem chama libera.
function BuildCatalog(const ATx: IFwkTransaction): TJSONObject;

{ Grava um evento catalog.published na fila, na transacao de quem chama. Nao grava se nao ha plano publicado nem (sem AForce) se o
  catalogo for igual ao do ultimo evento. Devolve o event_id gravado ou '' se nao gravou. }
function QueueCatalogEvent(const ATx: IFwkTransaction; const ANow: TDateTime; const AForce: Boolean): string;

{ Entrega o que esta na hora (next_attempt_at <= ANow). Chamada de rede fora de transacao. }
function DeliverLicenseOutbox(const ANow: TDateTime): TOutboxStats;

implementation

uses
  System.Classes,
  System.DateUtils,
  System.Net.HttpClient,
  System.Net.URLClient,
  System.Generics.Collections,
  AdminCatalogU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminNotifyU,
  AdminUtilU;

function BrtMidnightIso(const AColumn: string): string;
begin
  Result := SqlIso('(CAST(' + AColumn + ' AS timestamp) AT TIME ZONE ''America/Sao_Paulo'')');
end;

function BuildLicense(const ATx: IFwkTransaction; const ASubscriptionId: Int64): TJSONObject;
var
  LRow: TFwkRow;
  LItems: TFwkRowSet;
  LItem: TFwkRow;
  LPlan, LPack: TSnap;
  LMeta: TList<TResMeta>;
  LRes: TResMeta;
  LFeatures, LLimits, LLim, LExtras, LRoot: TJSONObject;
  LStatus, LCycle: string;
  LTotal, LQty, LPackVal: Int64;
  LUnlimited: Boolean;
  LUserPacks, LStoragePacks: Int64;
  LUsers, LStorage: TJSONValue;
  LCancels: Boolean;
begin
  Result := nil;
  if not GDb.QueryOne(
    'SELECT s.status, s.cycle, s.plan_version_id, s.cancel_at_period_end, p.code AS pcode, p.name AS pname, v.number AS vnum, ' +
    'CAST(s.id AS text) AS sid, ' + BrtMidnightIso('s.period_start') + ' AS vfrom, ' + BrtMidnightIso('s.period_end') +
    ' AS vuntil, ' + SqlIso('c.trial_ends_at') + ' AS trial ' +
    'FROM subscriptions s JOIN customers c ON c.id = s.customer_id JOIN plans p ON p.id = s.plan_id ' +
    'JOIN plan_versions v ON v.id = s.plan_version_id WHERE s.id = CAST(:s AS bigint)',
    [PNum('s', ASubscriptionId)], LRow, ATx) then
    Exit;
  LPlan := nil;
  LMeta := nil;
  try
    LStatus := VarText(LRow['status']);
    if LStatus = 'pending' then
      Exit;
    LCycle := VarText(LRow['cycle']);
    LCancels := Boolean(LRow['cancel_at_period_end']);
    LPlan := LoadSnapById(ATx, Int64(LRow['plan_version_id']));
    LMeta := LoadMeta(ATx);

    LFeatures := TJSONObject.Create;
    LLimits := TJSONObject.Create;
    LExtras := TJSONObject.Create;
    LUserPacks := 0;
    LStoragePacks := 0;
    LItems := GDb.Query('SELECT pack_version_id, quantity FROM subscription_items WHERE subscription_id = CAST(:s AS bigint) ' +
      'ORDER BY id', [PNum('s', ASubscriptionId)], ATx);
    try
      for LRes in LMeta do
      begin
        if LRes.Kind = 'feature' then
        begin
          LFeatures.AddPair(LRes.Key, TJSONBool.Create(LPlan.FeatureOn(LRes.Key)));
          Continue;
        end;
        { limite: o do plano mais o que cada pacote soma (quantidade x valor). Sem limite no plano continua sem limite. }
        LUnlimited := LPlan.IsDefined(LRes.Key) and (LPlan.LimitNum(LRes.Key) = High(Int64));
        LTotal := 0;
        if (not LUnlimited) and LPlan.IsDefined(LRes.Key) then
          LTotal := LPlan.LimitNum(LRes.Key);
        if not LUnlimited then
          for LItem in LItems do
          begin
            LQty := Int64(LItem['quantity']);
            LPack := LoadSnapById(ATx, Int64(LItem['pack_version_id']));
            try
              LPackVal := 0;
              if LPack.IsDefined(LRes.Key) and (LPack.LimitNum(LRes.Key) <> High(Int64)) then
                LPackVal := LPack.LimitNum(LRes.Key);
              LTotal := LTotal + LPackVal * LQty;
            finally
              LPack.Free;
            end;
          end;
        if LUnlimited then
          LLimits.AddPair(LRes.Key, TJSONNull.Create)
        else
          LLimits.AddPair(LRes.Key, TJSONNumber.Create(LTotal));
      end;
      { pacotes por tipo, so para a tela mostrar "plano Pro + 1 pacote" }
      for LItem in LItems do
      begin
        LQty := Int64(LItem['quantity']);
        LPack := LoadSnapById(ATx, Int64(LItem['pack_version_id']));
        try
          if LPack.IsDefined('max_users') and (LPack.LimitNum('max_users') > 0) then
            Inc(LUserPacks, LQty);
          if LPack.IsDefined('storage_gb') and (LPack.LimitNum('storage_gb') > 0) then
            Inc(LStoragePacks, LQty);
        finally
          LPack.Free;
        end;
      end;
    finally
      LItems.Free;
    end;
    LExtras.AddPair('user_packs', TJSONNumber.Create(LUserPacks));
    LExtras.AddPair('storage_packs', TJSONNumber.Create(LStoragePacks));

    LLim := TJSONObject.Create;
    if LLimits.GetValue('max_users') is TJSONNumber then
      LUsers := LLimits.GetValue('max_users').Clone as TJSONValue
    else
      LUsers := TJSONNull.Create;
    if LLimits.GetValue('storage_gb') is TJSONNumber then
      LStorage := LLimits.GetValue('storage_gb').Clone as TJSONValue
    else
      LStorage := TJSONNull.Create;
    LLim.AddPair('users_total', LUsers);
    LLim.AddPair('storage_gb_total', LStorage);

    LRoot := TJSONObject.Create;
    LRoot.AddPair('license_id', 'LIC-' + Format('%.6d', [StrToInt64(VarText(LRow['sid']))]));
    LRoot.AddPair('plan', VarText(LRow['pcode']));
    LRoot.AddPair('plan_name', VarText(LRow['pname']));
    LRoot.AddPair('plan_version', TJSONNumber.Create(Integer(LRow['vnum'])));
    LRoot.AddPair('status', LStatus);
    if LCycle = 'annual' then
      LRoot.AddPair('billing_cycle', 'yearly')
    else
      LRoot.AddPair('billing_cycle', 'monthly');
    LRoot.AddPair('valid_from', VarText(LRow['vfrom']));
    LRoot.AddPair('valid_until', VarText(LRow['vuntil']));
    if VarText(LRow['trial']) = '' then
      LRoot.AddPair('trial_ends_at', TJSONNull.Create)
    else
      LRoot.AddPair('trial_ends_at', VarText(LRow['trial']));
    if LCancels then
      LRoot.AddPair('cancels_at', VarText(LRow['vuntil']))
    else
      LRoot.AddPair('cancels_at', TJSONNull.Create);
    LRoot.AddPair('limits', LLim);
    LRoot.AddPair('extras', LExtras);
    LRoot.AddPair('resources', TJSONObject.Create.AddPair('features', LFeatures).AddPair('limits', LLimits));
    Result := LRoot;
  finally
    LMeta.Free;
    LPlan.Free;
    LRow.Free;
  end;
end;

procedure QueueLicenseEvent(const ATx: IFwkTransaction; const ASubscriptionId: Int64; const AEventType: string;
  const ANow: TDateTime);
var
  LLicense, LBody: TJSONObject;
  LOffice, LEventId: string;
begin
  LLicense := BuildLicense(ATx, ASubscriptionId);
  if LLicense = nil then
    Exit;
  try
    LOffice := QueryScalar('SELECT CAST(c.office_id AS text) FROM subscriptions s JOIN customers c ON c.id = s.customer_id ' +
      'WHERE s.id = CAST(:s AS bigint)', [PNum('s', ASubscriptionId)], ATx);
    LEventId := LowerCase(GUIDToString(TGUID.NewGuid)).Replace('{', '').Replace('}', '');
    LBody := TJSONObject.Create;
    try
      LBody.AddPair('event_id', LEventId);
      LBody.AddPair('event_type', AEventType);
      LBody.AddPair('occurred_at', IsoUtcMs(ANow));
      LBody.AddPair('tramo_office_id', LOffice);
      LBody.AddPair('license', LLicense);
      LLicense := nil;
      GDb.Execute('INSERT INTO license_outbox (event_id, event_type, office_id, subscription_id, payload, occurred_at, ' +
        'next_attempt_at, created_at) VALUES (CAST(:e AS uuid), :t, CAST(:o AS uuid), CAST(:s AS bigint), CAST(:p AS jsonb), ' +
        'CAST(:at AS timestamptz), CAST(:at2 AS timestamptz), CAST(:at3 AS timestamptz))',
        [PTxt('e', LEventId), PTxt('t', AEventType), PTxt('o', LOffice), PNum('s', ASubscriptionId),
         PTxt('p', LBody.ToJSON), PTxt('at', IsoUtcMs(ANow)), PTxt('at2', IsoUtcMs(ANow)), PTxt('at3', IsoUtcMs(ANow))], ATx);
    finally
      LBody.Free;
    end;
  finally
    LLicense.Free;
  end;
end;

function BuildCatalog(const ATx: IFwkTransaction): TJSONObject;
var
  LPlans: TFwkRowSet;
  LRow: TFwkRow;
  LMeta: TList<TResMeta>;
  LRes: TResMeta;
  LSnap: TSnap;
  LBase: TFwkRowSet;
  LArr, LTexts: TJSONArray;
  LPlan, LPrices, LFeatures, LLimits: TJSONObject;
  LTrial: string;
begin
  Result := nil;
  LMeta := LoadMeta(ATx);
  LArr := TJSONArray.Create;
  LTrial := '';
  try
    LPlans := GDb.Query('SELECT p.code, p.name, p.sort, p.on_sale, p.is_trial_plan, v.id AS vid, v.number AS vnum, ' +
      SqlIso('v.published_at') + ' AS pat FROM plans p JOIN plan_versions v ON v.plan_id = p.id AND v.status = ''published'' ' +
      'WHERE p.kind = ''plan'' ORDER BY p.sort, p.id', nil, ATx);
    try
      for LRow in LPlans do
      begin
        LSnap := LoadSnapById(ATx, Int64(LRow['vid']));
        try
          LFeatures := TJSONObject.Create;
          LLimits := TJSONObject.Create;
          for LRes in LMeta do
            if LRes.Kind = 'feature' then
              LFeatures.AddPair(LRes.Key, TJSONBool.Create(LSnap.FeatureOn(LRes.Key)))
            else if LSnap.IsDefined(LRes.Key) then
            begin
              { sem limite = null; limite que o plano nao define nao vai (o Tramo fica sem linha) }
              if LSnap.LimitNum(LRes.Key) = High(Int64) then
                LLimits.AddPair(LRes.Key, TJSONNull.Create)
              else
                LLimits.AddPair(LRes.Key, TJSONNumber.Create(LSnap.LimitNum(LRes.Key)));
            end;
          LPrices := TJSONObject.Create;
          if LSnap.Monthly > 0 then
            LPrices.AddPair('monthly_cents', TJSONNumber.Create(LSnap.Monthly))
          else
            LPrices.AddPair('monthly_cents', TJSONNull.Create);
          if LSnap.Annual > 0 then
            LPrices.AddPair('annual_cents', TJSONNumber.Create(LSnap.Annual))
          else
            LPrices.AddPair('annual_cents', TJSONNull.Create);
          LPlan := TJSONObject.Create;
          LPlan.AddPair('code', VarText(LRow['code']));
          LPlan.AddPair('name', VarText(LRow['name']));
          LPlan.AddPair('sort', TJSONNumber.Create(Integer(LRow['sort'])));
          LPlan.AddPair('on_sale', TJSONBool.Create(Boolean(LRow['on_sale'])));
          LPlan.AddPair('version', TJSONNumber.Create(Integer(LRow['vnum'])));
          LPlan.AddPair('published_at', VarText(LRow['pat']));
          LPlan.AddPair('prices', LPrices);
          LPlan.AddPair('resources', TJSONObject.Create.AddPair('features', LFeatures).AddPair('limits', LLimits));
          LArr.AddElement(LPlan);
          if Boolean(LRow['is_trial_plan']) then
            LTrial := VarText(LRow['code']);
        finally
          LSnap.Free;
        end;
      end;
    finally
      LPlans.Free;
    end;
    if LArr.Count = 0 then
      Exit;
    Result := TJSONObject.Create;
    { o plano do teste so vai se ele mesmo estiver publicado (senao o Tramo ficaria com um plano sem funcoes) }
    if LTrial = '' then
      Result.AddPair('trial_plan', TJSONNull.Create)
    else
      Result.AddPair('trial_plan', LTrial);
    Result.AddPair('plans', LArr);
    LArr := nil;
    { o nome e o "o que e" de cada funcao, como a tela de planos do Tramo mostra }
    LTexts := TJSONArray.Create;
    Result.AddPair('features', LTexts);
    for LRes in LMeta do
      if LRes.Kind = 'feature' then
        LTexts.AddElement(TJSONObject.Create.AddPair('key', LRes.Key).AddPair('label', LRes.LabelText)
          .AddPair('description', LRes.Description));
    { e o das que estao em todos os planos }
    LBase := GDb.Query('SELECT key, label, description FROM base_functions ORDER BY sort', [], ATx);
    try
      for LRow in LBase do
        LTexts.AddElement(TJSONObject.Create.AddPair('key', VarText(LRow['key'])).AddPair('label', VarText(LRow['label']))
          .AddPair('description', VarText(LRow['description'])));
    finally
      LBase.Free;
    end;
  finally
    LArr.Free;
    LMeta.Free;
  end;
end;

function QueueCatalogEvent(const ATx: IFwkTransaction; const ANow: TDateTime; const AForce: Boolean): string;
var
  LCatalog, LBody: TJSONObject;
  LEventId: string;
begin
  Result := '';
  LCatalog := BuildCatalog(ATx);
  if LCatalog = nil then
    Exit;
  try
    if not AForce then
      if QueryScalar('SELECT CAST((o.payload -> ''catalog'') = CAST(:c AS jsonb) AS text) AS same FROM license_outbox o ' +
        'WHERE o.event_type = ''catalog.published'' ORDER BY o.id DESC LIMIT 1', [PTxt('c', LCatalog.ToJSON)], ATx) = 'true' then
        Exit;
    LEventId := LowerCase(GUIDToString(TGUID.NewGuid)).Replace('{', '').Replace('}', '');
    LBody := TJSONObject.Create;
    try
      LBody.AddPair('event_id', LEventId);
      LBody.AddPair('event_type', 'catalog.published');
      LBody.AddPair('occurred_at', IsoUtcMs(ANow));
      LBody.AddPair('catalog', LCatalog);
      LCatalog := nil;
      GDb.Execute('INSERT INTO license_outbox (event_id, event_type, office_id, subscription_id, payload, occurred_at, ' +
        'next_attempt_at, created_at) VALUES (CAST(:e AS uuid), ''catalog.published'', NULL, NULL, CAST(:p AS jsonb), ' +
        'CAST(:at AS timestamptz), CAST(:at2 AS timestamptz), CAST(:at3 AS timestamptz))',
        [PTxt('e', LEventId), PTxt('p', LBody.ToJSON), PTxt('at', IsoUtcMs(ANow)), PTxt('at2', IsoUtcMs(ANow)),
         PTxt('at3', IsoUtcMs(ANow))], ATx);
      Result := LEventId;
    finally
      LBody.Free;
    end;
  finally
    LCatalog.Free;
  end;
end;

{ ---- entrega ---- }

function RetryDelayMinutes(const AAttempts: Integer): Integer;
begin
  case AAttempts of
    1: Result := 1;
    2: Result := 5;
    3: Result := 30;
    4: Result := 120;
  else
    Result := 360;
  end;
end;

{ Devolve o status HTTP (0 = sem resposta) e o erro. }
function PostSigned(const AUrl, AAppKey, ASecret, ABody: string; const ATimeoutSec: Integer;
  out AStatus: Integer; out AError: string): Boolean;
var
  LClient: THTTPClient;
  LStream: TStringStream;
  LResp: IHTTPResponse;
  LStamp: string;
begin
  AStatus := 0;
  AError := '';
  Result := False;
  LClient := THTTPClient.Create;
  LStream := TStringStream.Create(ABody, TEncoding.UTF8, False);
  try
    LClient.ConnectionTimeout := ATimeoutSec * 1000;
    LClient.ResponseTimeout := ATimeoutSec * 1000;
    LStamp := IntToStr(DateTimeToUnix(RealNowUtc, True));
    try
      LResp := LClient.Post(AUrl, LStream, nil, [
        TNameValuePair.Create('Content-Type', 'application/json; charset=utf-8'),
        TNameValuePair.Create('X-App-Key', AAppKey),
        TNameValuePair.Create('X-Timestamp', LStamp),
        TNameValuePair.Create('X-Signature', HmacSha256Hex(ASecret, LStamp + '.' + ABody))]);
      AStatus := LResp.StatusCode;
      Result := True;
    except
      on E: Exception do
        AError := Copy(E.ClassName + ': ' + E.Message, 1, 300);
    end;
  finally
    LStream.Free;
    LClient.Free;
  end;
end;

{ Para onde vai o catalogo: license_webhook.catalog_url, ou o mesmo endereco da licenca com /catalog no lugar de /license. }
function CatalogUrlFor(const ALicenseUrl: string): string;
begin
  Result := Trim(GCfg.Get('license_webhook.catalog_url', ''));
  if (Result = '') and ALicenseUrl.EndsWith('/license') then
    Result := Copy(ALicenseUrl, 1, Length(ALicenseUrl) - Length('/license')) + '/catalog';
end;

function DeliverLicenseOutbox(const ANow: TDateTime): TOutboxStats;
var
  LUrl, LKey, LSecret, LError, LNowIso, LCatalogUrl, LTarget, LKind, LEventType: string;
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LId, LAttempts: Int64;
  LBody: string;
  LStatus: Integer;
  LGotReply, LExpired: Boolean;
  LCreated: TDateTime;
  LTimeout: Integer;
begin
  Result.Delivered := 0;
  Result.Retry := 0;
  Result.Failed := 0;
  Result.Skipped := 0;
  LUrl := Trim(GCfg.Get('license_webhook.url', ''));
  LKey := Trim(GCfg.Get('license_webhook.app_key', ''));
  LSecret := GCfg.Get('license_webhook.secret', '');
  LNowIso := IsoUtcMs(ANow);
  LCatalogUrl := CatalogUrlFor(LUrl);
  LTimeout := Round(GCfg.GetNumber('license_webhook.timeout_seconds', 10));
  if LTimeout < 1 then
    LTimeout := 10;
  LRows := GDb.Query('SELECT id, event_type, CAST(payload AS text) AS body, attempts, ' + SqlIso('created_at') + ' AS created ' +
    'FROM license_outbox WHERE status = ''pending'' AND next_attempt_at <= CAST(:n AS timestamptz) ORDER BY id LIMIT 50',
    [PTxt('n', LNowIso)]);
  try
    if (LUrl = '') or (LKey = '') or (LSecret = '') then
    begin
      Result.Skipped := LRows.Count;
      Exit;
    end;
    for LRow in LRows do
    begin
      LId := Int64(LRow['id']);
      LBody := VarText(LRow['body']);
      LAttempts := Int64(LRow['attempts']) + 1;
      LEventType := VarText(LRow['event_type']);
      if LEventType = 'catalog.published' then
      begin
        LTarget := LCatalogUrl;
        LKind := 'catalog';
      end
      else
      begin
        LTarget := LUrl;
        LKind := 'license';
      end;
      if LTarget = '' then
      begin
        Inc(Result.Skipped);   { catalogo sem endereco: fica na fila }
        Continue;
      end;
      if not TryParseIsoInstant(VarText(LRow['created']), LCreated) then
        LCreated := ANow;
      LGotReply := PostSigned(LTarget, LKey, LSecret, LBody, LTimeout, LStatus, LError);
      if LGotReply and (LStatus >= 200) and (LStatus < 300) then
      begin
        GDb.Execute('UPDATE license_outbox SET status = ''delivered'', attempts = CAST(:a AS integer), last_status = CAST(:st AS integer), ' +
          'last_error = '''', delivered_at = CAST(:n AS timestamptz) WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PNum('st', LStatus), PTxt('n', LNowIso), PNum('i', LId)]);
        Inc(Result.Delivered);
        Continue;
      end;
      if LGotReply then
        LError := 'HTTP ' + IntToStr(LStatus);
      { O Tramo recusou de vez (corpo, assinatura ou escritorio errados): repetir nao adianta. }
      if LGotReply and (LStatus >= 400) and (LStatus < 500) and (LStatus <> 408) and (LStatus <> 429) then
      begin
        GDb.Execute('UPDATE license_outbox SET status = ''failed'', attempts = CAST(:a AS integer), last_status = CAST(:st AS integer), ' +
          'last_error = :e WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PNum('st', LStatus), PTxt('e', LError), PNum('i', LId)]);
        RaiseBillingException(LKind + '_delivery_rejected', LKind + ':' + IntToStr(LId), 0, 0, 0, '',
          '{"outbox_id":' + IntToStr(LId) + ',"status":' + IntToStr(LStatus) + '}', ANow);
        Inc(Result.Failed);
        Continue;
      end;
      { Sem resposta, tempo esgotado, 429 ou 5xx: tenta de novo, ate 72 horas desde a criacao do evento. }
      LExpired := (ANow - LCreated) * 24 >= LICENSE_RETRY_LIMIT_HOURS;
      if LExpired then
      begin
        GDb.Execute('UPDATE license_outbox SET status = ''failed'', attempts = CAST(:a AS integer), last_status = CAST(NULLIF(:st, ''0'') AS integer), ' +
          'last_error = :e WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PNum('st', LStatus), PTxt('e', LError), PNum('i', LId)]);
        RaiseBillingException(LKind + '_delivery_expired', LKind + ':' + IntToStr(LId), 0, 0, 0, '',
          '{"outbox_id":' + IntToStr(LId) + ',"hours":' + IntToStr(LICENSE_RETRY_LIMIT_HOURS) + '}', ANow);
        Inc(Result.Failed);
      end
      else
      begin
        GDb.Execute('UPDATE license_outbox SET attempts = CAST(:a AS integer), last_status = CAST(NULLIF(:st, ''0'') AS integer), ' +
          'last_error = :e, next_attempt_at = CAST(:nx AS timestamptz) WHERE id = CAST(:i AS bigint)',
          [PNum('a', LAttempts), PNum('st', LStatus), PTxt('e', LError),
           PTxt('nx', IsoUtcMs(ANow + RetryDelayMinutes(LAttempts) / 1440)), PNum('i', LId)]);
        Inc(Result.Retry);
      end;
    end;
  finally
    LRows.Free;
  end;
end;

end.
