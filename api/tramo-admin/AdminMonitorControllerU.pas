unit AdminMonitorControllerU;

// Pagina Monitor e alertas do painel (migration 027). A regra fica em AdminMonitorU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/monitor')]
  [MVCSwagAuthentication]
  TAdminMonitorController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Monitor', 'settings, checks (a '#$00FA'ltima leitura de cada item), open (alertas abertos), history (os '#$00FA'ltimos 100 fechados e os ' +
      'acontecimentos), blocks (endere'#$00E7'os bloqueados), email_real e environment.', 'getMonitor')]
    [MVCSwagResponses(200, 'settings, checks, open, history, email_real, environment')]
    procedure GetMonitor;

    [MVCPath('/summary')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Monitor', 'Quantos alertas abertos (open) e quantos cr'#$00ED'ticos (critical), para o menu.', 'getMonitorSummary')]
    [MVCSwagResponses(200, 'open, critical')]
    procedure GetSummary;

    [MVCPath('')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Monitor', 'Grava enabled, alert_email, min_severity (warning|critical), repeat_hours, notify_actions, disk_percent, cert_days, ' +
      'login_failures, login_block, login_block_after e login_block_hours.', 'saveMonitorSettings')]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-MONITOR)', TAdminErrorResponse)]
    procedure SaveSettings;

    [MVCPath('/run')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Monitor', 'Confere agora o lado do painel e envia o que houver para avisar. A leitura do servidor continua a cada 3 minutos.', 'runMonitor')]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    procedure RunNow;

    [MVCPath('/test')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Monitor', 'Envia um e-mail de teste ao endere'#$00E7'o gravado.', 'testMonitorEmail')]
    [MVCSwagResponses(200, 'sent')]
    [MVCSwagResponses(422, 'Sem e-mail gravado (VAL-MONITOR)', TAdminErrorResponse)]
    [MVCSwagResponses(502, 'O e-mail n'#$00E3'o saiu (MONITOR-EMAIL)', TAdminErrorResponse)]
    procedure SendTest;

    [MVCPath('/alerts/($id)/ack')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Monitor', 'Marca o alerta como ciente: ele para de ser lembrado por e-mail e fecha sozinho quando a situa'#$00E7#$00E3'o se resolver.', 'ackMonitorAlert')]
    [MVCSwagParam(plPath, 'id', 'Identificador do alerta', ptInteger, True)]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(404, 'N'#$00E3'o est'#$00E1' aberto (MONITOR-ALERT-NOT-FOUND)', TAdminErrorResponse)]
    procedure AckAlert;

    [MVCPath('/blocks/release')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Monitor', 'Libera um endere'#$00E7'o bloqueado por senhas erradas (ip) e zera a conta dele.', 'releaseLoginBlock')]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(404, 'N'#$00E3'o est'#$00E1' bloqueado (MONITOR-BLOCK-NOT-FOUND)', TAdminErrorResponse)]
    procedure ReleaseBlock;

    [MVCPath('/pass')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Monitor', 'Passe (pass) e validade (expires_at) para consultar o medidor de desempenho, um programa '#$00E0' parte, em /medidor/v1. ' +
      'Vale 12 horas, mesmo que esta API pare.', 'getMeterPass')]
    [MVCSwagResponses(200, 'pass, expires_at')]
    [MVCSwagResponses(503, 'Medidor n'#$00E3'o configurado (METER-OFF)', TAdminErrorResponse)]
    procedure GetMeterPass;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminLoginBlockU,
  AdminMonitorU,
  AdminUtilU;

procedure TAdminMonitorController.GetMonitor;
begin
  try
    Authenticate;
    RenderDataText(200, MonitorPageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminMonitorController.GetMeterPass;
begin
  try
    Authenticate;
    RenderDataText(200, MeterPassJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminMonitorController.GetSummary;
begin
  try
    Authenticate;
    RenderDataText(200, MonitorSummaryJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminMonitorController.SaveSettings;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      SaveMonitorSettings(LBody, LMe.Username, ClientIp);
      RenderDataText(200, MonitorPageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminMonitorController.RunNow;
begin
  try
    Authenticate;
    RunMonitor;
    RenderDataText(200, MonitorPageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminMonitorController.SendTest;
var
  LMe: TAdminUser;
begin
  try
    LMe := Authenticate;
    SendMonitorTest(LMe.Username, ClientIp);
    RenderDataText(200, '{"sent":true}');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminMonitorController.AckAlert;
var
  LMe: TAdminUser;
begin
  try
    LMe := Authenticate;
    AckMonitorAlert(PathId('id'), LMe.Username, ClientIp);
    RenderDataText(200, MonitorPageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminMonitorController.ReleaseBlock;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LIp: string;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      LIp := Copy(Trim(JStr(LBody, 'ip')), 1, 64);
      ReleaseLoginBlock(LIp, LMe.Username, ClientIp);
      ClearAttempts('ip:' + LIp);
      RenderDataText(200, MonitorPageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

end.
