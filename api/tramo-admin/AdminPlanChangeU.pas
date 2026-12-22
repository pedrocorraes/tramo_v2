unit AdminPlanChangeU;

// Mudanca de versao de plano para quem JA assina (REGRAS-DE-NEGOCIO.md secao 3):
//   ganho (funcao nova, limite maior)  -> vale na hora, sem mexer no preco           (immediately)
//   perda (preco maior, funcao ou limite a menos) -> primeira renovacao depois do aviso (renewal_after_notice)
//   preco menor                        -> proxima renovacao, sem aviso                  (next_renewal)
// A politica da publicacao decide: renewal = o assinante chega a versao nova; keep_existing = fica como esta.
// Perda e preco menor viram uma linha em scheduled_changes por assinatura (com a data da renovacao); a troca de fato
// acontece quando a cobranca daquela renovacao e paga (AdminPaymentU), com o preco da versao nova.
// O aviso (e-mail) tem que ter SAIDO: aviso que falhou segura a troca e abre uma excecao.

interface

uses
  System.SysUtils,
  Fwk.Database;

{ Chamada na MESMA transacao da publicacao. Marca a troca de cada assinatura viva do plano que nao esta na versao nova. }
procedure SchedulePlanChanges(const ATx: IFwkTransaction; const APlanId, APublicationId, ANewVersionId: Int64;
  const APolicy: string; const ANoticeDays: Integer; const ANow: TDateTime);

{ A troca que vale na renovacao que comeca em APeriodStart, se houver e o aviso tiver saido. Devolve a versao de destino.
  Se o aviso nao saiu, segura a troca e abre a excecao. }
function ChangeForRenewal(const ATx: IFwkTransaction; const ASubscriptionId: Int64; const APeriodStart, ANow: TDateTime;
  out AToVersionId: Int64): Boolean;

{ Lembretes antes da data da troca (reminder_days). Devolve quantos entraram na fila. }
function QueueChangeReminders(const ANow: TDateTime): Integer;

implementation

uses
  System.Generics.Collections,
  AdminBillingU,
  AdminCalcU,
  AdminCatalogU,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminLicenseU,
  AdminNotifyU,
  AdminSettingsU,
  AdminUtilU;

{ Por que as trocas agendadas ainda abertas foram desfeitas: outra publicacao veio por cima, ou o plano passou a manter quem assina. }
function ReasonFor(const APolicy: string): string;
begin
  if APolicy = 'renewal' then
    Result := 'superseded'
  else
    Result := 'keep_existing';
end;

{ none | immediately | next_renewal | renewal_after_notice }
function ClassifyChange(const AOld, ANew: TSnap; const AMeta: TList<TResMeta>; const ACycle: string;
  const ASubPriceCents: Int64): string;
var
  LLoss, LGain, LPriceDown: Boolean;
  LNewPrice: Int64;
  LMeta: TResMeta;
begin
  LLoss := False;
  LGain := False;
  LPriceDown := False;
  if ACycle = 'annual' then
    LNewPrice := ANew.Annual
  else
    LNewPrice := ANew.Monthly;
  if LNewPrice = 0 then
    LLoss := True   { o ciclo deixou de existir }
  else if LNewPrice > ASubPriceCents then
    LLoss := True
  else if LNewPrice < ASubPriceCents then
    LPriceDown := True;
  for LMeta in AMeta do
    if LMeta.Kind = 'feature' then
    begin
      if AOld.FeatureOn(LMeta.Key) and (not ANew.FeatureOn(LMeta.Key)) then
        LLoss := True
      else if (not AOld.FeatureOn(LMeta.Key)) and ANew.FeatureOn(LMeta.Key) then
        LGain := True;
    end
    else if ANew.LimitNum(LMeta.Key) < AOld.LimitNum(LMeta.Key) then
      LLoss := True
    else if ANew.LimitNum(LMeta.Key) > AOld.LimitNum(LMeta.Key) then
      LGain := True;
  if LLoss then
    Result := 'renewal_after_notice'
  else if LGain then
    Result := 'immediately'
  else if LPriceDown then
    Result := 'next_renewal'
  else
    Result := 'none';
end;

procedure SchedulePlanChanges(const ATx: IFwkTransaction; const APlanId, APublicationId, ANewVersionId: Int64;
  const APolicy: string; const ANoticeDays: Integer; const ANow: TDateTime);
var
  LSubs: TFwkRowSet;
  LRow: TFwkRow;
  LMeta: TList<TResMeta>;
  LNew, LOld: TSnap;
  LCache: TObjectDictionary<Int64, TSnap>;
  LSub: TSubRow;
  LEffect, LAnchorText: string;
  LToday, LAnchor, LEffective: TDateTime;
  LReadjust: TReadjustResult;
  LReminders: TArray<Integer>;
  LNoticeEmail, LChangeId: Int64;
  LOldVersion: Int64;
