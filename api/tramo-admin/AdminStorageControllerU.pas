unit AdminStorageControllerU;

// Arquivos dos clientes, na pagina Armazenamento e backup do painel (migration 020). A regra fica em AdminStorageU.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/storage')]
  [MVCSwagAuthentication]
  TAdminStorageController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Arquivos', 'mode (disk|external), config (sem o segredo), usage (disco e externo), check, transfers, can.', 'getStorage')]
    [MVCSwagResponses(200, 'Situa'#$00E7#$00E3'o atual')]
    procedure GetStorage;

    [MVCPath('')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Arquivos', 'Grava o armazenamento externo: provider (r2, b2, s3), endpoint, region, bucket, prefix, key_id, secret.', 'saveStorage')]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-STORAGE)', TAdminErrorResponse)]
    procedure SaveConfig;

    [MVCPath('/check')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Arquivos', 'Pede o teste de conex'#$00E3'o; o resultado aparece no GET.', 'checkStorage')]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    procedure Check;

    [MVCPath('/transfers')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Arquivos', 'Pede uma transfer'#$00EA'ncia: direction = to_external, to_disk, delete_disk ou delete_external.', 'createStorageTransfer')]
    [MVCSwagResponses(201, 'O mesmo do GET')]
    [MVCSwagResponses(422, 'N'#$00E3'o pode agora (VAL-STORAGE)', TAdminErrorResponse)]
    procedure CreateTransfer;

    [MVCPath('/transfers/($id)/cancel')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Arquivos', 'Cancela a transfer'#$00EA'ncia em andamento.', 'cancelStorageTransfer')]
    [MVCSwagParam(plPath, 'id', 'Identificador', ptInteger, True)]
    [MVCSwagResponses(200, 'O mesmo do GET')]
    procedure Cancel;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminUtilU,
  AdminStorageU;

procedure TAdminStorageController.GetStorage;
begin
  try
    Authenticate;
    RenderDataText(200, StoragePageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminStorageController.SaveConfig;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      SaveStorageConfig(LBody, LMe.Username, ClientIp);
      RenderDataText(200, StoragePageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminStorageController.Check;
var
  LMe: TAdminUser;
begin
  try
    LMe := Authenticate;
    RequestStorageCheck(LMe.Username, ClientIp);
    RenderDataText(200, StoragePageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminStorageController.CreateTransfer;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      RequestTransfer(JStr(LBody, 'direction'), LMe.Username, ClientIp);
      RenderDataText(201, StoragePageJson);
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminStorageController.Cancel;
var
  LMe: TAdminUser;
begin
  try
    LMe := Authenticate;
    CancelTransfer(PathId('id'), LMe.Username, ClientIp);
    RenderDataText(200, StoragePageJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
