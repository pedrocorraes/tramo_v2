unit TramoDbU;

// Acesso ao banco com a identidade da requisicao. E a peca que mantem vivas as policies (RLS) e as guardas por papel
// do schema herdado do Supabase (backend/db/README.md, "Regra para a API").
//
// REGRAS
//  - RunAsUser: UMA transacao por requisicao, com SET LOCAL ROLE authenticated e o claim do usuario. Dentro do
//    callback, TODA consulta tem que passar ATx: uma consulta sem a transacao pega outra conexao do pool, roda como
//    dono e sem identidade (sem RLS) e ainda arrisca esgotar o pool.
//  - RunAsAdmin: sem papel e sem identidade. So para cadastro de identidade, jobs e manutencao. Nunca para
//    endpoints de usuario. Desde a 013 o tramo_app NAO tem BYPASSRLS: aqui (e em qualquer consulta fora de transacao)
//    as tabelas do public voltam vazias e recusam escrita. So o schema auth (sem RLS) e as funcoes de app.* (DEFINER,
//    so o tramo_app executa) funcionam. Precisa ler o public sem identidade? Crie uma funcao em app.* numa migration.
//  - uuid entra e sai como texto (CAST(:p AS uuid) / CAST(col AS text)), sempre (achado 1 do spike).

interface

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database;

type
  TTxProc = reference to procedure(const ATx: IFwkTransaction);

procedure RunAsUser(const ADb: IFwkDatabase; const AUserId: string; const AProc: TTxProc);
procedure RunAsAdmin(const ADb: IFwkDatabase; const AProc: TTxProc);

{ SQLSTATE do Postgres (ex.: '42501' = RLS/permissao, '23505' = unique) ou '' se a excecao nao for do Postgres. }
function PgSqlState(const E: Exception): string;

{ Texto limpo de um RAISE EXCEPTION das guardas do banco (sem o prefixo 'ERROR:' e sem contexto). }
function PgMessage(const E: Exception): string;

{ O HINT do RAISE EXCEPTION (ex.: 'cliente_com_projeto', 'tem_horas'); '' se nao houver. As guardas da migration 011
  (Blocos do Pedro) usam o HINT como codigo da regra, para a tela escolher a mensagem e o caminho. }
function PgHint(const E: Exception): string;

{ Valor Variant (NULL ou nao) como texto; '' para NULL. }
function VarText(const AValue: Variant): string;

{ Diagnostico do erro de banco para o LOG (nunca para o cliente): objeto "pg" (sqlstate, severity, message, detail,
  hint, schema, table, column, datatype, constraint, where, position, internal_query) e "fd" (kind, codigo e o SQL,
  cortado; os Params NUNCA, porque levam valores). O DETAIL do Postgres traz valores ("Key (cpf)=(123)", "Failing row
  contains (...)"): sai com os valores trocados por ***. nil se a excecao nao for do FireDAC. Quem chama libera. }
function DbDiagnostics(const E: Exception): TJSONObject;

implementation

uses
  System.Variants,
  System.TypInfo,
  System.RegularExpressions,
  FireDAC.Stan.Error,
  FireDAC.Phys.PGWrapper,
  TramoRequestCtxU,
  TramoUtilU;

procedure BeginIdentity(const ADb: IFwkDatabase; const ATx: IFwkTransaction; const AUserId: string);
var
  LRows: TFwkRowSet;
begin
  if not IsUuid(AUserId) then
    raise ETramoHttp.Create(401, 'AUTH-ID', 'Identidade invalida');
  ADb.Execute('SET LOCAL ROLE authenticated', nil, ATx);
  { is_local = true: os claims somem no fim da transacao e nao vazam para a proxima requisicao da conexao. }
  LRows := ADb.Query(
    'SELECT set_config(''request.jwt.claim.sub'', :sub, true) AS sub, ' +
    'set_config(''request.jwt.claim.role'', ''authenticated'', true) AS role',
    [TFwkParam.Create('sub', AUserId)], ATx);
  LRows.Free;
end;

procedure RunIn(const ADb: IFwkDatabase; const AUserId: string; const AAsUser: Boolean; const AProc: TTxProc);
var
  LTx: IFwkTransaction;
  LStart, LAcquired: Int64;
begin
  { Diagnostico: a espera pelo pool (BeginTransaction) e o tempo total no banco vao para a linha de acesso; o estagio
    mostra ao vigia onde um pedido pendurado esta. }
  LStart := NowTicks;
  LAcquired := 0;
  CtxSetStage(tsDbAcquire);
  try
    LTx := ADb.BeginTransaction;
    LAcquired := NowTicks;
    try
      CtxSetStage(tsDb);
      if AAsUser then
        BeginIdentity(ADb, LTx, AUserId);
      AProc(LTx);
      CtxSetStage(tsDbCommit);
      ADb.Commit(LTx);
    except
      try
        if LTx.IsActive then
          ADb.Rollback(LTx);
      except
        { o erro original e o que importa }
      end;
      raise;
    end;
  finally
    if LAcquired = 0 then
      LAcquired := NowTicks;
    CtxAddDb(TicksToMs(LAcquired - LStart), TicksToMs(NowTicks - LStart));
    CtxSetStage(tsRender);
  end;
end;

procedure RunAsUser(const ADb: IFwkDatabase; const AUserId: string; const AProc: TTxProc);
begin
  RunIn(ADb, AUserId, True, AProc);
end;

procedure RunAsAdmin(const ADb: IFwkDatabase; const AProc: TTxProc);
begin
  RunIn(ADb, '', False, AProc);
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

function VarText(const AValue: Variant): string;
begin
  if VarIsNull(AValue) or VarIsEmpty(AValue) then
    Result := ''
  else
    Result := VarToStr(AValue);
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
    AddText(LPg, 'schema', LErr.SchemaName);
    AddText(LPg, 'table', LErr.TableName);
    AddText(LPg, 'column', LErr.ColumnName);
    AddText(LPg, 'datatype', LErr.TypeName);
    AddText(LPg, 'constraint', LErr.ConstraintName);
    { "where": a pilha do PL/pgSQL (funcao e linha do gatilho que levantou o erro). }
    AddText(LPg, 'where', LErr.Context, 2000);
    if LErr.Position > 0 then
      LPg.AddPair('position', TJSONNumber.Create(LErr.Position));
    AddText(LPg, 'internal_query', LErr.InternalQuery, 1000);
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
