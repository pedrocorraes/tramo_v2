unit AdminUsersControllerU;

// Usuarios do painel (Sistema > Usuarios, migration 016): lista, criar com senha temporaria, gerar outra senha
// temporaria, mudar o nome, desativar e reativar. A regra fica em AdminAuthU. Senha temporaria aparece UMA vez, na
// resposta de quem criou ou gerou; no banco so o hash, e na auditoria nunca.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  MVCFramework.Swagger.Commons,
  AdminControllerU,
  AdminSwaggerU;

type
  [MVCPath('/admin-api/v1/users')]
  [MVCSwagAuthentication]
  TAdminUsersController = class(TAdminBaseController)
  public
    [MVCPath('')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Os usu'#$00E1'rios do painel: login, nome, ativo, se ainda est'#$00E1' com senha tempor'#$00E1'ria (must_change_password), ' +
      #$00FA'ltimo acesso, quem criou e is_me (voc'#$00EA').', 'listUsers')]
    [MVCSwagResponses(200, 'Lista de usu'#$00E1'rios')]
    procedure ListUsers;

    [MVCPath('')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Cria um usu'#$00E1'rio com senha tempor'#$00E1'ria (temporary_password, mostrada s'#$00F3' nesta resposta). ' +
      'No primeiro acesso a pessoa troca a senha; at'#$00E9' l'#$00E1', as rotas respondem 403 PASSWORD-CHANGE-REQUIRED.', 'createUser')]
    [MVCSwagParam(plBody, 'body', 'Login e nome', TPanelUserBody, ptNotDefined, True)]
    [MVCSwagResponses(201, 'data: user, temporary_password')]
    [MVCSwagResponses(409, 'Login j'#$00E1' existe (DUP-USER)', TAdminErrorResponse)]
    [MVCSwagResponses(422, 'Dados inv'#$00E1'lidos (VAL-USER)', TAdminErrorResponse)]
    procedure CreateUser;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Muda o nome e/ou ativo. Desativar derruba as sess'#$00F5'es e impede o login; ningu'#$00E9'm desativa a si mesmo (422 USER-SELF). O login n'#$00E3'o muda.', 'updateUser')]
    [MVCSwagParam(plPath, 'id', 'Identificador do usu'#$00E1'rio', ptInteger, True)]
    [MVCSwagParam(plBody, 'body', 'display_name e/ou active', TPanelUserBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'O usu'#$00E1'rio')]
    [MVCSwagResponses(404, 'N'#$00E3'o existe (USER-NOT-FOUND)', TAdminErrorResponse)]
    procedure UpdateUser;

    [MVCPath('/($id)/reset-password')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Gera uma senha tempor'#$00E1'ria nova (temporary_password, mostrada s'#$00F3' nesta resposta), derruba as sess'#$00F5'es da pessoa e pede a troca no pr'#$00F3'ximo acesso. ' +
      'A pr'#$00F3'pria senha n'#$00E3'o (422 USER-SELF: use POST /auth/password).', 'resetUserPassword')]
    [MVCSwagParam(plPath, 'id', 'Identificador do usu'#$00E1'rio', ptInteger, True)]
    [MVCSwagResponses(200, 'data: user, temporary_password')]
    [MVCSwagResponses(404, 'N'#$00E3'o existe (USER-NOT-FOUND)', TAdminErrorResponse)]
    procedure ResetPassword;

    [MVCPath('/($id)/reset-two-factor')]
    [MVCHTTPMethod([httpPOST])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Para quem perdeu o celular: desliga a confirma'#$00E7#$00E3'o em duas etapas da pessoa e derruba as sess'#$00F5'es. A pr'#$00F3'pria n'#$00E3'o (422 USER-SELF).', 'resetUserTwoFactor')]
    [MVCSwagParam(plPath, 'id', 'Identificador do usu'#$00E1'rio', ptInteger, True)]
    [MVCSwagResponses(200, 'O usu'#$00E1'rio')]
    [MVCSwagResponses(409, 'J'#$00E1' estava desligada (TWO-FACTOR-OFF)', TAdminErrorResponse)]
    procedure ResetTwoFactor;

    [MVCPath('/two-factor-policy')]
    [MVCHTTPMethod([httpGET])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Exigir a confirma'#$00E7#$00E3'o em duas etapas de todos: required, updated_at, updated_by e users_without (ativos que ainda n'#$00E3'o ligaram).', 'twoFactorPolicy')]
    [MVCSwagResponses(200, 'A regra')]
    procedure GetPolicy;

    [MVCPath('/two-factor-policy')]
    [MVCHTTPMethod([httpPUT])]
    [MVCSwagSummary('Usu'#$00E1'rios', 'Liga ou desliga a exig'#$00EA'ncia. S'#$00F3' exige quem j'#$00E1' usa (422 TWO-FACTOR-FIRST). Quem n'#$00E3'o ligou passa a ver s'#$00F3' a tela de ligar.', 'setTwoFactorPolicy')]
    [MVCSwagParam(plBody, 'body', 'required', TTwoFactorPolicyBody, ptNotDefined, True)]
    [MVCSwagResponses(200, 'A regra')]
    procedure PutPolicy;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  AdminAuthU,
  AdminTwoFactorU,
  AdminUtilU;

function WithTemp(const AUserJson, ATemp: string): TJSONObject;
begin
  Result := TJSONObject.Create;
  try
    Result.AddPair('user', TJSONObject.ParseJSONValue(AUserJson));
    Result.AddPair('temporary_password', ATemp);
  except
    Result.Free;
    raise;
  end;
end;

procedure TAdminUsersController.ListUsers;
var
  LMe: TAdminUser;
begin
  try
    LMe := Authenticate;
    RenderDataText(200, PanelUsersJson(LMe.Id));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsersController.CreateUser;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LTemp: string;
  LId: Int64;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LBody := ReadBody;
      LId := CreatePanelUser(JStr(LBody, 'username'), JStr(LBody, 'display_name'), LMe, ClientIp, LTemp);
      RenderCreated(WithTemp(PanelUserJson(LId, LMe.Id), LTemp));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsersController.UpdateUser;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
  LId: Int64;
begin
  LBody := nil;
  try
    try
      LMe := Authenticate;
      LId := PathId('id');
      LBody := ReadBody;
      UpdatePanelUser(LId, LBody, LMe, ClientIp);
      RenderDataText(200, PanelUserJson(LId, LMe.Id));
    except
      on E: Exception do
        RenderException(E);
    end;
  finally
    LBody.Free;
  end;
end;

procedure TAdminUsersController.ResetPassword;
var
  LMe: TAdminUser;
  LId: Int64;
  LTemp: string;
begin
  try
    LMe := Authenticate;
    LId := PathId('id');
    LTemp := ResetPanelUserPassword(LId, LMe, ClientIp);
    RenderOk(WithTemp(PanelUserJson(LId, LMe.Id), LTemp));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsersController.ResetTwoFactor;
var
  LMe: TAdminUser;
  LId: Int64;
begin
  try
    LMe := Authenticate;
    LId := PathId('id');
    ResetPanelUserTwoFactor(LId, LMe, ClientIp);
    RenderDataText(200, PanelUserJson(LId, LMe.Id));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsersController.GetPolicy;
begin
  try
    Authenticate;
    RenderDataText(200, TwoFactorPolicyJson);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TAdminUsersController.PutPolicy;
var
  LMe: TAdminUser;
  LBody: TJSONObject;
begin
  LBody := nil;
  try
    LMe := Authenticate;
    LBody := ReadBody;
    if not (JVal(LBody, 'required') is TJSONBool) then
      raise EAdminHttp.Create(422, 'VAL-USER', Pt('required precisa ser true ou false.'));
    SetTwoFactorPolicy(TJSONBool(JVal(LBody, 'required')).AsBoolean, LMe, ClientIp);
    RenderDataText(200, TwoFactorPolicyJson);
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

end.
