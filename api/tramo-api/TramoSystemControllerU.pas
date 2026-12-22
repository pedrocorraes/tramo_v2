unit TramoSystemControllerU;

// Saude da API. Publico (sem login): usado pelo HEALTHCHECK do container e pelo monitoramento.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api')]
  TSystemController = class(TTramoController)
  public
    [MVCPath('/health')]
    [MVCHTTPMethod([httpGET])]
    procedure Health;
  end;

implementation

uses
  System.SysUtils,
  System.StrUtils,
  System.JSON,
  TramoGlobalsU;

procedure TSystemController.Health;
var
  LData: TJSONObject;
  LDbOk: Boolean;
begin
  try
    LDbOk := GDb.Ping;
    LData := TJSONObject.Create;
    LData.AddPair('status', TJSONString.Create(IfThen(LDbOk, 'healthy', 'degraded')));
    LData.AddPair('db_ping', TJSONBool.Create(LDbOk));
    LData.AddPair('cache', GCacheDriverName);
    if LDbOk then
      RenderOk(LData)
    else
    begin
      LData.Free;
      RenderFail(HTTP_STATUS.ServiceUnavailable, 'DB-DOWN', 'Banco indisponivel');
    end;
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
