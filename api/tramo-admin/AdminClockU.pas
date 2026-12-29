unit AdminClockU;

// O relogio da cobranca. Em producao e o relogio do servidor. Fora de producao (desenvolvimento e homologacao) da para
// "viajar no tempo": POST /sim/clock muda a data que a cobranca enxerga (vencimentos, atraso, renovacao), sem esperar.
// Tudo o que e regra de cobranca usa BillingNowUtc; sessao, token e login usam o relogio real.
//
// Dias de cobranca sao dias de Brasilia (UTC-3, sem horario de verao desde 2019): vencimento, periodo e atraso.

interface

uses
  System.SysUtils;

{ app.environment igual a prd ou production. }
function IsProductionEnv: Boolean;
{ Em qual servidor se esta, para a faixa do painel: 'prd', 'hml' ou 'dev' (qualquer outro valor). }
function ServerEnvironment: string;

{ Agora, em UTC, pelo relogio da cobranca. }
function BillingNowUtc: TDateTime;
{ Agora de verdade (UTC), ignorando o relogio simulado. }
function RealNowUtc: TDateTime;

{ So fora de producao. Quem chama confere IsProductionEnv antes. }
procedure SetSimClock(const AUtc: TDateTime);
procedure ResetSimClock;
function SimClockActive: Boolean;

{ O dia de Brasilia de um instante UTC (so a parte da data). }
function UtcToBrtDate(const AUtc: TDateTime): TDateTime;
{ Meia-noite de Brasilia desse dia, em UTC. }
function BrtDateToUtc(const ADate: TDateTime): TDateTime;
function TodayBrt: TDateTime;

{ 2026-12-16T12:00:00Z }
function IsoUtc(const AUtc: TDateTime): string;
{ Com milissegundos: 2026-12-16T12:00:00.123Z (eventos de licenca e gravacao no banco) }
function IsoUtcMs(const AUtc: TDateTime): string;
{ Aceita AAAA-MM-DDTHH:MM[:SS[.fff]] com Z ou fuso (+hh:mm). Devolve em UTC. }
function TryParseIsoInstant(const AText: string; out AUtc: TDateTime): Boolean;

implementation

uses
  System.DateUtils,
  AdminGlobalsU;

var
  GClockOffset: Double = 0;   { em dias }

function IsProductionEnv: Boolean;
var
  LEnv: string;
begin
  LEnv := '';
  if GCfg <> nil then
    LEnv := LowerCase(Trim(GCfg.Get('app.environment', '')));
  Result := (LEnv = 'prd') or (LEnv = 'production');
end;

function ServerEnvironment: string;
begin
  if IsProductionEnv then
    Exit('prd');
  Result := 'dev';
  if (GCfg <> nil) and SameText(Trim(GCfg.Get('app.environment', '')), 'hml') then
    Result := 'hml';
end;

function RealNowUtc: TDateTime;
begin
  Result := TTimeZone.Local.ToUniversalTime(Now);
end;

function BillingNowUtc: TDateTime;
begin
  Result := RealNowUtc + GClockOffset;
end;

procedure SetSimClock(const AUtc: TDateTime);
begin
  GClockOffset := AUtc - RealNowUtc;
end;

procedure ResetSimClock;
begin
  GClockOffset := 0;
end;

function SimClockActive: Boolean;
begin
  Result := Abs(GClockOffset) > (1 / 86400);
end;

function UtcToBrtDate(const AUtc: TDateTime): TDateTime;
begin
  Result := Trunc(AUtc - 3 / 24);
end;

function BrtDateToUtc(const ADate: TDateTime): TDateTime;
begin
  Result := Trunc(ADate) + 3 / 24;
end;

function TodayBrt: TDateTime;
begin
  Result := UtcToBrtDate(BillingNowUtc);
end;

function IsoUtc(const AUtc: TDateTime): string;
begin
  Result := FormatDateTime('yyyy"-"mm"-"dd"T"hh":"nn":"ss"Z"', AUtc);
end;

function IsoUtcMs(const AUtc: TDateTime): string;
begin
  Result := FormatDateTime('yyyy"-"mm"-"dd"T"hh":"nn":"ss"."zzz"Z"', AUtc);
end;

function TryParseIsoInstant(const AText: string; out AUtc: TDateTime): Boolean;
var
  LText, LZone: string;
  Y, M, D, H, N, S, LMs, LPos, LSign, LZh, LZm: Integer;
  LDate: TDateTime;
  LFrac: string;
begin
  Result := False;
  AUtc := 0;
  LText := Trim(AText);
  if Length(LText) < 17 then
    Exit;
  if (LText[5] <> '-') or (LText[8] <> '-') or (LText[11] <> 'T') or (LText[14] <> ':') then
    Exit;
  if not (TryStrToInt(Copy(LText, 1, 4), Y) and TryStrToInt(Copy(LText, 6, 2), M) and TryStrToInt(Copy(LText, 9, 2), D)
    and TryStrToInt(Copy(LText, 12, 2), H) and TryStrToInt(Copy(LText, 15, 2), N)) then
    Exit;
  S := 0;
  LMs := 0;
  LPos := 17;
  if (Length(LText) >= 19) and (LText[17] = ':') then
  begin
    if not TryStrToInt(Copy(LText, 18, 2), S) then
      Exit;
    LPos := 20;
    if (LPos <= Length(LText)) and (LText[LPos] = '.') then
    begin
      Inc(LPos);
      LFrac := '';
      while (LPos <= Length(LText)) and CharInSet(LText[LPos], ['0'..'9']) do
      begin
        LFrac := LFrac + LText[LPos];
        Inc(LPos);
      end;
      if (LFrac = '') or (Length(LFrac) > 9) then
        Exit;
      LFrac := Copy(LFrac + '000', 1, 3);
      LMs := StrToInt(LFrac);
    end;
  end;
  LZone := Copy(LText, LPos, MaxInt);
  LZh := 0;
  LZm := 0;
  if LZone = 'Z' then
    LSign := 0
  else if (Length(LZone) = 6) and CharInSet(LZone[1], ['+', '-']) and (LZone[4] = ':') then
  begin
    if not (TryStrToInt(Copy(LZone, 2, 2), LZh) and TryStrToInt(Copy(LZone, 5, 2), LZm)) then
      Exit;
    if LZone[1] = '+' then
      LSign := 1
    else
      LSign := -1;
  end
  else
    Exit;
  if (H > 23) or (N > 59) or (S > 59) then
    Exit;
  if not TryEncodeDate(Y, M, D, LDate) then
    Exit;
  AUtc := LDate + EncodeTime(H, N, S, LMs);
  { 10:00-03:00 e 13:00Z: tira o fuso }
  AUtc := AUtc - LSign * (LZh / 24 + LZm / 1440);
  Result := True;
end;

end.
