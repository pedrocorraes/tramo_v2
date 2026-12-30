unit AdminSwaggerU;

// Classes so para documentar o corpo dos pedidos (e o erro) no Swagger: o "Try it out" mostra os campos de cada uma.
// Nao sao usadas em tempo de execucao: o corpo e lido como JSON nos controllers.

interface

uses
  System.Generics.Collections,
  MVCFramework.Swagger.Commons;

type
  TAdminErrorResponse = class
  private
    FSuccess: Boolean;
    FError: string;
    FCode: string;
    FRequestId: string;
  public
    [MVCSwagJSONSchemaField(stBoolean, 'success', 'Sempre false.', True)]
    property Success: Boolean read FSuccess write FSuccess;
    [MVCSwagJSONSchemaField(stString, 'error', 'Mensagem pronta para mostrar '#$00E0' pessoa.', True)]
    property Error: string read FError write FError;
    [MVCSwagJSONSchemaField(stString, 'code', 'C'#$00F3'digo da regra ou do erro, para a tela decidir o que fazer (ex.: DUP-PLAN, versao_imutavel, SESSION).', True)]
    property Code: string read FCode write FCode;
    [MVCSwagJSONSchemaField(stString, 'request_id', 'N'#$00FA'mero do pedido: informe ao desenvolvedor para achar o erro no log.', False)]
    property RequestId: string read FRequestId write FRequestId;
  end;

  TLoginBody = class
  private
    FUsername: string;
    FPassword: string;
  public
    [MVCSwagJSONSchemaField(stString, 'username', 'Nome de usu'#$00E1'rio (criado pelo comando --create-user).', True)]
    property Username: string read FUsername write FUsername;
    [MVCSwagJSONSchemaField(stString, 'password', 'Senha.', True)]
    property Password: string read FPassword write FPassword;
  end;

  TLoginCodeBody = class
  private
    FTicket: string;
    FCode: string;
  public
    [MVCSwagJSONSchemaField(stString, 'ticket', 'O bilhete que POST /auth/login devolveu (vale 5 minutos).', True)]
    property Ticket: string read FTicket write FTicket;
    [MVCSwagJSONSchemaField(stString, 'code', 'Os 6 n'#$00FA'meros do aplicativo ou um c'#$00F3'digo de reserva.', True)]
    property Code: string read FCode write FCode;
  end;

  TTwoFactorBody = class
  private
    FPassword: string;
    FCode: string;
  public
    [MVCSwagJSONSchemaField(stString, 'password', 'A senha de quem est'#$00E1' entrado (para come'#$00E7'ar a ligar e para desligar).', False)]
    property Password: string read FPassword write FPassword;
    [MVCSwagJSONSchemaField(stString, 'code', 'O c'#$00F3'digo do aplicativo (para confirmar, desligar e gerar c'#$00F3'digos de reserva).', False)]
    property Code: string read FCode write FCode;
  end;

  TTwoFactorPolicyBody = class
  private
    FRequired: Boolean;
  public
    [MVCSwagJSONSchemaField(stBoolean, 'required', 'true exige a confirma'#$00E7#$00E3'o em duas etapas de todos os usu'#$00E1'rios do painel.', True)]
    property Required: Boolean read FRequired write FRequired;
  end;

  TChangePasswordBody = class
  private
    FCurrent: string;
    FNew: string;
  public
    [MVCSwagJSONSchemaField(stString, 'current_password', 'Senha atual.', True)]
    property CurrentPassword: string read FCurrent write FCurrent;
    [MVCSwagJSONSchemaField(stString, 'new_password', 'Senha nova: 12 a 128 caracteres, com min'#$00FA'scula, mai'#$00FA'scula, n'#$00FA'mero e s'#$00ED'mbolo.', True)]
    property NewPassword: string read FNew write FNew;
  end;

  TBlingSkusBody = class
  private
    FMonthly: string;
    FAnnual: string;
  public
    [MVCSwagJSONSchemaField(stString, 'monthly', 'SKU do servi'#$00E7'o mensal no Bling. null tira.', False, True)]
    property Monthly: string read FMonthly write FMonthly;
    [MVCSwagJSONSchemaField(stString, 'annual', 'SKU do servi'#$00E7'o anual no Bling (vale para qualquer n'#$00FA'mero de parcelas). null tira.', False, True)]
    property Annual: string read FAnnual write FAnnual;
  end;

  TBlingSkuCheckBody = class
  private
    FSku: string;
  public
    [MVCSwagJSONSchemaField(stString, 'sku', 'O SKU a consultar no Bling.', True)]
    property Sku: string read FSku write FSku;
  end;

  // So um exemplo dos campos (cada integracao tem os seus: veja fields em GET /integrations/provider).
  TIntegrationValuesMap = class
  private
    FAccessToken: string;
    FNotificationUrl: string;
  public
    [MVCSwagJSONSchemaField(stString, 'access_token', 'Exemplo (Mercado Pago): o Access Token. Segredo: vazio n'#$00E3'o muda.', False)]
    property AccessToken: string read FAccessToken write FAccessToken;
    [MVCSwagJSONSchemaField(stString, 'notification_url', 'Exemplo: o endere'#$00E7'o dos avisos. null apaga.', False)]
    property NotificationUrl: string read FNotificationUrl write FNotificationUrl;
  end;

  TIntegrationValuesBody = class
  private
    FValues: TIntegrationValuesMap;
  public
    [MVCSwagJSONSchemaField(stObject, 'values', 'Campo -> valor. Texto grava; null apaga; em campo secreto, texto vazio n'#$00E3'o muda. Ex.: {"access_token": "APP_USR-...", "notification_url": null}.', True)]
    property Values: TIntegrationValuesMap read FValues write FValues;
  end;

  TIntegrationEnvBody = class
  private
    FEnvironment: string;
    FConfirmProduction: Boolean;
  public
    [MVCSwagJSONSchemaField(stString, 'environment', 'simulado (s'#$00F3' fora de produ'#$00E7#$00E3'o), homologacao ou producao.', True)]
    property Environment: string read FEnvironment write FEnvironment;
    [MVCSwagJSONSchemaField(stBoolean, 'confirm_production', 'Obrigat'#$00F3'rio ao trocar para producao.', False)]
    property ConfirmProduction: Boolean read FConfirmProduction write FConfirmProduction;
  end;

  TCouponBody = class
  private
    FCode: string;
    FDescription: string;
    FKind: string;
    FPercent: Double;
    FAmountCents: Integer;
    FDuration: string;
    FDurationCharges: Integer;
    FForMonthly: Boolean;
    FForAnnual: Boolean;
    FValidFrom: string;
    FValidUntil: string;
    FMaxRedemptions: Integer;
    FActive: Boolean;
    FPlanCodes: TArray<string>;
  public
    [MVCSwagJSONSchemaField(stString, 'code', 'C'#$00F3'digo que o S'#$00F3'cio digita (3 a 40: letras, n'#$00FA'meros, - e _; guardado em mai'#$00FA'sculas). N'#$00E3'o muda depois.', True)]
    property Code: string read FCode write FCode;
    [MVCSwagJSONSchemaField(stString, 'description', 'Descri'#$00E7#$00E3'o interna (at'#$00E9' 200).', False)]
    property Description: string read FDescription write FDescription;
    [MVCSwagJSONSchemaField(stString, 'kind', 'percent (percentual) ou fixed (valor fixo). N'#$00E3'o muda depois.', True)]
    property Kind: string read FKind write FKind;
    [MVCSwagJSONSchemaField(stNumber, 'percent', 'S'#$00F3' em percent: de 0,01 a 99 (duas casas).', False)]
    property Percent: Double read FPercent write FPercent;
    [MVCSwagJSONSchemaField(stInteger, 'amount_cents', 'S'#$00F3' em fixed: o desconto em centavos.', False)]
    property AmountCents: Integer read FAmountCents write FAmountCents;
    [MVCSwagJSONSchemaField(stString, 'duration', 'once (s'#$00F3' a primeira cobran'#$00E7'a), repeating (as N primeiras) ou forever (sempre). N'#$00E3'o muda depois.', True)]
    property Duration: string read FDuration write FDuration;
    [MVCSwagJSONSchemaField(stInteger, 'duration_charges', 'S'#$00F3' em repeating: em quantas cobran'#$00E7'as o desconto vale (2 a 120).', False)]
    property DurationCharges: Integer read FDurationCharges write FDurationCharges;
    [MVCSwagJSONSchemaField(stBoolean, 'for_monthly', 'Vale no mensal (padr'#$00E3'o true).', False)]
    property ForMonthly: Boolean read FForMonthly write FForMonthly;
    [MVCSwagJSONSchemaField(stBoolean, 'for_annual', 'Vale no anual (padr'#$00E3'o true).', False)]
    property ForAnnual: Boolean read FForAnnual write FForAnnual;
    [MVCSwagJSONSchemaField(stString, 'valid_from', 'Primeiro dia em que vale (AAAA-MM-DD, hor'#$00E1'rio de Bras'#$00ED'lia); vazio = j'#$00E1'.', False)]
    property ValidFrom: string read FValidFrom write FValidFrom;
    [MVCSwagJSONSchemaField(stString, 'valid_until', ''#$00DA'ltimo dia em que vale (inclusive); vazio = sem fim.', False)]
    property ValidUntil: string read FValidUntil write FValidUntil;
    [MVCSwagJSONSchemaField(stInteger, 'max_redemptions', 'Limite total de usos; vazio = sem limite. Cada escrit'#$00F3'rio usa uma vez.', False)]
    property MaxRedemptions: Integer read FMaxRedemptions write FMaxRedemptions;
    [MVCSwagJSONSchemaField(stBoolean, 'active', 'false = ningu'#$00E9'm mais usa (quem j'#$00E1' usou mant'#$00E9'm o desconto).', False)]
    property Active: Boolean read FActive write FActive;
    [MVCSwagJSONSchemaField(stArray, 'plan_codes', 'Planos em que vale; vazio = todos.', False)]
    property PlanCodes: TArray<string> read FPlanCodes write FPlanCodes;
  end;

  TPanelUserBody = class
  private
    FUsername: string;
    FDisplayName: string;
    FActive: Boolean;
  public
    [MVCSwagJSONSchemaField(stString, 'username', 'Login (3 a 60: letras min'#$00FA'sculas sem acento, n'#$00FA'meros, ponto, h'#$00ED'fen, sublinhado). S'#$00F3' ao criar; n'#$00E3'o muda.', False)]
    property Username: string read FUsername write FUsername;
    [MVCSwagJSONSchemaField(stString, 'display_name', 'Nome da pessoa (at'#$00E9' 80).', False)]
    property DisplayName: string read FDisplayName write FDisplayName;
    [MVCSwagJSONSchemaField(stBoolean, 'active', 'S'#$00F3' no PATCH: false desativa (derruba as sess'#$00F5'es), true reativa.', False)]
    property Active: Boolean read FActive write FActive;
  end;

  TPayChoiceBody = class
  private
    FPaymentMethod: string;
    FInstallments: Integer;
  public
    [MVCSwagJSONSchemaField(stString, 'payment_method', 'card, pix ou boleto (so as formas ligadas no painel).', True)]
    property PaymentMethod: string read FPaymentMethod write FPaymentMethod;
    [MVCSwagJSONSchemaField(stInteger, 'installments', 'Parcelas: so no plano anual, no cart'#$00E3'o.', False)]
    property Installments: Integer read FInstallments write FInstallments;
  end;

  TCouponCheckBody = class
  private
    FCode: string;
    FPlanCode: string;
    FCycle: string;
  public
    [MVCSwagJSONSchemaField(stString, 'code', 'O c'#$00F3'digo digitado.', True)]
    property Code: string read FCode write FCode;
    [MVCSwagJSONSchemaField(stString, 'plan_code', 'O plano escolhido.', True)]
    property PlanCode: string read FPlanCode write FPlanCode;
    [MVCSwagJSONSchemaField(stString, 'cycle', 'monthly ou annual.', True)]
    property Cycle: string read FCycle write FCycle;
  end;

  TEmailTemplateBody = class
  private
    FSubject: string;
    FHtml: string;
  public
    [MVCSwagJSONSchemaField(stString, 'subject', 'Assunto (uma linha, at'#$00E9' 200 caracteres). Aceita {{vari'#$00E1'vel}}.', True)]
    property Subject: string read FSubject write FSubject;
    [MVCSwagJSONSchemaField(stString, 'html', 'Corpo em HTML (at'#$00E9' 100.000 caracteres). Aceita {{vari'#$00E1'vel}} e blocos {{#if vari'#$00E1'vel}}...{{/if}}.', True)]
    property Html: string read FHtml write FHtml;
  end;

  TBlingReturnBody = class
  private
    FReturnUrl: string;
  public
    [MVCSwagJSONSchemaField(stString, 'return_url', 'O endere'#$00E7'o inteiro para onde o Bling devolveu o navegador (com code= e state=).', True)]
    property ReturnUrl: string read FReturnUrl write FReturnUrl;
  end;

  TBlingTestOrderBody = class
  private
    FPlanCode: string;
    FCycle: string;
  public
    [MVCSwagJSONSchemaField(stString, 'plan_code', 'C'#$00F3'digo do plano (com SKU do Bling no ciclo).', True)]
    property PlanCode: string read FPlanCode write FPlanCode;
    [MVCSwagJSONSchemaField(stString, 'cycle', 'monthly ou annual', True)]
    property Cycle: string read FCycle write FCycle;
  end;

  TCreatePlanBody = class
  private
    FCode: string;
    FName: string;
    FKind: string;
    FSort: Integer;
    FTargets: TArray<string>;
    FBlingSkus: TBlingSkusBody;
  public
    [MVCSwagJSONSchemaField(stString, 'code', 'C'#$00F3'digo do plano: min'#$00FA'sculas, n'#$00FA'meros, - e _, come'#$00E7'ando por letra (2 a 40). N'#$00E3'o muda depois.', True)]
    property Code: string read FCode write FCode;
    [MVCSwagJSONSchemaField(stString, 'name', 'Nome que o cliente v'#$00EA'.', True)]
    property Name: string read FName write FName;
    [MVCSwagJSONSchemaField(stString, 'kind', 'plan (plano) ou pack (pacote extra). Padr'#$00E3'o: plan.', False)]
    property Kind: string read FKind write FKind;
    [MVCSwagJSONSchemaField(stInteger, 'sort', 'Ordem na lista (menor primeiro).', False)]
    property Sort: Integer read FSort write FSort;
    [MVCSwagJSONSchemaField(stArray, 'targets', 'S'#$00F3' para pacote: c'#$00F3'digos dos planos em que ele pode ser comprado.', False)]
    property Targets: TArray<string> read FTargets write FTargets;
    [MVCSwagJSONSchemaField(stObject, 'bling_skus', 'SKU de cada ciclo no Bling (o c'#$00F3'digo do servi'#$00E7'o de l'#$00E1'), usado na nota fiscal. monthly e annual: texto ou null (tira). O servidor consulta o Bling e recusa SKU que n'#$00E3'o existe (BLING-SKU-NOT-FOUND) ou j'#$00E1' usado por outro item (DUP-SKU). Letras sem acento, n'#$00FA'meros, ponto, h'#$00ED'fen, barra, sublinhado e espa'#$00E7'o; at'#$00E9' 60. Opcional.', False)]
    property BlingSkus: TBlingSkusBody read FBlingSkus write FBlingSkus;
  end;

  TPatchPlanBody = class
  private
    FName: string;
    FSort: Integer;
    FOnSale: Boolean;
    FIsTrial: Boolean;
    FBlingSkus: TBlingSkusBody;
  public
    [MVCSwagJSONSchemaField(stString, 'name', 'Nome que o cliente v'#$00EA'.', False)]
    property Name: string read FName write FName;
    [MVCSwagJSONSchemaField(stInteger, 'sort', 'Ordem na lista (menor primeiro).', False)]
    property Sort: Integer read FSort write FSort;
    [MVCSwagJSONSchemaField(stBoolean, 'on_sale', 'false tira o plano de venda (quem j'#$00E1' assina continua).', False)]
    property OnSale: Boolean read FOnSale write FOnSale;
    [MVCSwagJSONSchemaField(stBoolean, 'is_trial_plan', 'true faz deste o plano do teste gr'#$00E1'tis (s'#$00F3' um plano '#$00E9'; o anterior deixa de ser).', False)]
    property IsTrialPlan: Boolean read FIsTrial write FIsTrial;
    [MVCSwagJSONSchemaField(stObject, 'bling_skus', 'SKU de cada ciclo no Bling (o c'#$00F3'digo do servi'#$00E7'o de l'#$00E1'), usado na nota fiscal. monthly e annual: texto ou null (tira). O servidor consulta o Bling e recusa SKU que n'#$00E3'o existe (BLING-SKU-NOT-FOUND) ou j'#$00E1' usado por outro item (DUP-SKU). Letras sem acento, n'#$00FA'meros, ponto, h'#$00ED'fen, barra, sublinhado e espa'#$00E7'o; at'#$00E9' 60. S'#$00F3' o ciclo enviado muda.', False)]
    property BlingSkus: TBlingSkusBody read FBlingSkus write FBlingSkus;
  end;

  TTargetsBody = class
  private
    FPlans: TArray<string>;
  public
    [MVCSwagJSONSchemaField(stArray, 'plans', 'C'#$00F3'digos dos planos em que o pacote pode ser comprado (troca a lista inteira).', True)]
    property Plans: TArray<string> read FPlans write FPlans;
  end;

  TCreateDraftBody = class
  private
    FFrom: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'from', 'N'#$00FA'mero da vers'#$00E3'o a copiar. Sem isso, copia a publicada (ou fica vazio se n'#$00E3'o h'#$00E1' nenhuma).', False)]
    property From: Integer read FFrom write FFrom;
  end;

  TDraftPricesBody = class
  private
    FMonthly: Integer;
    FAnnual: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'monthly', 'Pre'#$00E7'o mensal em centavos (990 = R$ 9,90). null apaga o pre'#$00E7'o.', False, True)]
    property Monthly: Integer read FMonthly write FMonthly;
    [MVCSwagJSONSchemaField(stInteger, 'annual', 'Pre'#$00E7'o anual em centavos. null apaga o pre'#$00E7'o.', False, True)]
    property Annual: Integer read FAnnual write FAnnual;
  end;

  TDraftResourceChange = class
  private
    FKey: string;
    FEnabled: Boolean;
    FValue: Integer;
    FUnlimited: Boolean;
    FUnset: Boolean;
  public
    [MVCSwagJSONSchemaField(stString, 'key', 'Chave do recurso (ver GET /resources).', True)]
    property Key: string read FKey write FKey;
    [MVCSwagJSONSchemaField(stBoolean, 'enabled', 'Para fun'#$00E7''#$00E3'o: liga (true) ou desliga (false).', False)]
    property Enabled: Boolean read FEnabled write FEnabled;
    [MVCSwagJSONSchemaField(stInteger, 'value', 'Para limite: o n'#$00FA'mero (0 ou mais). No pacote, '#$00E9' o que ele soma ao plano.', False)]
    property Value: Integer read FValue write FValue;
    [MVCSwagJSONSchemaField(stBoolean, 'unlimited', 'Para limite: true = sem limite.', False)]
    property Unlimited: Boolean read FUnlimited write FUnlimited;
    [MVCSwagJSONSchemaField(stBoolean, 'unset', 'true tira a defini'#$00E7''#$00E3'o do recurso (fun'#$00E7''#$00E3'o volta a desligada; limite volta a n'#$00E3'o definido).', False)]
    property Unset: Boolean read FUnset write FUnset;
  end;

  TDraftPatchBody = class
  private
    FNote: string;
    FPrices: TDraftPricesBody;
    FResources: TObjectList<TDraftResourceChange>;
  public
    [MVCSwagJSONSchemaField(stString, 'note', 'Anota'#$00E7''#$00E3'o interna da vers'#$00E3'o (o que mudou e por qu'#$00EA').', False)]
    property Note: string read FNote write FNote;
    [MVCSwagJSONSchemaField(stObject, 'prices', 'Pre'#$00E7'os por ciclo; s'#$00F3' o que for enviado muda.', False)]
    property Prices: TDraftPricesBody read FPrices write FPrices;
    [MVCSwagJSONSchemaField(stArray, 'resources', 'Mudan'#$00E7'as nos recursos; s'#$00F3' o que for enviado muda.', False)]
    property Resources: TObjectList<TDraftResourceChange> read FResources write FResources;
  end;

  TResourceTextBody = class
  private
    FLabel: string;
    FDescription: string;
  public
    [MVCSwagJSONSchemaField(stString, 'label', 'Nome da fun'#$00E7''#$00E3'o, como aparece no painel e no app (at'#$00E9' 80 caracteres).', False)]
    property LabelText: string read FLabel write FLabel;
    [MVCSwagJSONSchemaField(stString, 'description', 'O que a fun'#$00E7''#$00E3'o faz (at'#$00E9' 240 caracteres).', False)]
    property Description: string read FDescription write FDescription;
  end;

  TPublishBody = class
  private
    FPolicy: string;
    FNoticeDays: Integer;
    FNote: string;
  public
    [MVCSwagJSONSchemaField(stString, 'policy', 'renewal = quem j'#$00E1' assina chega '#$00E0' vers'#$00E3'o nova na renova'#$00E7''#$00E3'o, depois do aviso; keep_existing = quem j'#$00E1' assina fica como est'#$00E1'. Padr'#$00E3'o: o da configura'#$00E7''#$00E3'o keep_existing_default.', False)]
    property Policy: string read FPolicy write FPolicy;
    [MVCSwagJSONSchemaField(stInteger, 'notice_days', 'Dias de aviso (15 a 365). Padr'#$00E3'o: o da configura'#$00E7''#$00E3'o notice_days_default.', False)]
    property NoticeDays: Integer read FNoticeDays write FNoticeDays;
    [MVCSwagJSONSchemaField(stString, 'note', 'Anota'#$00E7''#$00E3'o da publica'#$00E7''#$00E3'o.', False)]
    property Note: string read FNote write FNote;
  end;

  TInstallmentRuleBody = class
  private
    FMax: Integer;
    FMin: Integer;
    FValidFrom: string;
  public
    [MVCSwagJSONSchemaField(stInteger, 'max_installments', 'M'#$00E1'ximo de parcelas (1 a 12).', True)]
    property MaxInstallments: Integer read FMax write FMax;
    [MVCSwagJSONSchemaField(stInteger, 'min_installment_cents', 'Valor m'#$00ED'nimo de cada parcela, em centavos (0 = sem m'#$00ED'nimo).', True)]
    property MinInstallmentCents: Integer read FMin write FMin;
    [MVCSwagJSONSchemaField(stString, 'valid_from', 'Quando passa a valer: AAAA-MM-DD (meia-noite de Bras'#$00ED'lia) ou data e hora com fuso (2026-12-20T12:00:00Z). Padr'#$00E3'o: agora. N'#$00E3'o pode ser no passado.', False)]
    property ValidFrom: string read FValidFrom write FValidFrom;
  end;

  TSettingsPatchBody = class
  private
    FNoticeDays: Integer;
    FReminders: TArray<Integer>;
    FKeep: Boolean;
    FFee: Integer;
    FInterest: Integer;
    FAnnualFee: Integer;
    FRefundDays: Integer;
    FChargeDays: Integer;
    FProrataMin: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'notice_days_default', 'Aviso padr'#$00E3'o de reajuste, em dias (15 a 365).', False)]
    property NoticeDaysDefault: Integer read FNoticeDays write FNoticeDays;
    [MVCSwagJSONSchemaField(stArray, 'reminder_days', 'Dias antes da mudan'#$00E7'a em que se manda lembrete (ex.: [90, 30]); at'#$00E9' 6.', False)]
    property ReminderDays: TArray<Integer> read FReminders write FReminders;
    [MVCSwagJSONSchemaField(stBoolean, 'keep_existing_default', 'Padr'#$00E3'o da escolha "manter quem j'#$00E1' assina" ao publicar.', False)]
    property KeepExistingDefault: Boolean read FKeep write FKeep;
    [MVCSwagJSONSchemaField(stInteger, 'late_fee_bps', 'Multa por atraso em cent'#$00E9'simos de por cento (200 = 2%).', False)]
    property LateFeeBps: Integer read FFee write FFee;
    [MVCSwagJSONSchemaField(stInteger, 'late_interest_monthly_bps', 'Juros de mora ao m'#$00EA's em cent'#$00E9'simos de por cento (100 = 1% ao m'#$00EA's).', False)]
    property LateInterestMonthlyBps: Integer read FInterest write FInterest;
    [MVCSwagJSONSchemaField(stInteger, 'annual_cancel_fee_bps', 'Multa de cancelamento do anual em cent'#$00E9'simos de por cento (2000 = 20%).', False)]
    property AnnualCancelFeeBps: Integer read FAnnualFee write FAnnualFee;
    [MVCSwagJSONSchemaField(stInteger, 'first_purchase_refund_days', 'Dias para desistir da primeira compra com devolu'#$00E7''#$00E3'o total.', False)]
    property FirstPurchaseRefundDays: Integer read FRefundDays write FRefundDays;
    [MVCSwagJSONSchemaField(stInteger, 'renewal_charge_days_before', 'Dias antes do vencimento em que a cobran'#$00E7'a da renova'#$00E7''#$00E3'o '#$00E9' gerada.', False)]
    property RenewalChargeDaysBefore: Integer read FChargeDays write FChargeDays;
    [MVCSwagJSONSchemaField(stInteger, 'prorata_min_cents', 'Cobran'#$00E7'a proporcional abaixo deste valor (centavos) n'#$00E3'o '#$00E9' feita.', False)]
    property ProrataMinCents: Integer read FProrataMin write FProrataMin;
  end;

  TCompanyBody = class
  private
    FLegalName: string;
    FTradeName: string;
    FCnpj: string;
    FEmailContact: string;
    FEmailSupport: string;
    FEmailPrivacy: string;
    FDpoName: string;
    FPhone: string;
    FStreet: string;
    FCity: string;
    FState: string;
    FZip: string;
  public
    [MVCSwagJSONSchemaField(stString, 'legal_name', 'Raz'#$00E3'o social.', False)]
    property LegalName: string read FLegalName write FLegalName;
    [MVCSwagJSONSchemaField(stString, 'trade_name', 'Nome fantasia.', False)]
    property TradeName: string read FTradeName write FTradeName;
    [MVCSwagJSONSchemaField(stString, 'cnpj', 'CNPJ (com ou sem m'#$00E1'scara); os d'#$00ED'gitos verificadores s'#$00E3'o conferidos.', False)]
    property Cnpj: string read FCnpj write FCnpj;
    [MVCSwagJSONSchemaField(stString, 'email_contact', 'E-mail de contato.', False)]
    property EmailContact: string read FEmailContact write FEmailContact;
    [MVCSwagJSONSchemaField(stString, 'email_support', 'E-mail do suporte.', False)]
    property EmailSupport: string read FEmailSupport write FEmailSupport;
    [MVCSwagJSONSchemaField(stString, 'email_privacy', 'E-mail de privacidade (LGPD).', False)]
    property EmailPrivacy: string read FEmailPrivacy write FEmailPrivacy;
    [MVCSwagJSONSchemaField(stString, 'dpo_name', 'Nome do encarregado de dados.', False)]
    property DpoName: string read FDpoName write FDpoName;
    [MVCSwagJSONSchemaField(stString, 'phone', 'Telefone.', False)]
    property Phone: string read FPhone write FPhone;
    [MVCSwagJSONSchemaField(stString, 'address_street', 'Endere'#$00E7'o (rua e n'#$00FA'mero).', False)]
    property AddressStreet: string read FStreet write FStreet;
    [MVCSwagJSONSchemaField(stString, 'address_city', 'Cidade.', False)]
    property AddressCity: string read FCity write FCity;
    [MVCSwagJSONSchemaField(stString, 'address_state', 'UF (2 letras).', False)]
    property AddressState: string read FState write FState;
    [MVCSwagJSONSchemaField(stString, 'address_zip', 'CEP (8 d'#$00ED'gitos).', False)]
    property AddressZip: string read FZip write FZip;
  end;

  TSimInstallmentsBody = class
  private
    FTotal: Integer;
    FMax: Integer;
    FMin: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'total_cents', 'Valor total, em centavos (R$ 480,00 = 48000).', True)]
    property TotalCents: Integer read FTotal write FTotal;
    [MVCSwagJSONSchemaField(stInteger, 'max_installments', 'M'#$00E1'ximo de parcelas. Sem isso, usa a regra em vigor.', False)]
    property MaxInstallments: Integer read FMax write FMax;
    [MVCSwagJSONSchemaField(stInteger, 'min_installment_cents', 'Parcela m'#$00ED'nima, em centavos. Sem isso, usa a regra em vigor.', False)]
    property MinInstallmentCents: Integer read FMin write FMin;
  end;

  TSimProrataBody = class
  private
    FOld: Integer;
    FNew: Integer;
    FStart: string;
    FEnd: string;
    FChange: string;
    FDiff: Integer;
    FRemaining: Integer;
    FCycleDays: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'old_price_cents', 'Pre'#$00E7'o do plano atual no ciclo, em centavos.', False)]
    property OldPriceCents: Integer read FOld write FOld;
    [MVCSwagJSONSchemaField(stInteger, 'new_price_cents', 'Pre'#$00E7'o do plano novo no ciclo, em centavos.', False)]
    property NewPriceCents: Integer read FNew write FNew;
    [MVCSwagJSONSchemaField(stString, 'cycle_start', 'In'#$00ED'cio do ciclo (AAAA-MM-DD).', False)]
    property CycleStart: string read FStart write FStart;
    [MVCSwagJSONSchemaField(stString, 'cycle_end', 'Fim do ciclo, isto '#$00E9', a pr'#$00F3'xima renova'#$00E7''#$00E3'o (AAAA-MM-DD).', False)]
    property CycleEnd: string read FEnd write FEnd;
    [MVCSwagJSONSchemaField(stString, 'change_date', 'Dia da troca (AAAA-MM-DD).', False)]
    property ChangeDate: string read FChange write FChange;
    [MVCSwagJSONSchemaField(stInteger, 'difference_cents', 'Alternativa '#$00E0's datas e pre'#$00E7'os: a diferen'#$00E7'a de pre'#$00E7'o, em centavos.', False)]
    property DifferenceCents: Integer read FDiff write FDiff;
    [MVCSwagJSONSchemaField(stInteger, 'days_remaining', 'Alternativa '#$00E0's datas: dias que faltam no ciclo.', False)]
    property DaysRemaining: Integer read FRemaining write FRemaining;
    [MVCSwagJSONSchemaField(stInteger, 'cycle_days', 'Alternativa '#$00E0's datas: dias do ciclo.', False)]
    property CycleDays: Integer read FCycleDays write FCycleDays;
  end;

  TSimLateBody = class
  private
    FAmount: Integer;
    FDue: string;
    FPaid: string;
    FFee: Integer;
    FInterest: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'amount_cents', 'Valor da cobran'#$00E7'a, em centavos.', True)]
    property AmountCents: Integer read FAmount write FAmount;
    [MVCSwagJSONSchemaField(stString, 'due_date', 'Vencimento (AAAA-MM-DD).', True)]
    property DueDate: string read FDue write FDue;
    [MVCSwagJSONSchemaField(stString, 'paid_date', 'Dia do pagamento (AAAA-MM-DD).', True)]
    property PaidDate: string read FPaid write FPaid;
    [MVCSwagJSONSchemaField(stInteger, 'fee_bps', 'Multa em cent'#$00E9'simos de por cento. Sem isso, usa a configura'#$00E7''#$00E3'o.', False)]
    property FeeBps: Integer read FFee write FFee;
    [MVCSwagJSONSchemaField(stInteger, 'interest_monthly_bps', 'Juros ao m'#$00EA's em cent'#$00E9'simos de por cento. Sem isso, usa a configura'#$00E7''#$00E3'o.', False)]
    property InterestMonthlyBps: Integer read FInterest write FInterest;
  end;

  TSimAnnualRefundBody = class
  private
    FTotal: Integer;
    FStart: string;
    FCancel: string;
    FFirst: Boolean;
    FFee: Integer;
  public
    [MVCSwagJSONSchemaField(stInteger, 'total_cents', 'Valor pago pelo ano, em centavos.', True)]
    property TotalCents: Integer read FTotal write FTotal;
    [MVCSwagJSONSchemaField(stString, 'start_date', 'In'#$00ED'cio do ano contratado (AAAA-MM-DD).', True)]
    property StartDate: string read FStart write FStart;
    [MVCSwagJSONSchemaField(stString, 'cancel_date', 'Dia do cancelamento (AAAA-MM-DD).', True)]
    property CancelDate: string read FCancel write FCancel;
    [MVCSwagJSONSchemaField(stBoolean, 'first_purchase', 'true se '#$00E9' a primeira compra do escrit'#$00F3'rio (vale a desist'#$00EA'ncia sem multa). Padr'#$00E3'o: false.', False)]
    property FirstPurchase: Boolean read FFirst write FFirst;
    [MVCSwagJSONSchemaField(stInteger, 'fee_bps', 'Multa em cent'#$00E9'simos de por cento. Sem isso, usa a configura'#$00E7''#$00E3'o.', False)]
    property FeeBps: Integer read FFee write FFee;
  end;

  TSimReadjustBody = class
  private
    FPublication: string;
    FNotice: Integer;
    FStart: string;
    FCycle: string;
    FReminders: TArray<Integer>;
  public
    [MVCSwagJSONSchemaField(stString, 'publication_date', 'Dia da publica'#$00E7''#$00E3'o (AAAA-MM-DD).', True)]
    property PublicationDate: string read FPublication write FPublication;
    [MVCSwagJSONSchemaField(stInteger, 'notice_days', 'Dias de aviso (15 a 365). Sem isso, usa a configura'#$00E7''#$00E3'o.', False)]
    property NoticeDays: Integer read FNotice write FNotice;
    [MVCSwagJSONSchemaField(stString, 'subscription_start', 'Dia em que a assinatura come'#$00E7'ou ou renovou pela '#$00FA'ltima vez, base das renova'#$00E7''#$00F5'es (AAAA-MM-DD).', True)]
    property SubscriptionStart: string read FStart write FStart;
    [MVCSwagJSONSchemaField(stString, 'cycle', 'monthly ou annual.', True)]
    property Cycle: string read FCycle write FCycle;
    [MVCSwagJSONSchemaField(stArray, 'reminder_days', 'Dias dos lembretes. Sem isso, usa a configura'#$00E7''#$00E3'o.', False)]
    property ReminderDays: TArray<Integer> read FReminders write FReminders;
  end;

  TIntegrationAddressBody = class
  private
    FStreet: string;
    FNumber: string;
    FComplement: string;
    FDistrict: string;
    FCity: string;
    FState: string;
    FZip: string;
  public
    [MVCSwagJSONSchemaField(stString, 'street', 'Endere'#$00E7'o: street.', False)]
    property Street: string read FStreet write FStreet;
    [MVCSwagJSONSchemaField(stString, 'number', 'Endere'#$00E7'o: number.', False)]
    property Number: string read FNumber write FNumber;
    [MVCSwagJSONSchemaField(stString, 'complement', 'Endere'#$00E7'o: complement.', False)]
    property Complement: string read FComplement write FComplement;
    [MVCSwagJSONSchemaField(stString, 'district', 'Endere'#$00E7'o: district.', False)]
    property District: string read FDistrict write FDistrict;
    [MVCSwagJSONSchemaField(stString, 'city', 'Endere'#$00E7'o: city.', False)]
    property City: string read FCity write FCity;
    [MVCSwagJSONSchemaField(stString, 'state', 'Endere'#$00E7'o: state.', False)]
    property State: string read FState write FState;
    [MVCSwagJSONSchemaField(stString, 'zip', 'Endere'#$00E7'o: zip.', False)]
    property Zip: string read FZip write FZip;
  end;

  TIntegrationCustomerBody = class
  private
    FTramoOfficeId: string;
    FOfficeName: string;
    FOwnerName: string;
    FOwnerEmail: string;
    FDocument: string;
    FPhone: string;
    FAddress: TIntegrationAddressBody;
    FTrialEndsAt: string;
  public
    [MVCSwagJSONSchemaField(stString, 'tramo_office_id', 'UUID do escrit'#$00F3'rio no Tramo.', True)]
    property TramoOfficeId: string read FTramoOfficeId write FTramoOfficeId;
    [MVCSwagJSONSchemaField(stString, 'office_name', 'Nome do escrit'#$00F3'rio.', True)]
    property OfficeName: string read FOfficeName write FOfficeName;
    [MVCSwagJSONSchemaField(stString, 'owner_name', 'Nome do S'#$00F3'cio (dono).', True)]
    property OwnerName: string read FOwnerName write FOwnerName;
    [MVCSwagJSONSchemaField(stString, 'owner_email', 'E-mail do S'#$00F3'cio (recebe os avisos).', True)]
    property OwnerEmail: string read FOwnerEmail write FOwnerEmail;
    [MVCSwagJSONSchemaField(stString, 'document', 'CPF ou CNPJ v'#$00E1'lido (com ou sem m'#$00E1'scara).', True)]
    property Document: string read FDocument write FDocument;
    [MVCSwagJSONSchemaField(stString, 'phone', 'Telefone.', False)]
    property Phone: string read FPhone write FPhone;
    [MVCSwagJSONSchemaField(stObject, 'address', 'Endere'#$00E7'o: street, number, complement, district, city, state, zip.', False)]
    property Address: TIntegrationAddressBody read FAddress write FAddress;
    [MVCSwagJSONSchemaField(stString, 'trial_ends_at', 'Fim do teste gr'#$00E1'tis (AAAA-MM-DDTHH:MM:SSZ). A primeira cobran'#$00E7'a s'#$00F3' come'#$00E7'a depois dele.', False)]
    property TrialEndsAt: string read FTrialEndsAt write FTrialEndsAt;
  end;

  TManagementLinkBody = class
  private
    FTramoOfficeId: string;
    FUserName: string;
    FUserEmail: string;
    FActiveUsers: Integer;
    FStorageGbUsed: Double;
  public
    [MVCSwagJSONSchemaField(stString, 'tramo_office_id', 'UUID do escrit'#$00F3'rio (j'#$00E1' cadastrado em POST /clientes).', True)]
    property TramoOfficeId: string read FTramoOfficeId write FTramoOfficeId;
    [MVCSwagJSONSchemaField(stString, 'user_name', 'Quem est'#$00E1' abrindo a gest'#$00E3'o (fica no hist'#$00F3'rico).', False)]
    property UserName: string read FUserName write FUserName;
    [MVCSwagJSONSchemaField(stString, 'user_email', 'E-mail de quem est'#$00E1' abrindo.', False)]
    property UserEmail: string read FUserEmail write FUserEmail;
    [MVCSwagJSONSchemaField(stInteger, 'active_users', 'Usu'#$00E1'rios ativos hoje no escrit'#$00F3'rio (para ver se cabe no plano).', True)]
    property ActiveUsers: Integer read FActiveUsers write FActiveUsers;
    [MVCSwagJSONSchemaField(stNumber, 'storage_gb_used', 'Armazenamento usado, em GB.', False)]
    property StorageGbUsed: Double read FStorageGbUsed write FStorageGbUsed;
  end;

  TManagementCodeBody = class
  private
    FCode: string;
  public
    [MVCSwagJSONSchemaField(stString, 'code', 'C'#$00F3'digo de uso '#$00FA'nico recebido no link.', True)]
    property Code: string read FCode write FCode;
  end;

  TContractBody = class
  private
    FPlanCode: string;
    FCycle: string;
    FPaymentMethod: string;
    FInstallments: Integer;
    FAcceptTerms: Boolean;
    FTermsVersion: string;
    FCouponCode: string;
  public
    [MVCSwagJSONSchemaField(stString, 'plan_code', 'C'#$00F3'digo do plano.', True)]
    property PlanCode: string read FPlanCode write FPlanCode;
    [MVCSwagJSONSchemaField(stString, 'cycle', 'monthly ou annual.', True)]
    property Cycle: string read FCycle write FCycle;
    [MVCSwagJSONSchemaField(stString, 'payment_method', 'card, pix ou boleto.', True)]
    property PaymentMethod: string read FPaymentMethod write FPaymentMethod;
    [MVCSwagJSONSchemaField(stInteger, 'installments', 'Parcelas (s'#$00F3' no anual no cart'#$00E3'o; padr'#$00E3'o 1).', False)]
    property Installments: Integer read FInstallments write FInstallments;
    [MVCSwagJSONSchemaField(stBoolean, 'accept_terms', 'true: o S'#$00F3'cio aceitou os Termos de Uso.', True)]
    property AcceptTerms: Boolean read FAcceptTerms write FAcceptTerms;
    [MVCSwagJSONSchemaField(stString, 'terms_version', 'Vers'#$00E3'o dos Termos que foi mostrada.', True)]
    property TermsVersion: string read FTermsVersion write FTermsVersion;
    [MVCSwagJSONSchemaField(stString, 'coupon_code', 'Cupom de desconto (opcional). Inv'#$00E1'lido: 422 COUPON-... com a explica'#$00E7#$00E3'o.', False)]
    property CouponCode: string read FCouponCode write FCouponCode;
  end;

  TResolveExceptionBody = class
  private
    FNote: string;
  public
    [MVCSwagJSONSchemaField(stString, 'note', 'O que foi feito para resolver (at'#$00E9' 500 caracteres).', False)]
    property Note: string read FNote write FNote;
  end;

  TSchedulerRunBody = class
  private
    FAt: string;
  public
    [MVCSwagJSONSchemaField(stString, 'at', 'Data e hora UTC para o rel'#$00F3'gio simulado (AAAA-MM-DDTHH:MM:SSZ); null volta ao de verdade.', False)]
    property At: string read FAt write FAt;
  end;

  TSimClockBody = class
  private
    FAt: string;
  public
    [MVCSwagJSONSchemaField(stString, 'at', 'Data e hora UTC (AAAA-MM-DDTHH:MM:SSZ) ou null.', True)]
    property At: string read FAt write FAt;
  end;

  TSimPaymentBody = class
  private
    FId: string;
    FReference: string;
    FAmountCents: Integer;
    FStatus: string;
    FMethod: string;
    FInstallments: Integer;
    FFinancingCents: Integer;
    FPayerEmail: string;
  public
    [MVCSwagJSONSchemaField(stString, 'id', 'Vazio cria um pagamento novo; com id muda o que existe.', False)]
    property Id: string read FId write FId;
    [MVCSwagJSONSchemaField(stString, 'reference', 'Identificador da cobran'#$00E7'a (external_reference).', True)]
    property Reference: string read FReference write FReference;
    [MVCSwagJSONSchemaField(stInteger, 'amount_cents', 'Valor em centavos.', True)]
    property AmountCents: Integer read FAmountCents write FAmountCents;
    [MVCSwagJSONSchemaField(stString, 'status', 'approved (padr'#$00E3'o), pending, in_process, rejected, cancelled, refunded ou charged_back.', False)]
    property Status: string read FStatus write FStatus;
    [MVCSwagJSONSchemaField(stString, 'method', 'card (padr'#$00E3'o), pix ou boleto.', False)]
    property Method: string read FMethod write FMethod;
    [MVCSwagJSONSchemaField(stInteger, 'installments', 'Parcelas (padr'#$00E3'o 1).', False)]
    property Installments: Integer read FInstallments write FInstallments;
    [MVCSwagJSONSchemaField(stInteger, 'financing_cents', 'O que o comprador pagou a mais pelo parcelamento (juros e taxas do cart'#$00E3'o), em centavos. S'#$00F3' com installments de 2 a 12. Padr'#$00E3'o 0. A nota sai por amount_cents + financing_cents.', False)]
    property FinancingCents: Integer read FFinancingCents write FFinancingCents;
    [MVCSwagJSONSchemaField(stString, 'payer_email', 'E-mail de quem pagou.', False)]
    property PayerEmail: string read FPayerEmail write FPayerEmail;
  end;

  TSimNotifyBody = class
  private
    FPaymentId: string;
  public
    [MVCSwagJSONSchemaField(stString, 'payment_id', 'Id do pagamento no Mercado Pago simulado.', True)]
    property PaymentId: string read FPaymentId write FPaymentId;
  end;

  TTestSubscriptionBody = class
  private
    FPlanCode: string;
    FCycle: string;
    FPaymentMethod: string;
    FInstallments: Integer;
    FOfficeName: string;
    FOwnerEmail: string;
    FCouponCode: string;
  public
    [MVCSwagJSONSchemaField(stString, 'plan_code', 'C'#$00F3'digo do plano (precisa estar '#$00E0' venda).', True)]
    property PlanCode: string read FPlanCode write FPlanCode;
    [MVCSwagJSONSchemaField(stString, 'cycle', 'monthly ou annual.', True)]
    property Cycle: string read FCycle write FCycle;
    [MVCSwagJSONSchemaField(stString, 'payment_method', 'card, pix ou boleto (padr'#$00E3'o card).', False)]
    property PaymentMethod: string read FPaymentMethod write FPaymentMethod;
    [MVCSwagJSONSchemaField(stInteger, 'installments', 'Parcelas do anual (1 a 12, padr'#$00E3'o 1).', False)]
    property Installments: Integer read FInstallments write FInstallments;
    [MVCSwagJSONSchemaField(stString, 'office_name', 'Nome do escrit'#$00F3'rio de teste (padr'#$00E3'o: Escrit'#$00F3'rio de teste + c'#$00F3'digo).', False)]
    property OfficeName: string read FOfficeName write FOfficeName;
    [MVCSwagJSONSchemaField(stString, 'owner_email', 'E-mail do comprador. Com o Mercado Pago de teste, use o de um usu'#$00E1'rio de teste comprador (test_user_...@testuser.com); vazio = um inventado.', False)]
    property OwnerEmail: string read FOwnerEmail write FOwnerEmail;
    [MVCSwagJSONSchemaField(stString, 'coupon_code', 'Cupom de desconto (opcional), conferido como na contrata'#$00E7#$00E3'o do S'#$00F3'cio.', False)]
    property CouponCode: string read FCouponCode write FCouponCode;
  end;

  TSimPayBody = class
  private
    FInvoiceId: string;
    FAmountCents: Integer;
    FMethod: string;
    FInstallments: Integer;
    FFinancingCents: Integer;
    FPayerEmail: string;
  public
    [MVCSwagJSONSchemaField(stString, 'invoice_id', 'Identificador (UUID) da cobran'#$00E7'a.', True)]
    property InvoiceId: string read FInvoiceId write FInvoiceId;
    [MVCSwagJSONSchemaField(stInteger, 'amount_cents', 'Valor pago. Sem isso, o do link mais recente.', False)]
    property AmountCents: Integer read FAmountCents write FAmountCents;
    [MVCSwagJSONSchemaField(stString, 'method', 'card, pix ou boleto. Sem isso, o da cobran'#$00E7'a.', False)]
    property Method: string read FMethod write FMethod;
    [MVCSwagJSONSchemaField(stInteger, 'installments', 'Parcelas (padr'#$00E3'o 1).', False)]
    property Installments: Integer read FInstallments write FInstallments;
    [MVCSwagJSONSchemaField(stInteger, 'financing_cents', 'O que o comprador pagou a mais pelo parcelamento (juros e taxas do cart'#$00E3'o), em centavos. S'#$00F3' com installments de 2 a 12. Padr'#$00E3'o 0. A nota sai por amount_cents + financing_cents.', False)]
    property FinancingCents: Integer read FFinancingCents write FFinancingCents;
    [MVCSwagJSONSchemaField(stString, 'payer_email', 'E-mail de quem pagou.', False)]
    property PayerEmail: string read FPayerEmail write FPayerEmail;
  end;

  TSimModeBody = class
  private
    FProvider: string;
    FMode: string;
    FUseCount: Integer;
  public
    [MVCSwagJSONSchemaField(stString, 'provider', 'bling, bling_lookup (consulta de SKU), refund ou checkout.', True)]
    property Provider: string read FProvider write FProvider;
    [MVCSwagJSONSchemaField(stString, 'mode', 'fail (recusa), lose (executa e perde a resposta) ou vazio para desligar.', True)]
    property Mode: string read FMode write FMode;
    [MVCSwagJSONSchemaField(stInteger, 'uses', 'Quantas chamadas seguintes (padr'#$00E3'o 1).', False)]
    property UseCount: Integer read FUseCount write FUseCount;
  end;

implementation

end.
