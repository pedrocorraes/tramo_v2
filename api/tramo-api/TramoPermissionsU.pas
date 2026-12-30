unit TramoPermissionsU;

// Tabela de permissoes do SERVIDOR (decisao D3: a v1 replica o comportamento atual da UI).
//
// O banco ja impoe a maior parte pelas policies (RLS) e pelas guardas por papel. Esta tabela cobre so o que a UI
// restringe e o banco NAO restringe: sem ela, a UI seria a unica barreira e qualquer cliente HTTP passaria por cima.
// Para deixar uma regra mais granular depois, basta mudar a linha dela aqui.
//
// O papel vem do banco (public.has_role -> profiles.role de quem esta logado), nunca do token nem do corpo.

interface

uses
  Fwk.Database;

type
  TTramoRule = (
    rlNone,          // sem regra extra: vale so o que o banco decide
    rlTeamArchived,  // ver a lista de arquivados (a aba Arquivados da tela de Equipe, rota manager+)
    rlTeamPresence,  // bloco "Equipe agora"
    rlSectorsWrite,  // criar, editar e apagar setores e suas colunas
    rlPeopleDetails, // aniversarios de clientes e integrantes de projetos (alem da equipe)
    rlOfficeConfig,  // horario de funcionamento e cores das pessoas no calendario
    rlClientsWrite,  // criar, editar, arquivar e apagar cliente (a rota /clients da UI e manager+; o banco deixa o team)
    rlProjectsManage,// criar e apagar projeto, e as leituras e acoes da gestao sobre ele (a UI e manager+)
    rlProjectsEdit,  // editar as informacoes do projeto: a gestao e o Coordenador (team), Item 306 e Bloco 8 do Item 305. O que
                     // e so da gestao (arquivar, perdido, status, funil, cliente, categoria, valor, margem, modelo) a guarda
                     // guard_projects_gestao_columns do banco recusa para o team, com a mensagem dela
    rlProposals,     // ver e gravar o CONTEUDO da proposta e fechar contrato (decisao do Pedro, 16/10/2026; o banco so isola)
    rlRecurrenceAll, // estender as series de repeticao de OUTRAS pessoas (abaixo de manager so as proprias: o banco so aceita avulsa criada para si)
    rlTemplatesWrite,// criar, editar, apagar, duplicar, ocultar e ordenar MODELOS (de projeto, de briefing e de obra): as telas sao manager+; o banco deixa qualquer papel do escritorio
    rlBriefingsManage,// apagar briefing (a lista de Briefings e manager+; o banco deixa o team apagar)
    rlFinance,       // o financeiro inteiro (lancamentos, orcamentos, metas, configuracao, margens): owner e admin, como as policies; sem esta regra o manager receberia lista vazia em vez de 403
    rlOfficeBrand,   // enviar o logo do escritorio (a tela Configuracoes e owner/admin; o bucket nao tinha dono)
    rlGuestsManage,  // convidar, listar (com o link), revogar e reativar convidados do portal: a UI e manager+; o banco deixa qualquer pessoa do escritorio
    rlOfficeOwner    // o consumo do plano (a aba de Configuracoes, como a de Assinatura, e so do Socio Titular)
  );

{ Papeis aceitos pela regra, separados por virgula (vazio = qualquer um). }
function RuleRoles(const ARule: TTramoRule): string;

function HasRule(const ATx: IFwkTransaction; const ARule: TTramoRule): Boolean;

{ 403 FORBIDDEN se a pessoa logada nao tem o papel exigido. Chamar DENTRO de RunAsUser, com a mesma ATx. }
procedure RequireRule(const ATx: IFwkTransaction; const ARule: TTramoRule);

implementation

uses
  System.SysUtils,
  TramoGlobalsU,
  TramoDbU,
  TramoUtilU;

const
  RULE_ROLES: array[TTramoRule] of string = (
    '',                         // rlNone
    'owner,admin,manager',      // rlTeamArchived
    'owner,admin,manager',      // rlTeamPresence
    'owner,admin,manager',      // rlSectorsWrite
    'owner,admin,manager',      // rlPeopleDetails
    'owner,admin,manager',      // rlOfficeConfig
    'owner,admin,manager',      // rlClientsWrite
    'owner,admin,manager',      // rlProjectsManage
    'owner,admin,manager,team', // rlProjectsEdit
    'owner,admin,manager',
    'owner,admin,manager',
    'owner,admin,manager',
    'owner,admin,manager',
    'owner,admin',
    'owner,admin',
    'owner,admin,manager',
    'owner'
  );

function RuleRoles(const ARule: TTramoRule): string;
begin
  Result := RULE_ROLES[ARule];
end;

function HasRule(const ATx: IFwkTransaction; const ARule: TTramoRule): Boolean;
var
  LRow: TFwkRow;
begin
  if RULE_ROLES[ARule] = '' then
    Exit(True);
  Result := False;
  if GDb.QueryOne('SELECT CAST(public.has_role(string_to_array(:roles, '','')) AS text) AS ok',
    [TFwkParam.Create('roles', RULE_ROLES[ARule])], LRow, ATx) then
    try
      Result := SameText(VarText(LRow['ok']), 'true');
    finally
      LRow.Free;
    end;
end;

procedure RequireRule(const ATx: IFwkTransaction; const ARule: TTramoRule);
begin
  if not HasRule(ATx, ARule) then
    raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
end;

end.
