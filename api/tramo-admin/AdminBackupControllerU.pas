unit AdminBackupControllerU;

// Pagina Armazenamento e backup do painel (migration 018). A regra fica em AdminBackupU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/backup')]
  [MVCSwagAuthentication]
  TAdminBackupController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Backup', 'items (regra de cada tipo: database, files, redis, com last_run e last_ok_at), destinations (sem o segredo), ' +
      'runs (as '#$00FA'ltimas 30), alert_email, password_on_server e email_real.', 'getBackup')]
    [MVCSwagResponses(200, 'items, destinations, runs, alert_email, password_on_server, email_real')]
    procedure GetBackup;

    [MVCPath('')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Backup', 'Grava as regras: alert_email e items (item, enabled, frequency daily|weekly|monthly, destination_id ou null, ' +
      'keep_local_days, keep_remote_days).', 'saveBackupRules')]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-BACKUP)', TAdminErrorResponse)]
    procedure SaveRules;

    [MVCPath('/destinations')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Backup', 'Cadastra um destino: name, type (sftp, ftps, b2), host, port, username, folder, bucket, key_id, secret.', 'createBackupDestination')]
    [MVCSwagResponses(201, 'O mesmo do GET')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-BACKUP)', TAdminErrorResponse)]
    procedure CreateDestination;

    [MVCPath('/destinations/($id)')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Backup', 'Altera um destino; secret vazio mant'#$00E9'm o guardado.', 'updateBackupDestination')]
    [MVCSwagParam(plPath, 'id', 'Identificador do destino', ptInteger, True)]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(404, 'N'#$00E3'o existe (BACKUP-DESTINATION-NOT-FOUND)', TAdminErrorResponse)]
    procedure UpdateDestination;

    [MVCPath('/destinations/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    [MVCSwagSummary('Backup', 'Apaga um destino que nenhum tipo usa.', 'deleteBackupDestination')]
    [MVCSwagParam(plPath, 'id', 'Identificador do destino', ptInteger, True)]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(422, 'Em uso (VAL-BACKUP)', TAdminErrorResponse)]
    procedure DeleteDestination;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminBackupU;

procedure TAdminBackupController.GetBackup;
begin
  try
    Authenticate;
    RenderDataText(200, BackupPageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminBackupController.SaveRules;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      SaveBackupRules(LBody, LMe.Username, ClientIp);
      RenderDataText(200, BackupPageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminBackupController.CreateDestination;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      SaveBackupDestination(0, LBody, LMe.Username, ClientIp);
      RenderDataText(201, BackupPageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminBackupController.UpdateDestination;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      SaveBackupDestination(PathId('id'), LBody, LMe.Username, ClientIp);
      RenderDataText(200, BackupPageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminBackupController.DeleteDestination;
var
  LMe: TAdminUser;
begin
  try
    LMe := Authenticate;
    DeleteBackupDestination(PathId('id'), LMe.Username, ClientIp);
    RenderDataText(200, BackupPageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
