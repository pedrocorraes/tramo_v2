unit AdminCalcU;

// As contas da cobranca, puras: sem banco, sem rede, sem relogio. Dinheiro em centavos (Int64) e datas como TDateTime
// (so a parte da data conta). Tudo o que e arredondamento e "meio para cima" (0,5 centavo vira 1 centavo).
// As mesmas contas serao usadas na cobranca de verdade; POST /simulacoes/... deixa o Pedro e o front conferirem.
//
// Combinado com o Pedro (REGRAS-DE-NEGOCIO.md):
//  - parcelas = o menor entre o maximo e (total / parcela minima), nunca menos que 1;
//  - proporcional = diferenca x dias restantes / dias do ciclo;
//  - multa por atraso (padrao 2%) e juros (padrao 1% ao mes, pro rata por dia);
//  - devolucao do anual = saldo dos meses nao iniciados menos a multa do anual (padrao 20%);
//  - reajuste: a mudanca vale na primeira renovacao a partir de publicacao + dias de aviso.

interface

uses
  System.SysUtils;

type
  TInstallmentOption = record
    N: Integer;
    FirstCents: Int64;   { a primeira leva o resto da divisao }
    OtherCents: Int64;
  end;

  TLateResult = record
    DaysLate: Integer;
    FeeCents: Int64;
    InterestCents: Int64;
    TotalCents: Int64;
  end;

  TAnnualRefundResult = record
    FullRefund: Boolean;
    DaysSinceStart: Integer;
    MonthsStarted: Integer;
    BalanceCents: Int64;
    FeeCents: Int64;
    RefundCents: Int64;
  end;

  TReminder = record
    DaysBefore: Integer;
    OnDate: TDateTime;
    Skipped: Boolean;    { a data cairia antes da publicacao: o lembrete nao tem como sair }
  end;

  TReadjustResult = record
    EarliestDate: TDateTime;   { publicacao + dias de aviso }
    EffectiveDate: TDateTime;  { primeira renovacao nessa data ou depois }
    DaysNotice: Integer;       { de fato, entre a publicacao e a vigencia }
    Reminders: TArray<TReminder>;
  end;

{ Divisao com arredondamento "meio para cima" (para longe do zero nos negativos). ADen > 0. }
function RoundDivHalfUp(const ANum, ADen: Int64): Int64;

{ Quantas parcelas se oferecem. AMinCents = 0 -> sem parcela minima. }
function MaxInstallments(const ATotalCents, AMinCents: Int64; const AMax: Integer): Integer;
function InstallmentOptions(const ATotalCents, AMinCents: Int64; const AMax: Integer): TArray<TInstallmentOption>;

{ Cobranca proporcional: ADiffCents x ADaysRemaining / ACycleDays. }
function CalcProrata(const ADiffCents: Int64; const ADaysRemaining, ACycleDays: Integer): Int64;

{ Multa e juros de uma cobranca paga (ou calculada) depois do vencimento. Sem atraso, tudo zero. }
function CalcLate(const APrincipalCents: Int64; const ADueDate, APaidDate: TDateTime;
  const AFeeBps, AInterestMonthlyBps: Integer): TLateResult;

{ Devolucao do plano anual. Dentro de AFirstPurchaseDays dias da primeira compra (e sendo a primeira compra), devolve tudo. }
function CalcAnnualRefund(const ATotalCents: Int64; const AStartDate, ACancelDate: TDateTime; const AFeeBps: Integer;
  const AFirstPurchase: Boolean; const AFirstPurchaseDays: Integer): TAnnualRefundResult;

{ A primeira renovacao (a partir do inicio + 1 passo) que cai em AMinDate ou depois. O dia vem sempre do ancora
  (31/01 mensal: 28 ou 29/02, depois 31/03: sem "escorregar" para o dia 28). AStepMonths: 1 mensal, 12 anual. }
function NextRenewalOnOrAfter(const AAnchor: TDateTime; const AStepMonths: Integer; const AMinDate: TDateTime): TDateTime;

{ Quando um reajuste publicado em APublication, com ANoticeDays de aviso, passa a valer para quem assina desde AAnchor. }
function CalcReadjust(const APublication: TDateTime; const ANoticeDays: Integer; const AAnchor: TDateTime;
  const AStepMonths: Integer; const AReminderDays: TArray<Integer>): TReadjustResult;

implementation

uses
  System.DateUtils,
  System.Generics.Collections,
  System.Generics.Defaults;

function RoundDivHalfUp(const ANum, ADen: Int64): Int64;
begin
  if ANum >= 0 then
    Result := (ANum * 2 + ADen) div (ADen * 2)
  else
    Result := -((-ANum * 2 + ADen) div (ADen * 2));
end;

function MaxInstallments(const ATotalCents, AMinCents: Int64; const AMax: Integer): Integer;
var
  LByMin: Int64;
begin
  if AMax < 1 then
    Exit(1);
  if AMinCents <= 0 then
    LByMin := AMax
  else
    LByMin := ATotalCents div AMinCents;
  if LByMin > AMax then
    LByMin := AMax;
  if LByMin < 1 then
    LByMin := 1;
  Result := Integer(LByMin);
end;

