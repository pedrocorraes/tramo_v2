unit AdminLoginBlockU;

// Bloqueio automatico do endereco (IP) que erra demais a senha do painel (migration 036). Soma-se aos limites curtos de
// AdminAuthU (5 erros em 5 minutos): aqui e quem insiste por horas. Vale so para entrar; quem ja esta dentro continua.
// Nunca bloqueia endereco interno nem um de onde alguem entrou nos ultimos 30 dias (funcao login_ip_blockable).

interface

{ Segundos que faltam do bloqueio deste endereco (0 = livre). Conta a tentativa. }
function LoginBlockedSeconds(const AIp: string): Integer;

{ Depois de uma tentativa recusada: bloqueia se o endereco passou do limite. Uma falha aqui nunca impede a entrada. }
procedure BlockIfInsisting(const AIp: string);

{ Os bloqueios que estao valendo, em JSON. }
function LoginBlocksJson: string;

{ Libera e zera a conta do endereco. 404 MONITOR-BLOCK-NOT-FOUND. }
procedure ReleaseLoginBlock(const ABlockedIp, AUser, AIp: string);

{ "40 segundos", "15 minutos", "23 horas": o tempo de espera de quem foi barrado. }
function WaitText(const ASeconds: Integer): string;

implementation

uses
  System.SysUtils,
  Fwk.Database,
  AdminDbU,
  AdminGlobalsU,
  AdminUtilU;

const
  REFUSED = '(''login_failed'', ''login_throttled'', ''two_factor_failed'', ''two_factor_throttled'')';

function LoginBlockedSeconds(const AIp: string): Integer;
begin
  Result := StrToIntDef(QueryScalar('UPDATE login_blocks SET hits = LEAST(hits, 1000000) + 1 WHERE ip = :ip AND until_at > now() ' +
    'RETURNING CAST(CAST(ceil(EXTRACT(EPOCH FROM until_at - now())) AS integer) AS text)', [PTxt('ip', AIp)]), 0);
end;

procedure BlockIfInsisting(const AIp: string);
begin
  try
    RunTx(
      procedure(const ATx: IFwkTransaction)
      var
        LAttempts: string;
      begin
        { duas tentativas juntas: a segunda ja encontra o bloqueio valendo e nao registra de novo }
        LAttempts := QueryScalar('INSERT INTO login_blocks (ip, attempts, until_at) ' +
          'SELECT :ip, x.n, now() + s.login_block_hours * interval ''1 hour'' FROM monitor_settings s, LATERAL (' +
          'SELECT CAST(count(*) AS integer) AS n FROM admin_audit a WHERE a.ip = :ip2 AND a.action IN ' + REFUSED + ' AND a.at > ' +
          'GREATEST(now() - interval ''1 hour'', (SELECT b.released_at FROM login_blocks b WHERE b.ip = :ip3))) x ' +
          'WHERE s.id = 1 AND s.login_block AND x.n >= s.login_block_after AND login_ip_blockable(:ip4) ' +
          'ON CONFLICT (ip) DO UPDATE SET attempts = EXCLUDED.attempts, hits = 0, blocked_at = now(), until_at = EXCLUDED.until_at, ' +
          'released_at = NULL WHERE login_blocks.until_at <= now() RETURNING CAST(attempts AS text)',
          [PTxt('ip', AIp), PTxt('ip2', AIp), PTxt('ip3', AIp), PTxt('ip4', AIp)], ATx);
        if LAttempts = '' then
          Exit;
        AuditAdd(ATx, '-', 'login_blocked', 'login_blocks', AIp, AIp, '{"attempts":' + LAttempts + ',"until":' + JsonQuote(QueryScalar(
          'SELECT to_char(until_at AT TIME ZONE ''America/Sao_Paulo'', ''DD/MM "as" HH24:MI'') FROM login_blocks WHERE ip = :ip',
          [PTxt('ip', AIp)], ATx)) + '}');
        GDb.Execute('DELETE FROM login_blocks WHERE until_at < now() - interval ''30 days''', nil, ATx);
      end);
  except
    on E: Exception do
      if GLog <> nil then
        GLog.Warn('bloqueio de endereco: ' + E.Message);
  end;
end;

function LoginBlocksJson: string;
begin
  Result := QueryJsonRows('SELECT CAST(json_build_object(''ip'', ip, ''attempts'', attempts, ''hits'', hits, ''blocked_at'', ' + SqlIso('blocked_at') +
    ', ''until_at'', ' + SqlIso('until_at') + ') AS text) AS j FROM login_blocks WHERE until_at > now() ORDER BY blocked_at DESC LIMIT 200', nil);
end;

procedure ReleaseLoginBlock(const ABlockedIp, AUser, AIp: string);
begin
  RunTx(
    procedure(const ATx: IFwkTransaction)
    begin
      if QueryScalar('UPDATE login_blocks SET until_at = now(), released_at = now() WHERE ip = :ip AND until_at > now() RETURNING ip',
        [PTxt('ip', ABlockedIp)], ATx) = '' then
        raise EAdminHttp.Create(404, 'MONITOR-BLOCK-NOT-FOUND', 'Esse endere'#$00E7'o n'#$00E3'o est'#$00E1' mais bloqueado.');
      AuditAdd(ATx, AUser, 'monitor.unblock', 'login_blocks', ABlockedIp, AIp, '{}');
    end);
end;

function WaitText(const ASeconds: Integer): string;
begin
  if ASeconds < 120 then
    Result := IntToStr(ASeconds) + ' segundos'
  else if ASeconds < 7200 then
    Result := IntToStr((ASeconds + 59) div 60) + ' minutos'
  else
    Result := IntToStr((ASeconds + 3599) div 3600) + ' horas';
end;

end.
