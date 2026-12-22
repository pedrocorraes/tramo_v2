unit TramoNotificationControllerU;

// Notificacoes da pessoa logada (sino do cabecalho). As linhas nascem por triggers do banco (notify_from_activity_log e
// companhia); aqui so se le, marca como lida e limpa. A policy so entrega e altera as notificacoes de quem pergunta.

interface

uses
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU;

type
  [MVCPath('/api/v1/notifications')]
  TNotificationsController = class(TTramoController)
  public
    // GET ?limit=20 (1 a 100) -> notificacoes mais novas primeiro, ja com o nome de quem agiu, o do projeto e os dos
    // responsaveis citados nas trocas de responsavel (o front de hoje resolve isso com 2 consultas extras)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure List;

    // GET -> { count } nao lidas (polling leve do badge)
    [MVCPath('/unread-count')]
    [MVCHTTPMethod([httpGET])]
    procedure UnreadCount;

    // POST -> marca todas como lidas
    [MVCPath('/read-all')]
    [MVCHTTPMethod([httpPOST])]
    procedure ReadAll;

    // DELETE -> apaga as ja lidas
    [MVCPath('/read')]
    [MVCHTTPMethod([httpDELETE])]
    procedure ClearRead;

    // POST -> marca uma como lida
    [MVCPath('/($id)/read')]
    [MVCHTTPMethod([httpPOST])]
    procedure MarkRead;
  end;

implementation

uses
  System.SysUtils,
  System.JSON,
  Fwk.Database,
  TramoQueryU,
  TramoPermissionsU,
  TramoUtilU;

const
  // Nome exibido de uma pessoa: nome completo, senao a parte do e-mail antes do @ (igual ao front de hoje).
  NAME_OF_ID = '(SELECT coalesce(NULLIF(q.full_name, ''''), NULLIF(split_part(q.email, ''@'', 1), '''')) ' +
    'FROM public.profiles q WHERE CAST(q.id AS text) = %s)';

function NameOrRemoved(const AIdExpr: string): string;
begin
  Result := 'CASE WHEN ' + AIdExpr + ' IS NULL THEN NULL ELSE coalesce(' + Format(NAME_OF_ID, [AIdExpr]) +
    ', CAST(:removed AS text)) END';
end;

procedure TNotificationsController.List;
var
  LCaller: TTramoCaller;
  LOld, LNew: string;
begin
  try
    LCaller := Authenticate;
    LOld := 'n.payload ->> ''old_assignee_id''';
    LNew := 'n.payload ->> ''new_assignee_id''';
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT n.id, n.office_id, n.recipient_id, n.event_type, n.task_id, n.task_title, n.project_id, ' +
      'NULLIF(btrim(coalesce(NULLIF(pr.nome_project, ''''), pr.title, '''')), '''') AS project_name, n.actor_id, ' +
      'CASE WHEN n.actor_id IS NULL THEN ''Sistema'' ELSE coalesce(' +
      Format(NAME_OF_ID, ['CAST(n.actor_id AS text)']) + ', CAST(:removed AS text)) END AS actor_name, ' +
      'CASE WHEN n.event_type IN (''assignee_changed'', ''checklist_item_assignee_changed'') THEN n.payload || ' +
      'jsonb_build_object(''old_assignee_name'', ' + NameOrRemoved(LOld) + ', ''new_assignee_name'', ' +
      NameOrRemoved(LNew) + ') ELSE n.payload END AS payload, n.is_read, n.created_at ' +
      'FROM public.notifications n LEFT JOIN public.projects pr ON pr.id = n.project_id ' +
      'WHERE n.recipient_id = auth.uid() AND n.office_id = public.get_my_office_id() ' +
      'ORDER BY n.created_at DESC LIMIT CAST(:lim AS integer)', 'x.created_at DESC'),
      [TFwkParam.Create('removed', Pt('Usu\u00e1rio Removido')),
       TFwkParam.Create('lim', QueryInt('limit', 20, 1, 100))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TNotificationsController.UnreadCount;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''count'', count(*)) AS text) AS j FROM public.notifications n ' +
      'WHERE n.recipient_id = auth.uid() AND n.office_id = public.get_my_office_id() AND n.is_read = false', nil));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TNotificationsController.ReadAll;
var
  LCaller: TTramoCaller;
  LUpdated: Integer;
begin
  try
    LCaller := Authenticate;
    LUpdated := ExecAsUser(LCaller.UserId, rlNone,
      'UPDATE public.notifications SET is_read = true WHERE recipient_id = auth.uid() AND is_read = false', nil);
    RenderOk(TJSONObject.Create.AddPair('updated', TJSONNumber.Create(LUpdated)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TNotificationsController.ClearRead;
var
  LCaller: TTramoCaller;
  LDeleted: Integer;
begin
  try
    LCaller := Authenticate;
    LDeleted := ExecAsUser(LCaller.UserId, rlNone,
      'DELETE FROM public.notifications WHERE recipient_id = auth.uid() AND is_read = true', nil);
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONNumber.Create(LDeleted)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TNotificationsController.MarkRead;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    { Notificacao de outra pessoa nao aparece para a policy: 404, sem revelar que existe. }
    RenderOk(JsonAsUserFound(LCaller.UserId, rlNone,
      'UPDATE public.notifications SET is_read = true WHERE id = CAST(:id AS uuid) AND recipient_id = auth.uid() ' +
      'RETURNING CAST(jsonb_build_object(''updated'', true) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