begin
  LToday := UtcToBrtDate(ANow);
  { publicacao nova substitui a mudanca que ainda nao foi aplicada; manter quem assina tambem a derruba }
  GDb.Execute('UPDATE scheduled_changes SET status = ''canceled'', canceled_reason = :r WHERE status IN (''scheduled'', ''held'') ' +
    'AND subscription_id IN (SELECT id FROM subscriptions WHERE plan_id = CAST(:p AS bigint))',
    [PTxt('r', ReasonFor(APolicy)), PNum('p', APlanId)], ATx);
  if APolicy <> 'renewal' then
    Exit;

  LMeta := LoadMeta(ATx);
  LNew := LoadSnapById(ATx, ANewVersionId);
  LCache := TObjectDictionary<Int64, TSnap>.Create([doOwnsValues]);
  try
    LReminders := SettingIntList('reminder_days', ATx);
    LSubs := GDb.Query('SELECT id FROM subscriptions WHERE plan_id = CAST(:p AS bigint) AND status IN (''active'', ''past_due'', ''suspended'') ' +
      'AND plan_version_id <> CAST(:v AS bigint) AND NOT cancel_at_period_end ORDER BY id FOR UPDATE',
      [PNum('p', APlanId), PNum('v', ANewVersionId)], ATx);
    try
      for LRow in LSubs do
      begin
        if not LoadSub(ATx, Int64(LRow['id']), False, LSub) then
          Continue;
        LOldVersion := LSub.PlanVersionId;
        if not LCache.TryGetValue(LOldVersion, LOld) then
        begin
          LOld := LoadSnapById(ATx, LOldVersion);
          LCache.Add(LOldVersion, LOld);
        end;
        LEffect := ClassifyChange(LOld, LNew, LMeta, LSub.Cycle, LSub.PriceCents);
        if (LEffect = 'none') or (LEffect = 'immediately') then
        begin
          { ganho: a versao nova vale ja; o preco so muda na renovacao (se baixar, a cobranca ja vem com o valor novo) }
          GDb.Execute('UPDATE subscriptions SET plan_version_id = CAST(:v AS bigint) WHERE id = CAST(:s AS bigint)',
            [PNum('v', ANewVersionId), PNum('s', LSub.Id)], ATx);
          AddSubscriptionEvent(ATx, LSub.Id, 'plan_version_applied',
            '{"effect":' + JsonQuote(LEffect) + ',"from_version":' + IntToStr(LOldVersion) + ',"to_version":' +
            IntToStr(ANewVersionId) + '}', ANow);
          QueueLicenseEvent(ATx, LSub.Id, 'license.updated', ANow);
          Continue;
        end;
        LAnchor := LSub.AnchorDate;
        if not LSub.HasPeriod then
          Continue;
        if LEffect = 'renewal_after_notice' then
        begin
          LReadjust := CalcReadjust(LToday, ANoticeDays, LAnchor, StepMonths(LSub.Cycle), LReminders);
          LEffective := LReadjust.EffectiveDate;
          { a data nunca fica antes do fim do periodo ja pago }
          if LEffective < LSub.PeriodEnd then
            LEffective := LSub.PeriodEnd;
        end
        else
          LEffective := LSub.PeriodEnd;
        LAnchorText := FormatIsoDate(LEffective);
        LNoticeEmail := 0;
        if LEffect = 'renewal_after_notice' then
          LNoticeEmail := QueueEmail(ATx, 'plan_change_notice', LSub.CustomerId, CustomerOwnerEmail(ATx, LSub.CustomerId),
            '{"effective_at":' + JsonQuote(LAnchorText) + ',"from_version":' + IntToStr(LOldVersion) + ',"to_version":' +
            IntToStr(ANewVersionId) + ',"notice_days":' + IntToStr(ANoticeDays) + '}',
            'plan_change_notice:' + IntToStr(APublicationId) + ':' + IntToStr(LSub.Id), ANow);
        LChangeId := StrToInt64(QueryScalar('INSERT INTO scheduled_changes (subscription_id, publication_id, from_version_id, ' +
          'to_version_id, effect, effective_at, notice_email_id, created_at) VALUES (CAST(:s AS bigint), CAST(:p AS bigint), ' +
          'CAST(:f AS bigint), CAST(:t AS bigint), :e, CAST(:d AS date), CAST(NULLIF(:ne, ''0'') AS bigint), CAST(:n AS timestamptz)) ' +
          'RETURNING CAST(id AS text)', [PNum('s', LSub.Id), PNum('p', APublicationId), PNum('f', LOldVersion),
          PNum('t', ANewVersionId), PTxt('e', LEffect), PTxt('d', LAnchorText), PNum('ne', LNoticeEmail), PTxt('n', IsoUtcMs(ANow))], ATx));
        AddSubscriptionEvent(ATx, LSub.Id, 'plan_change_scheduled',
          '{"change_id":' + IntToStr(LChangeId) + ',"effect":' + JsonQuote(LEffect) + ',"effective_at":' + JsonQuote(LAnchorText) +
          ',"to_version":' + IntToStr(ANewVersionId) + '}', ANow);
      end;
    finally
      LSubs.Free;
    end;
  finally
    LCache.Free;
    LNew.Free;
    LMeta.Free;
  end;