function InstallmentOptions(const ATotalCents, AMinCents: Int64; const AMax: Integer): TArray<TInstallmentOption>;
var
  I, LCount: Integer;
  LBase, LRest: Int64;
begin
  LCount := MaxInstallments(ATotalCents, AMinCents, AMax);
  SetLength(Result, LCount);
  for I := 1 to LCount do
  begin
    LBase := ATotalCents div I;
    LRest := ATotalCents mod I;
    Result[I - 1].N := I;
    Result[I - 1].FirstCents := LBase + LRest;
    Result[I - 1].OtherCents := LBase;
  end;
end;

function CalcProrata(const ADiffCents: Int64; const ADaysRemaining, ACycleDays: Integer): Int64;
var
  LRemaining: Integer;
begin
  if ACycleDays < 1 then
    Exit(0);
  LRemaining := ADaysRemaining;
  if LRemaining < 0 then
    LRemaining := 0;
  if LRemaining > ACycleDays then
    LRemaining := ACycleDays;
  Result := RoundDivHalfUp(ADiffCents * LRemaining, ACycleDays);
end;

function CalcLate(const APrincipalCents: Int64; const ADueDate, APaidDate: TDateTime;
  const AFeeBps, AInterestMonthlyBps: Integer): TLateResult;
begin
  Result.DaysLate := Trunc(APaidDate) - Trunc(ADueDate);
  if Result.DaysLate < 0 then
    Result.DaysLate := 0;
  Result.FeeCents := 0;
  Result.InterestCents := 0;
  if Result.DaysLate > 0 then
  begin
    Result.FeeCents := RoundDivHalfUp(APrincipalCents * AFeeBps, 10000);
    { juros ao mes, pro rata por dia (mes de 30 dias) }
    Result.InterestCents := RoundDivHalfUp(APrincipalCents * AInterestMonthlyBps * Result.DaysLate, Int64(10000) * 30);
  end;
  Result.TotalCents := APrincipalCents + Result.FeeCents + Result.InterestCents;
end;

function CalcAnnualRefund(const ATotalCents: Int64; const AStartDate, ACancelDate: TDateTime; const AFeeBps: Integer;
  const AFirstPurchase: Boolean; const AFirstPurchaseDays: Integer): TAnnualRefundResult;
var
  LStart, LCancel: TDateTime;
  M: Integer;
begin
  LStart := Trunc(AStartDate);
  LCancel := Trunc(ACancelDate);
  Result.DaysSinceStart := Trunc(LCancel) - Trunc(LStart);
  { meses ja iniciados: o primeiro comeca no dia do inicio, os outros no mesmo dia dos meses seguintes }
  Result.MonthsStarted := 0;
  for M := 0 to 11 do
    if Trunc(IncMonth(LStart, M)) <= Trunc(LCancel) then
      Inc(Result.MonthsStarted);
  Result.FullRefund := AFirstPurchase and (Result.DaysSinceStart <= AFirstPurchaseDays);
  if Result.FullRefund then
  begin
    Result.BalanceCents := ATotalCents;
    Result.FeeCents := 0;
    Result.RefundCents := ATotalCents;
    Exit;
  end;
  Result.BalanceCents := RoundDivHalfUp(ATotalCents * (12 - Result.MonthsStarted), 12);
  Result.FeeCents := RoundDivHalfUp(Result.BalanceCents * AFeeBps, 10000);
  Result.RefundCents := Result.BalanceCents - Result.FeeCents;
end;

function NextRenewalOnOrAfter(const AAnchor: TDateTime; const AStepMonths: Integer; const AMinDate: TDateTime): TDateTime;
var
  K: Integer;
begin
  if AStepMonths < 1 then
    Exit(Trunc(AMinDate));
  for K := 1 to 5000 do
  begin
    Result := Trunc(IncMonth(Trunc(AAnchor), K * AStepMonths));
    if Result >= Trunc(AMinDate) then
      Exit;
  end;
  Result := Trunc(AMinDate);
end;

function CalcReadjust(const APublication: TDateTime; const ANoticeDays: Integer; const AAnchor: TDateTime;
  const AStepMonths: Integer; const AReminderDays: TArray<Integer>): TReadjustResult;
var
  I: Integer;
  LDays: TArray<Integer>;
begin
  Result.EarliestDate := Trunc(APublication) + ANoticeDays;
  Result.EffectiveDate := NextRenewalOnOrAfter(AAnchor, AStepMonths, Result.EarliestDate);
  Result.DaysNotice := Trunc(Result.EffectiveDate) - Trunc(APublication);
  { lembretes do mais distante para o mais perto }
  LDays := Copy(AReminderDays);
  TArray.Sort<Integer>(LDays, TComparer<Integer>.Construct(
    function(const A, B: Integer): Integer
    begin
      Result := B - A;
    end));
  SetLength(Result.Reminders, Length(LDays));
  for I := 0 to High(LDays) do
  begin
    Result.Reminders[I].DaysBefore := LDays[I];
    Result.Reminders[I].OnDate := Result.EffectiveDate - LDays[I];
    Result.Reminders[I].Skipped := Trunc(Result.Reminders[I].OnDate) < Trunc(APublication);
  end;
end;

end.
