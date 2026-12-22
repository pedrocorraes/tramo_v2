unit AdminDbU;

// Acesso ao banco tramo_admin: transacao por operacao, consultas que devolvem JSON montado pelo proprio Postgres e a
// leitura dos erros do Postgres (SQLSTATE, mensagem e HINT).
//
// REGRAS
//  - Dentro de RunTx, TODA consulta passa a ATx (uma consulta sem ela pega outra conexao do pool e nao enxerga o que a
//    transacao acabou de gravar).
//  - Valores entram por parametro, sempre como TEXTO, e o SQL converte: CAST(NULLIF(:p, '') AS integer). Nada de "::"
//    (o FireDAC le como parametro), de "&" nem de chaves no SQL (macros do FireDAC).
//  - O JSON de resposta sai do Postgres como texto (jsonb_build_object...), na coluna "j".

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

type
  TTxProc = reference to procedure(const ATx: IFwkTransaction);

{ Uma transacao: commit se o callback terminar, rollback se levantar excecao. }
procedure RunTx(const AProc: TTxProc);

{ Uma consulta que devolve UMA coluna "j" com texto JSON. '' se nao vier linha. }
function QueryJsonText(const ASql: string; const AParams: TArray<TFwkParam>; const ATx: IFwkTransaction = nil): string;

{ Uma linha por registro, cada uma com a coluna "j" (um objeto JSON); devolve o array "[...]". }
function QueryJsonRows(const ASql: string; const AParams: TArray<TFwkParam>; const ATx: IFwkTransaction = nil): string;

{ Primeira coluna da primeira linha como texto ('' se nao vier linha ou se for NULL). }
function QueryScalar(const ASql: string; const AParams: TArray<TFwkParam>; const ATx: IFwkTransaction = nil): string;

{ SQL que formata um timestamptz como "2026-12-16T12:00:00Z" (NULL continua NULL). }
function SqlIso(const AColumn: string): string;

{ Registra uma acao na auditoria (tabela admin_audit, que so recebe registros novos). Com ATx, entra na mesma transacao
  da acao (se a acao desfaz, o registro tambem) e um erro sobe. Sem ATx (login, logout...), um erro vira so aviso no log.
  ADetailJson: texto JSON de um objeto (vazio = objeto vazio); nunca senha, token nem corpo inteiro do pedido. }
procedure AuditAdd(const ATx: IFwkTransaction; const AUser, AAction, AEntity, AEntityId, AIp, ADetailJson: string);

{ SQLSTATE do Postgres (ex.: '23505' = unique) ou '' se a excecao nao for do Postgres. }
function PgSqlState(const E: Exception): string;

{ Texto limpo de um RAISE EXCEPTION do banco (sem o prefixo 'ERROR:' e sem contexto). }
function PgMessage(const E: Exception): string;

{ O HINT do RAISE EXCEPTION (ex.: 'versao_imutavel'); '' se nao houver. }
function PgHint(const E: Exception): string;

{ Nome da constraint/indice violado ('' se nao der para saber). }
function PgConstraint(const E: Exception): string;

{ Parametro de texto e parametro numerico (vai como texto; o SQL converte com CAST). }
function PTxt(const AName, AValue: string): TFwkParam;
function PNum(const AName: string; const AValue: Int64): TFwkParam;

{ Valor Variant (NULL ou nao) como texto; '' para NULL. }
function VarText(const AValue: Variant): string;

{ Diagnostico do erro de banco para o LOG (nunca para o cliente); nil se nao for do FireDAC. Quem chama libera. }
function DbDiagnostics(const E: Exception): TJSONObject;

implementation

uses
  System.Variants,
  System.TypInfo,
  System.RegularExpressions,
  FireDAC.Stan.Error,
  FireDAC.Phys.PGWrapper,
  AdminGlobalsU;

procedure RunTx(const AProc: TTxProc);
var
  LTx: IFwkTransaction;
begin
  LTx := GDb.BeginTransaction;
  try
    AProc(LTx);
    GDb.Commit(LTx);
  except
    try
      if LTx.IsActive then
        GDb.Rollback(LTx);
    except
      { o erro original e o que importa }
    end;
    raise;
  end;
end;

function PTxt(const AName, AValue: string): TFwkParam;
begin
  Result := TFwkParam.Create(AName, AValue);
end;

function PNum(const AName: string; const AValue: Int64): TFwkParam;
begin
  Result := TFwkParam.Create(AName, IntToStr(AValue));
end;

function VarText(const AValue: Variant): string;
begin
  if VarIsNull(AValue) or VarIsEmpty(AValue) then
    Result := ''
  else
    Result := VarToStr(AValue);
end;

function QueryJsonText(const ASql: string; const AParams: TArray<TFwkParam>; const ATx: IFwkTransaction): string;
var
  LRow: TFwkRow;
begin
  Result := '';
  if GDb.QueryOne(ASql, AParams, LRow, ATx) then
    try
      Result := VarText(LRow['j']);
    finally
      LRow.Free;
    end;
end;

function QueryJsonRows(const ASql: string; const AParams: TArray<TFwkParam>; const ATx: IFwkTransaction): string;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LBuilder: TStringBuilder;
  LText: string;
begin
  LBuilder := TStringBuilder.Create;
  try
    LBuilder.Append('[');
    LRows := GDb.Query(ASql, AParams, ATx);
    try
      for LRow in LRows do
      begin
        LText := VarText(LRow['j']);
        if LText = '' then
          Continue;
        if LBuilder.Length > 1 then
          LBuilder.Append(',');
        LBuilder.Append(LText);
      end;
    finally
      LRows.Free;
    end;
    LBuilder.Append(']');
    Result := LBuilder.ToString;
  finally
    LBuilder.Free;
  end;
