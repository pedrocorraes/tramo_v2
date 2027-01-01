unit AdminCommsU;

// Comunicacoes: os contatos da equipe, os e-mails automaticos ao cliente e os avisos internos, num lugar so (vista
// communications, migration 040). So leitura: a resposta de um contato e gravada por AdminUsageU.SetContactReply.

interface

type
  TCommsFilter = record
    FromDay, ToDay: string;   // aaaa-mm-dd, no dia de Brasilia
    Source: string;           // '', contact, automatic, internal
    Situation: string;        // '', waiting, replied, no_answer, other, sent, pending, failed
    Channel: string;          // '', email, phone, other
    ByUser: string;
    Query: string;            // escritorio, assunto ou e-mail
    Page: Integer;            // de 1 em diante
  end;

{ total, summary (do periodo, sem os outros filtros), users, items (10 por pagina). 422 VAL-COMMS. }
function CommunicationsJson(const AFilter: TCommsFilter): string;
{ O e-mail como saiu: subject, html, to_email, at, status. 404 NOT-FOUND. }
function CommunicationEmailJson(const AId: Int64): string;

implementation

uses
  System.SysUtils,
  Fwk.Database,
  AdminDbU,
  AdminUtilU;

const
  PAGE_SIZE = 10;
  PERIOD_SQL = 'x.at >= CAST(CAST(:d1 AS date) AS timestamp) AT TIME ZONE ''America/Sao_Paulo'' ' +
    'AND x.at < CAST(CAST(:d2 AS date) + 1 AS timestamp) AT TIME ZONE ''America/Sao_Paulo''';

function IsDay(const AText: string): Boolean;
var
  LDate: TDateTime;
begin
  Result := (Length(AText) = 10) and (AText[5] = '-') and (AText[8] = '-') and
    TryEncodeDate(StrToIntDef(Copy(AText, 1, 4), 0), StrToIntDef(Copy(AText, 6, 2), 0), StrToIntDef(Copy(AText, 9, 2), 0), LDate);
end;

function SituationSql(const ASituation: string): string;
begin
  if ASituation = '' then
    Result := ''
  else if ASituation = 'replied' then
    Result := ' AND x.situation IN (''answered'', ''interested'', ''not_interested'')'
  else if (ASituation = 'waiting') or (ASituation = 'no_answer') or (ASituation = 'other') or (ASituation = 'sent') or
    (ASituation = 'pending') or (ASituation = 'failed') then
    Result := ' AND x.situation = ''' + ASituation + ''''
  else
    raise EAdminHttp.Create(422, 'VAL-COMMS', Pt('Situa\u00E7\u00E3o desconhecida.'));
end;

function CommunicationsJson(const AFilter: TCommsFilter): string;
var
  LWhere, LSummary, LUsers, LItems, LTotal: string;
  LPeriod, LParams: TArray<TFwkParam>;
begin
  if not IsDay(AFilter.FromDay) or not IsDay(AFilter.ToDay) or (AFilter.FromDay > AFilter.ToDay) then
    raise EAdminHttp.Create(422, 'VAL-COMMS', Pt('O per\u00EDodo n\u00E3o \u00E9 v\u00E1lido: confira as duas datas.'));
  LPeriod := [PTxt('d1', AFilter.FromDay), PTxt('d2', AFilter.ToDay)];
  LWhere := PERIOD_SQL + SituationSql(AFilter.Situation) +
    ' AND (:s = '''' OR x.source = :s2) AND (:c = '''' OR x.channel = :c2) AND (:u = '''' OR x.by_user = :u2) ' +
    'AND (:q = '''' OR strpos(lower(x.office_name || '' '' || x.subject || '' '' || x.to_email), lower(:q2)) > 0)';
  LParams := LPeriod + [PTxt('s', AFilter.Source), PTxt('s2', AFilter.Source), PTxt('c', AFilter.Channel),
    PTxt('c2', AFilter.Channel), PTxt('u', AFilter.ByUser), PTxt('u2', AFilter.ByUser), PTxt('q', AFilter.Query),
    PTxt('q2', AFilter.Query)];
  LSummary := QueryJsonText('SELECT CAST(jsonb_build_object(''contacts'', count(*) FILTER (WHERE source = ''contact''), ' +
    '''offices'', count(DISTINCT office_id) FILTER (WHERE source = ''contact''), ' +
    '''replied'', count(*) FILTER (WHERE situation IN (''answered'', ''interested'', ''not_interested'')), ' +
    '''interested'', count(*) FILTER (WHERE situation = ''interested''), ' +
    '''waiting'', count(*) FILTER (WHERE situation = ''waiting''), ' +
    '''no_answer'', count(*) FILTER (WHERE situation = ''no_answer''), ' +
    '''automatic'', count(*) FILTER (WHERE source = ''automatic''), ' +
    '''internal'', count(*) FILTER (WHERE source = ''internal''), ' +
    '''pending'', count(*) FILTER (WHERE situation = ''pending''), ' +
    '''failed'', count(*) FILTER (WHERE situation = ''failed'')) AS text) AS j FROM communications x WHERE ' + PERIOD_SQL, LPeriod);
  LUsers := QueryJsonRows('SELECT CAST(jsonb_build_object(''username'', y.by_user, ''name'', COALESCE(NULLIF((SELECT a.display_name ' +
    'FROM admin_users a WHERE a.username = lower(y.by_user)), ''''), y.by_user)) AS text) AS j ' +
    'FROM (SELECT DISTINCT by_user FROM office_contacts) y ORDER BY y.by_user', nil);
  LTotal := QueryScalar('SELECT CAST(count(*) AS text) FROM communications x WHERE ' + LWhere, LParams);
  LItems := QueryJsonRows('SELECT CAST(CASE WHEN x.source = ''contact'' THEN ' +
    '(SELECT contact_json(c) FROM office_contacts c WHERE c.id = x.id) ELSE jsonb_build_object(''id'', x.id, ''office_id'', x.office_id, ' +
    '''at'', x.at, ''subject'', x.subject, ''status'', x.situation, ''to_email'', x.to_email, ''error'', x.error) END ' +
    '|| jsonb_build_object(''source'', x.source, ''name'', x.office_name, ''email_id'', x.email_id) AS text) AS j ' +
    'FROM communications x WHERE ' + LWhere + ' ORDER BY x.at DESC, x.source, x.id DESC LIMIT ' + IntToStr(PAGE_SIZE) +
    ' OFFSET ' + IntToStr((AFilter.Page - 1) * PAGE_SIZE), LParams);
  Result := '{"page":' + IntToStr(AFilter.Page) + ',"page_size":' + IntToStr(PAGE_SIZE) + ',"total":' + LTotal + ',"summary":' +
    LSummary + ',"users":' + LUsers + ',"items":' + LItems + '}';
end;

function CommunicationEmailJson(const AId: Int64): string;
begin
  if QueryScalar('SELECT CAST(1 AS text) FROM email_outbox WHERE id = CAST(:i AS bigint) AND html <> ''''', [PNum('i', AId)]) = '' then
    raise EAdminHttp.Create(404, 'NOT-FOUND', Pt('E-mail n\u00E3o encontrado.'));
  Result := QueryJsonText('SELECT CAST(jsonb_build_object(''id'', id, ''subject'', subject, ''html'', html, ''to_email'', to_email, ' +
    '''at'', COALESCE(sent_at, created_at), ''status'', status) AS text) AS j FROM email_outbox WHERE id = CAST(:i AS bigint)',
    [PNum('i', AId)]);
end;

end.