end;

function ChangeForRenewal(const ATx: IFwkTransaction; const ASubscriptionId: Int64; const APeriodStart, ANow: TDateTime;
  out AToVersionId: Int64): Boolean;
var
  LRow: TFwkRow;
  LChangeId, LEmailId: Int64;
  LEffect, LEmailStatus, LCustomerId: string;
  LSubCustomer: Int64;
begin
  Result := False;
  AToVersionId := 0;
  if not GDb.QueryOne('SELECT id, to_version_id, effect, COALESCE(notice_email_id, 0) AS email_id FROM scheduled_changes ' +
    'WHERE subscription_id = CAST(:s AS bigint) AND status IN (''scheduled'', ''held'') AND effective_at <= CAST(:d AS date)',
    [PNum('s', ASubscriptionId), PTxt('d', FormatIsoDate(APeriodStart))], LRow, ATx) then
    Exit;
  try
    LChangeId := Int64(LRow['id']);
    AToVersionId := Int64(LRow['to_version_id']);
    LEffect := VarText(LRow['effect']);
    LEmailId := Int64(LRow['email_id']);
  finally
    LRow.Free;
  end;
  if (LEffect = 'renewal_after_notice') and (LEmailId > 0) then
  begin
    LEmailStatus := QueryScalar('SELECT status FROM email_outbox WHERE id = CAST(:i AS bigint)', [PNum('i', LEmailId)], ATx);
    if LEmailStatus <> 'sent' then
    begin
      { o aviso nao saiu: nao se muda o preco de quem nao foi avisado }
      GDb.Execute('UPDATE scheduled_changes SET status = ''held'', hold_reason = ''notice_not_sent'' WHERE id = CAST(:i AS bigint)',
        [PNum('i', LChangeId)], ATx);
      LCustomerId := QueryScalar('SELECT CAST(customer_id AS text) FROM subscriptions WHERE id = CAST(:s AS bigint)',
        [PNum('s', ASubscriptionId)], ATx);
      LSubCustomer := StrToInt64Def(LCustomerId, 0);
      RaiseBillingException('plan_change_held', 'planhold:' + IntToStr(LChangeId), LSubCustomer, ASubscriptionId, 0, '',
        '{"change_id":' + IntToStr(LChangeId) + ',"reason":"notice_not_sent"}', ANow, ATx);
      AToVersionId := 0;
      Exit(False);
    end;
  end;
  if VarText(LEffect) <> '' then
    Result := True;
end;

function QueueChangeReminders(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LReminders: TArray<Integer>;
  LDays: Integer;
  LToday, LEffective, LCreated: TDateTime;
  LId, LCustomerId: Int64;
  LKey: string;
begin
  Result := 0;
  LReminders := SettingIntList('reminder_days');
  if Length(LReminders) = 0 then
    Exit;
  LToday := UtcToBrtDate(ANow);
  LRows := GDb.Query('SELECT c.id, s.customer_id, CAST(c.effective_at AS text) AS effective, ' +
    'CAST(CAST(c.created_at AT TIME ZONE ''America/Sao_Paulo'' AS date) AS text) AS created FROM scheduled_changes c ' +
    'JOIN subscriptions s ON s.id = c.subscription_id WHERE c.status IN (''scheduled'', ''held'') AND c.effect = ''renewal_after_notice''', nil);
  try
    for LRow in LRows do
    begin
      LId := Int64(LRow['id']);
      LCustomerId := Int64(LRow['customer_id']);
      if not (ParseIsoDate(VarText(LRow['effective']), LEffective) and ParseIsoDate(VarText(LRow['created']), LCreated)) then
        Continue;
      for LDays in LReminders do
      begin
        { o lembrete sai no dia (ou no primeiro dia em que o agendador roda depois dele), desde que a troca ainda nao tenha valido
          e a data nao tenha ficado para tras da propria publicacao }
        if not ((LEffective - LDays <= LToday) and (LEffective - LDays >= LCreated) and (LToday < LEffective)) then
          Continue;
        LKey := 'plan_change_reminder:' + IntToStr(LId) + ':' + IntToStr(LDays);
        if QueryScalar('SELECT CAST(id AS text) FROM email_outbox WHERE dedupe_key = :k', [PTxt('k', LKey)]) <> '' then
          Continue;
        QueueEmail(nil, 'plan_change_reminder', LCustomerId, CustomerOwnerEmail(nil, LCustomerId),
          '{"effective_at":' + JsonQuote(FormatIsoDate(LEffective)) + ',"days_before":' + IntToStr(LDays) + '}', LKey, ANow);
        Inc(Result);
      end;
    end;
  finally
    LRows.Free;
  end;
end;

end.