end;

function QueryScalar(const ASql: string; const AParams: TArray<TFwkParam>; const ATx: IFwkTransaction): string;
var
  LRows: TFwkRowSet;
  LPair: TFwkRow;
  LKey: string;
begin
  Result := '';
  LRows := GDb.Query(ASql, AParams, ATx);
  try
    if LRows.Count = 0 then
      Exit;
    LPair := LRows[0];
    for LKey in LPair.Keys do
    begin
      Result := VarText(LPair[LKey]);
      Exit;
    end;
  finally
    LRows.Free;
  end;
end;

function SqlIso(const AColumn: string): string;
begin
  Result := 'to_char(' + AColumn + ' AT TIME ZONE ''UTC'', ''YYYY-MM-DD"T"HH24:MI:SS"Z"'')';
end;

procedure AuditAdd(const ATx: IFwkTransaction; const AUser, AAction, AEntity, AEntityId, AIp, ADetailJson: string);
var
  LDetail: string;
begin
  LDetail := ADetailJson;
  if LDetail = '' then
    LDetail := '{}';
  try
    GDb.Execute('INSERT INTO admin_audit (username, action, entity, entity_id, ip, detail) ' +
      'VALUES (:u, :a, :e, :i, :ip, CAST(:d AS jsonb))',
      [TFwkParam.Create('u', Copy(AUser, 1, 60)), TFwkParam.Create('a', Copy(AAction, 1, 60)),
       TFwkParam.Create('e', Copy(AEntity, 1, 60)), TFwkParam.Create('i', Copy(AEntityId, 1, 80)),
       TFwkParam.Create('ip', Copy(AIp, 1, 64)), TFwkParam.Create('d', LDetail)], ATx);
  except
    on E: Exception do
    begin
      if ATx <> nil then
        raise;
      if GLog <> nil then
        GLog.Warn('Falha ao registrar na auditoria: ' + PgMessage(E));
    end;
  end;
end;

function PgSqlState(const E: Exception): string;
begin
  Result := '';
  if (E is EPgNativeException) and (EPgNativeException(E).ErrorCount > 0) then
    Result := EPgNativeException(E).Errors[0].ErrorCode;
end;

function PgMessage(const E: Exception): string;
var
  LPos: Integer;
begin
  Result := E.Message;
  if (E is EPgNativeException) and (EPgNativeException(E).ErrorCount > 0) then
    Result := EPgNativeException(E).Errors[0].Message;
  LPos := Pos('ERROR:', Result);
  if LPos > 0 then
    Result := Trim(Copy(Result, LPos + 6, MaxInt));
  LPos := Pos(#10, Result);
  if LPos > 0 then
    Result := Trim(Copy(Result, 1, LPos - 1));
end;

function PgHint(const E: Exception): string;
begin
  Result := '';
  if (E is EPgNativeException) and (EPgNativeException(E).ErrorCount > 0) then
    Result := Trim(EPgNativeException(E).Errors[0].Hint);
end;

function PgConstraint(const E: Exception): string;
begin
  Result := '';
  if (E is EPgNativeException) and (EPgNativeException(E).ErrorCount > 0) then
    Result := Trim(EPgNativeException(E).Errors[0].ConstraintName);
end;

{ Tira os valores do DETAIL do Postgres e deixa as colunas: "Key (cpf)=(123)" -> "Key (cpf)=(***)". }
function SanitizePgDetail(const ADetail: string): string;
begin
  Result := TRegEx.Replace(ADetail, '\)=\(.*?\)( already exists| is not present| is still referenced|\.|$)', ')=(***)$1');
  Result := TRegEx.Replace(Result, 'Failing row contains \(.*\)', 'Failing row contains (***)');
  Result := Copy(Result, 1, 500);
end;

procedure AddText(const AObj: TJSONObject; const AName, AValue: string; const AMax: Integer = 500);
begin
  if Trim(AValue) <> '' then
    AObj.AddPair(AName, Copy(AValue, 1, AMax));
end;

function DbDiagnostics(const E: Exception): TJSONObject;
var
  LPg: TJSONObject;
  LFd: TJSONObject;
  LErr: TFDPgError;
begin
  Result := nil;
  if not (E is EFDException) then
    Exit;
  Result := TJSONObject.Create;
  if (E is EPgNativeException) and (EPgNativeException(E).ErrorCount > 0) then
  begin
    LErr := EPgNativeException(E).Errors[0];
    LPg := TJSONObject.Create;
    Result.AddPair('pg', LPg);
    AddText(LPg, 'sqlstate', LErr.ErrorCode);
    AddText(LPg, 'severity', LErr.Severity);
    AddText(LPg, 'message', PgMessage(E));
    AddText(LPg, 'detail', SanitizePgDetail(LErr.DetailedMessage));
    AddText(LPg, 'hint', LErr.Hint);
    AddText(LPg, 'table', LErr.TableName);
    AddText(LPg, 'column', LErr.ColumnName);
    AddText(LPg, 'constraint', LErr.ConstraintName);
    AddText(LPg, 'where', LErr.Context, 2000);
  end;
  LFd := TJSONObject.Create;
  Result.AddPair('fd', LFd);
  LFd.AddPair('fd_code', TJSONNumber.Create(EFDException(E).FDCode));
  if E is EFDDBEngineException then
  begin
    LFd.AddPair('kind', GetEnumName(TypeInfo(TFDCommandExceptionKind), Ord(EFDDBEngineException(E).Kind)));
    AddText(LFd, 'sql', EFDDBEngineException(E).SQL, 2000);
  end;
end;

end.
