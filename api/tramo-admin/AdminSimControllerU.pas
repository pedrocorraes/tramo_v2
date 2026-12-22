unit AdminSimControllerU;

// Simulacoes das contas da cobranca (AdminCalcU), para o Pedro e o front conferirem os numeros antes de a cobranca
// existir. Nao gravam nada. Valores em centavos; datas AAAA-MM-DD. Exemplos que devem dar:
//   proporcional: diferenca R$ 60,00, faltando 15 de 30 dias  -> R$ 30,00
//   atraso: R$ 100,00 pagos 10 dias depois (multa 2%, juros 1% ao mes) -> multa R$ 2,00, juros R$ 0,33, total R$ 102,33
//   devolucao do anual: R$ 1.200,00 cancelado no 4o mes (multa 20%) -> saldo R$ 800,00, multa R$ 160,00, devolve R$ 640,00
//   parcelas: R$ 480,00, ate 12 e parcela minima R$ 50,00 -> 9 parcelas
//   reajuste: assinatura mensal de dia 10, publicado em 1/3 com 30 dias -> vale em 10/4

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/simulacoes')]
  [MVCSwagAuthentication]
  TAdminSimController = class(TAdminBaseController)
  public
    [MVCPath('/parcelas')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00F5'es', 'Quantas parcelas se oferecem para um total: o menor entre o m'#$00E1'ximo e (total '#$00F7' parcela m'#$00ED'nima), nunca menos que 1. Sem max_installments e min_installment_cents, usa a regra de parcelamento em vigor. Ex.: R$ 480,00, m'#$00E1'x. 12, m'#$00ED'nima R$ 50,00 = 9 parcelas.', 'simInstallments')]
    [MVCSwagParam(plBody, 'body', 'Total e (opcional) a regra', TSimInstallmentsBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: total_cents, rule, installments, options[{n, first_cents, other_cents}]')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-SIM)', TAdminErrorResponse)]
    procedure Installments;

    [MVCPath('/proporcional')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00F5'es', 'Cobran'#$00E7'a proporcional de uma troca de plano no meio do ciclo: diferen'#$00E7'a de pre'#$00E7'o '#$00D7' dias que faltam '#$00F7' dias do ciclo (arredonda meio centavo para cima). Envie as datas e os pre'#$00E7'os, ou difference_cents + days_remaining + cycle_days. Ex.: diferen'#$00E7'a R$ 60,00, faltando 15 de 30 dias = R$ 30,00. S'#$00F3' sobe de plano cobra na hora; descer vale na pr'#$00F3'xima renova'#$00E7''#$00E3'o.', 'simProrata')]
    [MVCSwagParam(plBody, 'body', 'Pre'#$00E7'os e datas, ou diferen'#$00E7'a e dias', TSimProrataBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: direction, difference_cents, days_remaining, cycle_days, prorata_cents, charged_cents')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-SIM)', TAdminErrorResponse)]
    procedure Prorata;

    [MVCPath('/atraso')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00F5'es', 'Multa e juros de uma cobran'#$00E7'a paga depois do vencimento: multa '#$00FA'nica (padr'#$00E3'o 2%) + juros ao m'#$00EA's proporcionais aos dias (padr'#$00E3'o 1% ao m'#$00EA's, m'#$00EA's de 30 dias). Ex.: R$ 100,00 pagos 10 dias depois = multa R$ 2,00 + juros R$ 0,33 = R$ 102,33.', 'simLate')]
    [MVCSwagParam(plBody, 'body', 'Valor e datas', TSimLateBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: days_late, fee_cents, interest_cents, total_cents, fee_bps, interest_monthly_bps')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-SIM)', TAdminErrorResponse)]
    procedure Late;

    [MVCPath('/devolucao-anual')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00F5'es', 'Devolu'#$00E7''#$00E3'o ao cancelar o plano anual: saldo dos meses ainda n'#$00E3'o iniciados menos a multa do anual (padr'#$00E3'o 20% do saldo). Na primeira compra, dentro do prazo de desist'#$00EA'ncia (padr'#$00E3'o 7 dias), devolve tudo. Ex.: R$ 1.200,00 cancelado no 4'#$00BA' m'#$00EA's = saldo R$ 800,00, multa R$ 160,00, devolve R$ 640,00.', 'simAnnualRefund')]
    [MVCSwagParam(plBody, 'body', 'Valor pago e datas', TSimAnnualRefundBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: full_refund, days_since_start, months_started, balance_cents, fee_cents, refund_cents, fee_bps')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-SIM)', TAdminErrorResponse)]
    procedure AnnualRefund;

    [MVCPath('/reajuste')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Simula'#$00E7''#$00F5'es', 'Quando um reajuste (pre'#$00E7'o maior, fun'#$00E7''#$00E3'o ou limite a menos) passa a valer para quem j'#$00E1' assina: a primeira renova'#$00E7''#$00E3'o que cai em publica'#$00E7''#$00E3'o + dias de aviso, ou depois. Mostra tamb'#$00E9'm as datas dos lembretes (as que cairiam antes da publica'#$00E7''#$00E3'o s'#$00E3'o marcadas skipped). Ex.: assinatura mensal de dia 10, publicado em 1/3 com 30 dias = vale em 10/4.', 'simReadjust')]
    [MVCSwagParam(plBody, 'body', 'Datas e aviso', TSimReadjustBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'data: earliest_date, effective_date, days_notice, notice_days_used, reminders')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-SIM)', TAdminErrorResponse)]
    procedure Readjust;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  System.Generics.Collections,
  Fwk.Database,
  AdminCalcU,
  AdminDbU,
  AdminGlobalsU,
  AdminSettingsU,
  AdminUtilU;

const
  MAX_CENTS = Int64(10000000000);

procedure SimError(const AMessage: string);
begin
  raise EAdminHttp.Create(422, 'VAL-SIM', AMessage);
end;

function ReqInt(const ABody: TJSONObject; const AName: string; const AMin, AMax: Int64): Int64;
begin
  if not JIntOf(JVal(ABody, AName), Result) then
    SimError(Format(Pt('%s precisa ser um n'#$00FA'mero inteiro.'), [AName]));
  if (Result < AMin) or (Result > AMax) then
    SimError(Format(Pt('%s precisa estar entre %d e %d.'), [AName, AMin, AMax]));
end;

{ Inteiro opcional: False se nao veio (ou veio null). }
function OptInt(const ABody: TJSONObject; const AName: string; const AMin, AMax: Int64; out AValue: Int64): Boolean;
begin
  Result := not JIsNull(JVal(ABody, AName));
  AValue := 0;
  if Result then
    AValue := ReqInt(ABody, AName, AMin, AMax);
end;

function ReqDate(const ABody: TJSONObject; const AName: string): TDateTime;
begin
  if not (JVal(ABody, AName) is TJSONString) or not ParseIsoDate(TJSONString(JVal(ABody, AName)).Value, Result) then
    SimError(Format(Pt('%s precisa ser uma data v'#$00E1'lida no formato AAAA-MM-DD.'), [AName]));
end;

function DateJson(const ADate: TDateTime): TJSONValue;
begin
  Result := TJSONString.Create(FormatIsoDate(ADate));
end;

procedure TAdminSimController.Installments;
var
  LBody, LData, LRule: TJSONObject;
  LOptions: TJSONArray;
  LOpt: TJSONObject;
  LTotal, LMax, LMin, LMaxReq, LMinReq: Int64;
  LHasMax, LHasMin: Boolean;
  LSource: string;
  LRow: TFwkRow;
  LList: TArray<TInstallmentOption>;
  I: Integer;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LBody := ReadBody;
      LTotal := ReqInt(LBody, 'total_cents', 1, MAX_CENTS);
      // O que veio no corpo vale; o que faltou vem da regra vigente (ou 1 parcela, sem minimo).
      LHasMax := OptInt(LBody, 'max_installments', 1, 12, LMaxReq);
      LHasMin := OptInt(LBody, 'min_installment_cents', 0, MAX_CENTS, LMinReq);
      LMax := 1;
      LMin := 0;
      LSource := 'none';
      if not (LHasMax and LHasMin) then
      begin
        if GDb.QueryOne('SELECT max_installments, min_installment_cents FROM installment_rules WHERE valid_from <= now() ' +
          'ORDER BY valid_from DESC, id DESC LIMIT 1', nil, LRow) then
          try
            LSource := 'current_rule';
            LMax := Int64(LRow['max_installments']);
            LMin := Int64(LRow['min_installment_cents']);
          finally
            LRow.Free;
          end;
      end;
      if LHasMax then
        LMax := LMaxReq;
      if LHasMin then
        LMin := LMinReq;
      if LHasMax and LHasMin then
        LSource := 'request'
      else if LHasMax or LHasMin then
        LSource := 'mixed';
      LList := InstallmentOptions(LTotal, LMin, Integer(LMax));

      LData := TJSONObject.Create;
      LData.AddPair('total_cents', TJSONNumber.Create(LTotal));
      LRule := TJSONObject.Create;
      LRule.AddPair('max_installments', TJSONNumber.Create(LMax));
      LRule.AddPair('min_installment_cents', TJSONNumber.Create(LMin));
      LRule.AddPair('source', LSource);
      LData.AddPair('rule', LRule);
      LData.AddPair('installments', TJSONNumber.Create(Length(LList)));
      LOptions := TJSONArray.Create;
      LData.AddPair('options', LOptions);
      for I := 0 to High(LList) do
      begin
        LOpt := TJSONObject.Create;
        LOpt.AddPair('n', TJSONNumber.Create(LList[I].N));
        LOpt.AddPair('first_cents', TJSONNumber.Create(LList[I].FirstCents));
        LOpt.AddPair('other_cents', TJSONNumber.Create(LList[I].OtherCents));
        LOptions.AddElement(LOpt);
      end;
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSimController.Prorata;
var
  LBody, LData: TJSONObject;
  LDiff, LRemaining, LCycleDays, LOld, LNew, LMinCents, LProrata, LCharged: Int64;
  LStart, LEnd, LChange: TDateTime;
  LDirection: string;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LBody := ReadBody;
      if not JIsNull(JVal(LBody, 'difference_cents')) then
      begin
        LDiff := ReqInt(LBody, 'difference_cents', -MAX_CENTS, MAX_CENTS);
        LRemaining := ReqInt(LBody, 'days_remaining', 0, 3660);
        LCycleDays := ReqInt(LBody, 'cycle_days', 1, 3660);
        if LRemaining > LCycleDays then
          SimError(Pt('days_remaining n'#$00E3'o pode ser maior que cycle_days.'));
      end
      else
      begin
        LOld := ReqInt(LBody, 'old_price_cents', 0, MAX_CENTS);
        LNew := ReqInt(LBody, 'new_price_cents', 0, MAX_CENTS);
        LStart := ReqDate(LBody, 'cycle_start');
        LEnd := ReqDate(LBody, 'cycle_end');
        LChange := ReqDate(LBody, 'change_date');
        if LEnd <= LStart then
          SimError(Pt('cycle_end precisa ser depois de cycle_start.'));
        if (LChange < LStart) or (LChange > LEnd) then
          SimError(Pt('change_date precisa estar dentro do ciclo (entre cycle_start e cycle_end).'));
        LDiff := LNew - LOld;
        LCycleDays := Trunc(LEnd) - Trunc(LStart);
        LRemaining := Trunc(LEnd) - Trunc(LChange);
      end;
      LProrata := CalcProrata(LDiff, Integer(LRemaining), Integer(LCycleDays));
      LMinCents := SettingInt('prorata_min_cents');
      if LDiff > 0 then
        LDirection := 'upgrade'
      else if LDiff < 0 then
        LDirection := 'downgrade'
      else
        LDirection := 'same';
      LCharged := 0;
      if (LDiff > 0) and (LProrata >= LMinCents) then
        LCharged := LProrata;

      LData := TJSONObject.Create;
      LData.AddPair('direction', LDirection);
      LData.AddPair('difference_cents', TJSONNumber.Create(LDiff));
      LData.AddPair('days_remaining', TJSONNumber.Create(LRemaining));
      LData.AddPair('cycle_days', TJSONNumber.Create(LCycleDays));
      LData.AddPair('prorata_cents', TJSONNumber.Create(LProrata));
      LData.AddPair('prorata_min_cents', TJSONNumber.Create(LMinCents));
      LData.AddPair('charged_cents', TJSONNumber.Create(LCharged));
      LData.AddPair('waived_by_minimum', TJSONBool.Create((LDiff > 0) and (LProrata < LMinCents)));
      if LDiff <= 0 then
        LData.AddPair('note', Pt('Descer de plano (ou manter o pre'#$00E7'o) n'#$00E3'o gera cobran'#$00E7'a: o valor menor vale na pr'#$00F3'xima renova'#$00E7''#$00E3'o.'));
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSimController.Late;
var
  LBody, LData: TJSONObject;
  LAmount, LFeeBps, LInterestBps: Int64;
  LDue, LPaid: TDateTime;
  LResult: TLateResult;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LBody := ReadBody;
      LAmount := ReqInt(LBody, 'amount_cents', 1, MAX_CENTS);
      LDue := ReqDate(LBody, 'due_date');
      LPaid := ReqDate(LBody, 'paid_date');
      if not OptInt(LBody, 'fee_bps', 0, 10000, LFeeBps) then
        LFeeBps := SettingInt('late_fee_bps');
      if not OptInt(LBody, 'interest_monthly_bps', 0, 10000, LInterestBps) then
        LInterestBps := SettingInt('late_interest_monthly_bps');
      LResult := CalcLate(LAmount, LDue, LPaid, Integer(LFeeBps), Integer(LInterestBps));

      LData := TJSONObject.Create;
      LData.AddPair('amount_cents', TJSONNumber.Create(LAmount));
      LData.AddPair('days_late', TJSONNumber.Create(LResult.DaysLate));
      LData.AddPair('fee_bps', TJSONNumber.Create(LFeeBps));
      LData.AddPair('interest_monthly_bps', TJSONNumber.Create(LInterestBps));
      LData.AddPair('fee_cents', TJSONNumber.Create(LResult.FeeCents));
      LData.AddPair('interest_cents', TJSONNumber.Create(LResult.InterestCents));
      LData.AddPair('total_cents', TJSONNumber.Create(LResult.TotalCents));
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSimController.AnnualRefund;
var
  LBody, LData: TJSONObject;
  LTotal, LFeeBps, LRefundDays: Int64;
  LStart, LCancel: TDateTime;
  LFlag: TJSONValue;
  LFirst: Boolean;
  LResult: TAnnualRefundResult;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LBody := ReadBody;
      LTotal := ReqInt(LBody, 'total_cents', 1, MAX_CENTS);
      LStart := ReqDate(LBody, 'start_date');
      LCancel := ReqDate(LBody, 'cancel_date');
      if LCancel < LStart then
        SimError(Pt('cancel_date n'#$00E3'o pode ser antes de start_date.'));
      if Trunc(LCancel) - Trunc(LStart) > 400 then
        SimError(Pt('cancel_date est'#$00E1' longe demais de start_date: o plano anual dura 12 meses.'));
      LFirst := False;
      LFlag := JVal(LBody, 'first_purchase');
      if not JIsNull(LFlag) then
      begin
        if not (LFlag is TJSONBool) then
          SimError(Pt('first_purchase precisa ser verdadeiro ou falso.'));
        LFirst := TJSONBool(LFlag).AsBoolean;
      end;
      if not OptInt(LBody, 'fee_bps', 0, 10000, LFeeBps) then
        LFeeBps := SettingInt('annual_cancel_fee_bps');
      LRefundDays := SettingInt('first_purchase_refund_days');
      LResult := CalcAnnualRefund(LTotal, LStart, LCancel, Integer(LFeeBps), LFirst, Integer(LRefundDays));

      LData := TJSONObject.Create;
      LData.AddPair('total_cents', TJSONNumber.Create(LTotal));
      LData.AddPair('full_refund', TJSONBool.Create(LResult.FullRefund));
      LData.AddPair('first_purchase_refund_days', TJSONNumber.Create(LRefundDays));
      LData.AddPair('days_since_start', TJSONNumber.Create(LResult.DaysSinceStart));
      LData.AddPair('months_started', TJSONNumber.Create(LResult.MonthsStarted));
      LData.AddPair('fee_bps', TJSONNumber.Create(LFeeBps));
      LData.AddPair('balance_cents', TJSONNumber.Create(LResult.BalanceCents));
      LData.AddPair('fee_cents', TJSONNumber.Create(LResult.FeeCents));
      LData.AddPair('refund_cents', TJSONNumber.Create(LResult.RefundCents));
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminSimController.Readjust;
var
  LBody, LData, LRem: TJSONObject;
  LReminders: TJSONArray;
  LPublication, LStart: TDateTime;
  LNotice: Int64;
  LCycle: string;
  LStep: Integer;
  LDays: TArray<Integer>;
  LItem: TJSONValue;
  LInt: Int64;
  LResult: TReadjustResult;
  LRemJson: TJSONValue;
  I: Integer;
begin
  LBody := nil;
  try
    try
      Authenticate;
      LBody := ReadBody;
      LPublication := ReqDate(LBody, 'publication_date');
      LStart := ReqDate(LBody, 'subscription_start');
      LCycle := JStr(LBody, 'cycle');
      if LCycle = 'monthly' then
        LStep := 1
      else if LCycle = 'annual' then
        LStep := 12
      else
      begin
        LStep := 0;
        SimError(Pt('cycle precisa ser monthly ou annual.'));
      end;
      if not OptInt(LBody, 'notice_days', 0, 3660, LNotice) then
        LNotice := SettingInt('notice_days_default');
      if LNotice < LEGAL_MIN_NOTICE_DAYS then
        SimError(Format(Pt('O aviso m'#$00ED'nimo '#$00E9' de %d dias (Termos de Uso).'), [LEGAL_MIN_NOTICE_DAYS]));
      LRemJson := JVal(LBody, 'reminder_days');
      if JIsNull(LRemJson) then
        LDays := SettingIntList('reminder_days')
      else
      begin
        if not (LRemJson is TJSONArray) then
          SimError(Pt('reminder_days precisa ser uma lista de n'#$00FA'meros.'));
        if TJSONArray(LRemJson).Count > 6 then
          SimError(Pt('reminder_days aceita no m'#$00E1'ximo 6 datas.'));
        SetLength(LDays, 0);
        for LItem in TJSONArray(LRemJson) do
        begin
          if not JIntOf(LItem, LInt) or (LInt < 1) or (LInt > 3660) then
            SimError(Pt('Cada item de reminder_days precisa ser um n'#$00FA'mero de dias entre 1 e 3660.'));
          SetLength(LDays, Length(LDays) + 1);
          LDays[High(LDays)] := Integer(LInt);
        end;
      end;
      LResult := CalcReadjust(LPublication, Integer(LNotice), LStart, LStep, LDays);

      LData := TJSONObject.Create;
      LData.AddPair('cycle', LCycle);
      LData.AddPair('publication_date', DateJson(LPublication));
      LData.AddPair('notice_days_used', TJSONNumber.Create(LNotice));
      LData.AddPair('earliest_date', DateJson(LResult.EarliestDate));
      LData.AddPair('effective_date', DateJson(LResult.EffectiveDate));
      LData.AddPair('days_notice', TJSONNumber.Create(LResult.DaysNotice));
      LReminders := TJSONArray.Create;
      LData.AddPair('reminders', LReminders);
      for I := 0 to High(LResult.Reminders) do
      begin
        LRem := TJSONObject.Create;
        LRem.AddPair('days_before', TJSONNumber.Create(LResult.Reminders[I].DaysBefore));
        LRem.AddPair('date', DateJson(LResult.Reminders[I].OnDate));
        LRem.AddPair('skipped', TJSONBool.Create(LResult.Reminders[I].Skipped));
        LReminders.AddElement(LRem);
      end;
      RenderOk(LData);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

end.
