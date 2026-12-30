unit TramoFilesControllerU;

// Arquivos: entregar (URL assinada e URL publica), assinar, logo e foto de perfil, e os arquivos do projeto (pastas e arquivos, itens com foto,
// referencias) e os anexos de lancamento. Cobre projectFilesService, projectItemService, projectReferencesService, anexoService e storageUrls
// do front. Armazenamento em disco local (TramoStorageU, decisao D6).
//
// COMO O ARQUIVO CHEGA: o front de hoje fala direto com o Supabase Storage (supabase.storage.upload). Aqui o arquivo vai no CORPO da requisicao,
// bruto, com o tipo dele no Content-Type e o nome original em ?name= (sem multipart): fetch(url, { method: 'POST', body: file }). O limite de
// tamanho e o de tipo sao os dos 5 buckets do Supabase (changelog, Item 261); o inicio do arquivo tem de ser do tipo declarado.
//
// COMO O ARQUIVO SAI: o front pede uma URL assinada (POST /files/sign) e usa em <img src> ou window.open. A assinatura e HMAC com validade
// (1 h por padrao, como o createSignedUrl); quem pode assinar e decidido AQUI, pelo banco (RLS): a equipe do escritorio dono do projeto, o convidado
// ativo dele (itens e referencias so o cliente) e, nos anexos de lancamento, owner/admin do escritorio do lancamento. Logo e foto de perfil sao
// publicos (a URL e fixa e vai em <img>, no PDF e no e-mail), como os buckets `logos` e `avatars` do Supabase.
//
// CONSISTENCIA: a linha do banco e o arquivo andam juntos. Gravar: a linha entra na transacao (a RLS decide), o arquivo e gravado ainda dentro
// dela, e se o commit falha o arquivo e apagado. Apagar: primeiro a linha (se o banco recusa, o arquivo fica), depois o arquivo. O que o banco
// apaga em cascata (projeto, pasta, lancamento) deixa arquivo orfao no disco: o projeto limpa a propria pasta ao ser apagado (TramoProjectControllerU)
// e o resto fica para o job de limpeza da Fase 5.

interface

uses
  System.SysUtils,
  System.Classes,
  MVCFramework,
  MVCFramework.Commons,
  TramoControllerU,
  TramoStorageU;

{ Parte do nome do arquivo que muda a cada envio: a hora em ms e 6 letras/numeros ao acaso (dois envios no mesmo instante nao colidem). }
function UploadStamp: string;

type
  // Base dos controllers de arquivo: ler o corpo bruto, validar o tipo, montar URLs.
  TFileController = class(TTramoController)
  protected
    // nome original do arquivo (?name=), sem caracteres de controle; 400 se faltar
    function UploadName: string;
    // corpo bruto do arquivo, ja validado (tipo do bucket, tamanho, inicio do conteudo); 413 / 415 / 400 se nao servir
    function ReadUpload(const ABucketName: string; out ABucket: TStorageBucket; out AMime: string): TBytes;
    // endereco publico da API (tramo.public_url, ou o do pedido)
    function PublicBase: string;
    function SignedUrl(const ABucket, APath: string; const ATtl: Integer; const ADownload: string): string;
    function PublicUrl(const ABucket, APath: string): string;
    // entrega o arquivo (assume a posse de AStream)
    procedure SendObject(const AStream: TStream; const APath, ADownload, ACache: string);
  end;

  [MVCPath('/api/v1/files')]
  TFilesController = class(TFileController)
  public
    // GET ?b=&p=&e=&s=&d= -> o arquivo, SEM login: quem tem o link assinado e valido abre (<img src>, window.open). Link vencido ou alterado: 403.
    [MVCPath('/object')]
    [MVCHTTPMethod([httpGET])]
    procedure ServeObject;

    // GET ?b=avatars|logos&p= -> o arquivo, SEM login e sem assinatura (so os dois buckets publicos). Cache longo: o nome tem a hora.
    [MVCPath('/public')]
    [MVCHTTPMethod([httpGET])]
    procedure ServePublic;

    // POST { bucket, path, expires_in?, download?: true | "nome.pdf" } -> { url, expires_at, expires_in }
    //   project-files / construction_media: equipe do escritorio dono do projeto ou convidado ativo dele; lancamento-anexos: owner/admin
    //   do escritorio do lancamento. 403 se nao pode, 404 se o arquivo nao existe. Bucket publico: 400 (use a URL publica).
    [MVCPath('/sign')]
    [MVCHTTPMethod([httpPOST])]
    procedure Sign;

    // POST { bucket, paths: [..] (ate 200), expires_in? } -> { urls: { caminho: url | null } } (null = sem permissao ou nao existe)
    [MVCPath('/sign-many')]
    [MVCHTTPMethod([httpPOST])]
    procedure SignMany;

    // POST (imagem no corpo, ate 2 MB, jpeg/png/webp) -> 201 { bucket, path, url, size }: a foto de perfil de quem esta logado
    [MVCPath('/avatars')]
    [MVCHTTPMethod([httpPOST])]
    procedure UploadAvatar;

    // POST (imagem no corpo, ate 2 MB, png/jpeg/svg/webp) -> 201 { bucket, path, url, size }: o logo do escritorio (owner/admin)
    [MVCPath('/logos')]
    [MVCHTTPMethod([httpPOST])]
    procedure UploadLogo;

    // DELETE ?path=<pessoa>-<hora>.<ext> -> { deleted }: apaga a foto ANTIGA de quem esta logado depois da troca (V1-41 do
    //   v1: cada troca deixava a foto antiga no disco, sem dono). So o arquivo da propria pessoa (o nome comeca com o id dela).
    [MVCPath('/avatars')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveAvatar;

    // DELETE ?path= -> { deleted }: apaga uma logo antiga do escritorio (owner/admin). So a enviada por alguem do escritorio
    //   (o nome comeca com o id da pessoa) e que nenhum escritorio usa como logo_url.
    [MVCPath('/logos')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveLogo;
  end;

  [MVCPath('/api/v1/project-files')]
  TProjectFilesController = class(TFileController)
  public
    // GET ?project_id= -> pastas do projeto, cada uma com `files` (o convidado ativo tambem le)
    [MVCPath('/folders')]
    [MVCHTTPMethod([httpGET])]
    procedure ListFolders;

    // POST { project_id, name } -> 201 a pasta (com files vazio)
    [MVCPath('/folders')]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateFolder;

    // GET -> { files: [{ id, name, file_path, created_by }], uploaders: [{ id, name, count }] }: o que a exclusao da pasta leva
    //   (Item 299 do v1)
    [MVCPath('/folders/($id)/delete-impact')]
    [MVCHTTPMethod([httpGET])]
    procedure FolderImpact;

    // DELETE ?with_files=true -> { deleted, files_deleted }: a pasta (com os arquivos, numa transacao: se algum arquivo nao
    //   puder sair, nada sai). Sem with_files, so a pasta vazia (com arquivo: 409 FOLDER-NOT-EMPTY e data.file_count).
    [MVCPath('/folders/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveFolder;

    // POST ?project_id=&folder_id=&name= (arquivo no corpo, ate 25 MB) -> 201 a linha de project_files. Qualquer pessoa do escritorio envia.
    [MVCPath('/upload')]
    [MVCHTTPMethod([httpPOST])]
    procedure Upload;

    // DELETE -> so owner, admin e manager (Bloco 13 do v1, a policy); 403 com a mensagem do front se o banco recusa
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveFile;
  end;

  [MVCPath('/api/v1/project-items')]
  TProjectItemsController = class(TFileController)
  public
    // GET ?project_id= -> itens (eletros) do projeto, mais antigos primeiro
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListItems;

    // POST { project_id, name, dimensions?, notes?, link_url? } -> 201 o item (a foto vai depois, em PUT .../image)
    [MVCPath]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateItem;

    // PATCH { name?, dimensions?, notes?, link_url? } -> o item. So quem cadastrou ou manager+ (403 com a mensagem do front)
    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpPATCH])]
    procedure UpdateItem;

    // PUT (imagem no corpo, ate 25 MB) -> o item com a foto nova; a antiga so sai depois que o banco aceitou
    [MVCPath('/($id)/image')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetImage;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveItem;

    // POST { project_id, items: [{ name, dimensions?, notes? }] } -> 201 [itens]: varios de uma vez, numa transacao (a lista do
    //   briefing que vira itens de Eletros e mobiliario, Item 302 do v1)
    [MVCPath('/batch')]
    [MVCHTTPMethod([httpPOST])]
    procedure CreateBatch;

    // GET -> { paths }: as fotos do item (a capa primeiro e as outras da pasta <projeto>/itens/<item>/, em ordem de nome)
    [MVCPath('/($id)/photos')]
    [MVCHTTPMethod([httpGET])]
    procedure ListPhotos;

    // POST (imagem no corpo) -> { path, item }: uma foto nova na pasta do item; sem capa, ela vira a capa. So quem pode
    //   alterar o item (quem cadastrou ou a gestao)
    [MVCPath('/($id)/photos')]
    [MVCHTTPMethod([httpPOST])]
    procedure AddPhoto;

    // DELETE ?path= -> o item: tira a foto da pasta do item (se era a capa, o item fica sem capa)
    [MVCPath('/($id)/photos')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemovePhoto;

    // PUT { path | null } -> o item: escolhe a capa entre as fotos da pasta do item
    [MVCPath('/($id)/cover')]
    [MVCHTTPMethod([httpPUT])]
    procedure SetCover;

    // DELETE -> tira o item do projeto e do briefing (funcao delete_briefing_item, Item 302 do v1) e as fotos dele
    [MVCPath('/($id)/briefing-item')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveBriefingItem;
  end;

  [MVCPath('/api/v1/project-references')]
  TProjectReferencesController = class(TFileController)
  public
    // GET ?project_id= -> referencias (imagens) do projeto; `url` guarda o caminho no armazenamento
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListReferences;

    // POST ?project_id=&name= (arquivo no corpo, ate 25 MB) -> 201 a referencia
    [MVCPath('/upload')]
    [MVCHTTPMethod([httpPOST])]
    procedure Upload;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveReference;
  end;

  [MVCPath('/api/v1/finance/attachments')]
  TFinanceAttachmentsController = class(TFileController)
  public
    // GET ?lancamento_id= -> anexos do lancamento, mais novos primeiro (owner/admin)
    [MVCPath]
    [MVCHTTPMethod([httpGET])]
    procedure ListAttachments;

    // POST ?lancamento_id=&name= (PDF, PNG ou JPG no corpo, ate 5 MB) -> 201 o anexo
    [MVCPath('/upload')]
    [MVCHTTPMethod([httpPOST])]
    procedure Upload;

    [MVCPath('/($id)')]
    [MVCHTTPMethod([httpDELETE])]
    procedure RemoveAttachment;
  end;

implementation

uses
  System.DateUtils,
  System.JSON,
  System.NetEncoding,
  Fwk.Database,
  TramoGlobalsU,
  TramoDbU,
  TramoPermissionsU,
  TramoQueryU,
  TramoFinanceCoreU,
  TramoUsageU,
  TramoUtilU;

const
  FILE_NO_PERMISSION = 'Sem permiss\u00e3o: s\u00f3 owner, admin e manager apagam arquivos do projeto.';
  ITEM_NO_PERMISSION = 'Sem permiss\u00e3o: s\u00f3 quem cadastrou este item (ou owner, admin e manager) altera; apagar \u00e9 de owner, admin e manager.';
  REFERENCE_NO_PERMISSION = 'Sem permiss\u00e3o: s\u00f3 owner, admin e manager apagam refer\u00eancias.';

function NowMs: Int64;
begin
  Result := DateTimeToUnix(Now, False) * 1000 + MilliSecondOf(Now);
end;

function UploadStamp: string;
begin
  Result := IntToStr(NowMs) + '-' + Copy(StringReplace(NewUuid, '-', '', [rfReplaceAll]), 1, 6);
end;

// ---------------------------------------------------------------------------------------------------------------------
// Base
// ---------------------------------------------------------------------------------------------------------------------

function TFileController.UploadName: string;
var
  C: Char;
begin
  Result := '';
  for C in Trim(Context.Request.QueryStringParam('name')) do
    if Ord(C) >= 32 then
      Result := Result + C;
  Result := Trim(Result);
  if (Result = '') or (Length(Result) > 255) then
    raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Informe o nome do arquivo (name=, at\u00e9 255 caracteres)'));
end;

function TFileController.ReadUpload(const ABucketName: string; out ABucket: TStorageBucket; out AMime: string): TBytes;
begin
  if not FindBucket(ABucketName, ABucket) then
    raise ETramoHttp.Create(500, 'INTERNAL', Pt('Erro interno'));
  AMime := CleanMime(Context.Request.ContentType);
  if not MimeAllowed(ABucket, AMime) then
    raise ETramoHttp.Create(415, 'FILE-TYPE', Pt('Esse tipo de arquivo n\u00e3o \u00e9 aceito.'));
  Result := Context.Request.RawContent;
  if Length(Result) = 0 then
    raise ETramoHttp.Create(400, 'FILE-EMPTY', Pt('O arquivo est\u00e1 vazio.'));
  if Length(Result) > ABucket.MaxBytes then
    raise ETramoHttp.Create(413, 'FILE-TOO-LARGE', Format(Pt('O arquivo passa do limite de %d MB.'), [ABucket.MaxBytes div (1024 * 1024)]));
  if not ContentMatchesMime(AMime, Result) then
    raise ETramoHttp.Create(415, 'FILE-CONTENT', Pt('O conte\u00fado do arquivo n\u00e3o corresponde ao tipo informado.'));
  if HasOfficeMacro(AMime, Result) then
    raise ETramoHttp.Create(415, 'FILE-MACRO', Pt('Arquivos com macro n\u00e3o s\u00e3o aceitos. Salve como .docx, .xlsx ou .pptx sem macro.'));
end;

function TFileController.PublicBase: string;
var
  LProto, LHost: string;
begin
  Result := Trim(GCfg.Get('tramo.public_url', ''));
  if Result = '' then
  begin
    LProto := Trim(Context.Request.Headers['X-Forwarded-Proto']);
    if LProto = '' then
      LProto := 'http';
    LHost := Trim(Context.Request.Headers['X-Forwarded-Host']);
    if LHost = '' then
      LHost := Trim(Context.Request.Headers['Host']);
    Result := LProto + '://' + LHost;
  end;
  while Result.EndsWith('/') do
    Delete(Result, Length(Result), 1);
end;

function TFileController.SignedUrl(const ABucket, APath: string; const ATtl: Integer; const ADownload: string): string;
begin
  Result := PublicBase + '/api/v1/files/object?' + SignQuery(ABucket, APath, NowUnix + ATtl, ADownload);
end;

function TFileController.PublicUrl(const ABucket, APath: string): string;
begin
  Result := PublicBase + '/api/v1/files/public?b=' + UrlEncodeValue(ABucket) + '&p=' + UrlEncodeValue(APath);
end;

procedure TFileController.SendObject(const AStream: TStream; const APath, ADownload, ACache: string);
var
  LType, LLast, LAscii: string;
  C: Char;
begin
  LType := ContentTypeOf(APath);
  LLast := APath.Substring(LastDelimiter('/', APath));
  Context.Response.CustomHeaders.Values['Cache-Control'] := ACache;
  // Imagem e PDF abrem na propria aba; o resto baixa. Com `download` baixa sempre, com o nome pedido.
  if ADownload <> '' then
  begin
    LAscii := '';
    for C in ADownload do
      if (Ord(C) >= 32) and (Ord(C) < 127) then
        LAscii := LAscii + C
      else
        LAscii := LAscii + '_';
    Context.Response.CustomHeaders.Values['Content-Disposition'] := 'attachment; filename="' + LAscii + '"; filename*=UTF-8''''' +
      UrlEncodeValue(ADownload);
  end
  else if LType.StartsWith('image/') or (LType = 'application/pdf') then
    Context.Response.CustomHeaders.Values['Content-Disposition'] := 'inline'
  else
    Context.Response.CustomHeaders.Values['Content-Disposition'] := 'attachment; filename="' + SafeFileName(LLast) + '"';
  // SVG aberto direto na aba nao executa nada (em <img> o navegador ja nao executa)
  Context.Response.CustomHeaders.Values['Content-Security-Policy'] := 'default-src ''none''; style-src ''unsafe-inline''; sandbox';
  ContentType := LType;
  SendStream(AStream, True, True);
end;

// ---------------------------------------------------------------------------------------------------------------------
// Quem pode abrir o que
// ---------------------------------------------------------------------------------------------------------------------

// A pessoa logada pode ler este objeto? (dentro de RunAsUser) Mesmas regras das policies de storage do Supabase, sobre as tabelas do Tramo.
function CanReadObject(const ATx: IFwkTransaction; const ABucket, APath: string): Boolean;
var
  LSegs: TArray<string>;
  LRow: TFwkRow;
  LLevel: string;
begin
  Result := False;
  LSegs := APath.Split(['/']);
  if (ABucket = 'project-files') or (ABucket = 'construction_media') then
  begin
    if (Length(LSegs) < 2) or not IsUuid(LSegs[0]) then
      Exit;
    // Bloco 43 do v1: a pasta das cotacoes (<projeto>/cotacoes/) so a gestao le; o Coordenador, o Colaborador e o convidado nao
    if (ABucket = 'project-files') and (LSegs[1] = 'cotacoes') then
      Exit(RowExists(ATx, 'SELECT 1 AS x FROM public.projects p WHERE p.id = CAST(:p AS uuid) AND p.office_id = ' + MY_OFFICE +
        ' AND public.has_role(ARRAY[''owner'', ''admin'', ''manager'']) IS TRUE', [TFwkParam.Create('p', LSegs[0])]));
    // equipe do escritorio dono do projeto (o Colaborador fora da equipe nao ve o projeto: a RLS do Bloco 31 responde)
    if RowExists(ATx, 'SELECT 1 AS x FROM public.projects p WHERE p.id = CAST(:p AS uuid) AND p.office_id = ' + MY_OFFICE, [TFwkParam.Create('p', LSegs[0])]) then
      Exit(True);
    // convidado ativo do projeto: itens e referencias so o cliente enxerga; o resto, qualquer convidado ativo
    if GDb.QueryOne('SELECT g.access_level AS lvl FROM public.project_guests g WHERE g.project_id = CAST(:p AS uuid) AND g.user_id = auth.uid() ' +
      'AND g.status = ''active'' ORDER BY (g.access_level = ''client'') DESC LIMIT 1', [TFwkParam.Create('p', LSegs[0])], LRow, ATx) then
    begin
      try
        LLevel := VarText(LRow['lvl']);
      finally
        LRow.Free;
      end;
      if (ABucket = 'project-files') and ((LSegs[1] = 'itens') or (LSegs[1] = 'referencias')) then
        Result := LLevel = 'client'
      else
        Result := True;
      // Bloco 10 do v1: o portal respeita o plano do escritorio (arquivos pedem "Arquivos no portal"; o diario, "Obra no portal")
      if Result then
        Result := RowExists(ATx, 'SELECT 1 AS x WHERE public.guest_portal_allows_object(CAST(:b AS text), CAST(:n AS text)) IS TRUE',
          [TFwkParam.Create('b', ABucket), TFwkParam.Create('n', APath)]);
    end;
  end
  else if ABucket = 'lancamento-anexos' then
  begin
    // {usuario}/{lancamento}/{arquivo}: owner/admin do escritorio do lancamento (a RLS do lancamento ja diz isso)
    if (Length(LSegs) < 3) or not IsUuid(LSegs[1]) then
      Exit;
    Result := HasRule(ATx, rlFinance) and RowExists(ATx, 'SELECT 1 AS x FROM public.lancamentos l WHERE l.id = CAST(:l AS uuid) AND l.office_id = ' + MY_OFFICE,
      [TFwkParam.Create('l', LSegs[1])]);
  end;
end;

// Nome padrao do download: o do arquivo sem o prefixo "hora_" que o envio acrescenta.
function DefaultDownloadName(const APath: string): string;
var
  LLast: string;
  LPos, I: Integer;
  LPrefixOk: Boolean;
begin
  LLast := APath.Substring(LastDelimiter('/', APath));
  LPos := Pos('_', LLast);
  if LPos > 1 then
  begin
    LPrefixOk := True;
    for I := 1 to LPos - 1 do
      if not CharInSet(LLast[I], ['0'..'9', '-', 'a'..'f']) then
        LPrefixOk := False;
    if LPrefixOk then
      Exit(Copy(LLast, LPos + 1, MaxInt));
  end;
  Result := LLast;
end;

// ---------------------------------------------------------------------------------------------------------------------
// /files
// ---------------------------------------------------------------------------------------------------------------------

procedure TFilesController.ServeObject;
var
  LBucket, LPath, LDownload, LSig: string;
  LExpires: Int64;
  LInfo: TStorageBucket;
  LStream: TStream;
begin
  try
    LBucket := Context.Request.QueryStringParam('b');
    LPath := Context.Request.QueryStringParam('p');
    LDownload := Context.Request.QueryStringParam('d');
    LSig := Context.Request.QueryStringParam('s');
    LExpires := StrToInt64Def(Context.Request.QueryStringParam('e'), 0);
    if not FindBucket(LBucket, LInfo) or LInfo.IsPublic or not IsSafePath(LPath) or not VerifySigned(LBucket, LPath, LExpires, LDownload, LSig) then
      raise ETramoHttp.Create(403, 'FILE-LINK', Pt('Link inv\u00e1lido ou expirado'));
    LStream := StorageOpen(LBucket, LPath);
    if LStream = nil then
      raise ETramoHttp.Create(404, 'FILE-NOT-FOUND', Pt('Arquivo n\u00e3o encontrado'));
    // o navegador pode guardar ate o link vencer (no maximo 5 min): a URL ja e um bearer
    SendObject(LStream, LPath, LDownload, 'private, max-age=300');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFilesController.ServePublic;
var
  LBucket, LPath: string;
  LInfo: TStorageBucket;
  LStream: TStream;
begin
  try
    LBucket := Context.Request.QueryStringParam('b');
    LPath := Context.Request.QueryStringParam('p');
    if not FindBucket(LBucket, LInfo) or not LInfo.IsPublic or not IsSafePath(LPath) then
      raise ETramoHttp.Create(404, 'FILE-NOT-FOUND', Pt('Arquivo n\u00e3o encontrado'));
    LStream := StorageOpen(LBucket, LPath);
    if LStream = nil then
      raise ETramoHttp.Create(404, 'FILE-NOT-FOUND', Pt('Arquivo n\u00e3o encontrado'));
    SendObject(LStream, LPath, '', 'public, max-age=86400');
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFilesController.Sign;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LBucket, LPath, LDownload: string;
  LInfo: TStorageBucket;
  LTtl: Integer;
  LValue: TJSONValue;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['bucket', 'path', 'expires_in', 'download']);
    LBucket := JsonStr(LBody, 'bucket');
    if not FindBucket(LBucket, LInfo) then
      raise ETramoHttp.Create(400, 'VAL-BUCKET', Pt('Bucket desconhecido'));
    if LInfo.IsPublic then
      raise ETramoHttp.Create(400, 'VAL-BUCKET', Pt('Este bucket \u00e9 p\u00fablico: use a URL p\u00fablica, n\u00e3o a assinada'));
    LPath := NormalizeStoredPath(LBucket, JsonStr(LBody, 'path'));
    if LPath = '' then
      raise ETramoHttp.Create(400, 'VAL-PATH', Pt('Caminho inv\u00e1lido'));
    LTtl := 0;
    if BodyHas(LBody, 'expires_in') then
    begin
      if not BodyInt(LBody, 'expires_in', LTtl) then
        raise ETramoHttp.Create(400, 'VAL-TYPE', Pt('expires_in deve ser um n\u00famero de segundos'));
    end
    else
      LTtl := Round(GCfg.GetNumber('tramo.signed_url_ttl_s', 3600));
    if (LTtl < 60) or (LTtl > 86400) then
      raise ETramoHttp.Create(400, 'VAL-RANGE', Pt('expires_in deve estar entre 60 e 86400 segundos'));
    LDownload := '';
    LValue := LBody.GetValue('download');
    if LValue is TJSONString then
      LDownload := CleanDownloadName(TJSONString(LValue).Value)
    else if (LValue is TJSONBool) and TJSONBool(LValue).AsBoolean then
      LDownload := CleanDownloadName(DefaultDownloadName(LPath));

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        if not CanReadObject(ATx, LBucket, LPath) then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
      end);
    if not StorageExists(LBucket, LPath) then
      raise ETramoHttp.Create(404, 'FILE-NOT-FOUND', Pt('Arquivo n\u00e3o encontrado'));
    LResult := TJSONObject.Create;
    LResult.AddPair('url', SignedUrl(LBucket, LPath, LTtl, LDownload));
    LResult.AddPair('expires_at', TJSONNumber.Create(NowUnix + LTtl));
    LResult.AddPair('expires_in', TJSONNumber.Create(LTtl));
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TFilesController.SignMany;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LBucket: string;
  LInfo: TStorageBucket;
  LTtl: Integer;
  LPaths: TJSONArray;
  LResult: TJSONObject;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['bucket', 'paths', 'expires_in']);
    LBucket := JsonStr(LBody, 'bucket');
    if not FindBucket(LBucket, LInfo) or LInfo.IsPublic then
      raise ETramoHttp.Create(400, 'VAL-BUCKET', Pt('Bucket desconhecido ou p\u00fablico'));
    if not (LBody.GetValue('paths') is TJSONArray) or (TJSONArray(LBody.GetValue('paths')).Count > 200) then
      raise ETramoHttp.Create(400, 'VAL-PATH', Pt('paths deve ser uma lista de at\u00e9 200 caminhos'));
    LPaths := TJSONArray(LBody.GetValue('paths'));
    LTtl := Round(GCfg.GetNumber('tramo.signed_url_ttl_s', 3600));
    if BodyHas(LBody, 'expires_in') then
      if not BodyInt(LBody, 'expires_in', LTtl) or (LTtl < 60) or (LTtl > 86400) then
        raise ETramoHttp.Create(400, 'VAL-RANGE', Pt('expires_in deve estar entre 60 e 86400 segundos'));
    LResult := TJSONObject.Create;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LUrls: TJSONObject;
        LItem: TJSONValue;
        LStored, LPath: string;
      begin
        LUrls := TJSONObject.Create;
        LResult.AddPair('urls', LUrls);
        for LItem in LPaths do
        begin
          LStored := '';
          if LItem is TJSONString then
            LStored := TJSONString(LItem).Value;
          LPath := NormalizeStoredPath(LBucket, LStored);
          if (LPath <> '') and (LUrls.GetValue(LStored) = nil) then
            if CanReadObject(ATx, LBucket, LPath) and StorageExists(LBucket, LPath) then
              LUrls.AddPair(LStored, SignedUrl(LBucket, LPath, LTtl, ''))
            else
              LUrls.AddPair(LStored, TJSONNull.Create);
        end;
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

// Foto de perfil e logo: o servidor nomeia o arquivo (usuario-hora.ext), grava e devolve o caminho e a URL publica.
procedure TFilesController.UploadAvatar;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LMime, LPath: string;
  LBytes: TBytes;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LBytes := ReadUpload('avatars', LBucket, LMime);
    LPath := LCaller.UserId + '-' + IntToStr(NowMs) + '.' + ExtensionFor(LMime);
    StoragePut('avatars', LPath, LBytes);
    LResult := TJSONObject.Create;
    LResult.AddPair('bucket', 'avatars');
    LResult.AddPair('path', LPath);
    LResult.AddPair('url', PublicUrl('avatars', LPath));
    LResult.AddPair('size', TJSONNumber.Create(Length(LBytes)));
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

procedure TFilesController.UploadLogo;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LMime, LPath: string;
  LBytes: TBytes;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlOfficeBrand);
      end);
    LBytes := ReadUpload('logos', LBucket, LMime);
    LPath := LCaller.UserId + '-' + IntToStr(NowMs) + '.' + ExtensionFor(LMime);
    StoragePut('logos', LPath, LBytes);
    LResult := TJSONObject.Create;
    LResult.AddPair('bucket', 'logos');
    LResult.AddPair('path', LPath);
    LResult.AddPair('url', PublicUrl('logos', LPath));
    LResult.AddPair('size', TJSONNumber.Create(Length(LBytes)));
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

// O nome da foto e da logo e <pessoa>-<hora>.<ext> (UploadAvatar/UploadLogo): os 36 primeiros caracteres sao o id de quem enviou.
function UploaderOf(const APath: string): string;
begin
  Result := '';
  if (Length(APath) > 37) and (APath[37] = '-') and (Pos('/', APath) = 0) and IsSafePath(APath) and IsUuid(Copy(APath, 1, 36)) then
    Result := LowerCase(Copy(APath, 1, 36));
end;

procedure TFilesController.RemoveAvatar;
var
  LCaller: TTramoCaller;
  LPath: string;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LPath := Trim(Context.Request.QueryStringParam('path'));
    if UploaderOf(LPath) <> LowerCase(LCaller.UserId) then
      raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('S\u00f3 a sua pr\u00f3pria foto pode ser apagada'));
    // a foto em uso no perfil nao sai (a tela so apaga a antiga, depois de gravar a nova)
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if GDb.QueryOne('SELECT 1 AS x FROM public.profiles p WHERE p.id = auth.uid() AND p.avatar_url LIKE ''%'' || CAST(:p AS text) || ''%''',
          [TFwkParam.Create('p', LPath)], LRow, ATx) then
        begin
          LRow.Free;
          raise ETramoHttp.Create(409, 'IN-USE', Pt('Esta foto ainda est\u00e1 no seu perfil'));
        end;
      end);
    StorageDelete('avatars', LPath);
    LResult := TJSONObject.Create;
    LResult.AddPair('deleted', TJSONBool.Create(True));
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

procedure TFilesController.RemoveLogo;
var
  LCaller: TTramoCaller;
  LPath, LUploader: string;
  LResult: TJSONObject;
begin
  LResult := nil;
  try
    LCaller := Authenticate;
    LPath := Trim(Context.Request.QueryStringParam('path'));
    LUploader := UploaderOf(LPath);
    if LUploader = '' then
      raise ETramoHttp.Create(400, 'BAD-VALUE', Pt('Caminho inv\u00e1lido'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        RequireRule(ATx, rlOfficeBrand);
        if not GDb.QueryOne('SELECT 1 AS x FROM public.profiles p WHERE p.id = CAST(:u AS uuid) AND p.office_id = public.get_my_office_id()',
          [TFwkParam.Create('u', LUploader)], LRow, ATx) then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
        LRow.Free;
        // nenhum escritorio usa a logo (logo_url guarda a URL publica, que termina no caminho)
        if GDb.QueryOne('SELECT 1 AS x FROM public.offices o WHERE o.logo_url LIKE ''%'' || CAST(:p AS text) || ''%''',
          [TFwkParam.Create('p', LPath)], LRow, ATx) then
        begin
          LRow.Free;
          raise ETramoHttp.Create(409, 'IN-USE', Pt('Esta logo ainda est\u00e1 em uso'));
        end;
      end);
    StorageDelete('logos', LPath);
    LResult := TJSONObject.Create;
    LResult.AddPair('deleted', TJSONBool.Create(True));
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
end;

// ---------------------------------------------------------------------------------------------------------------------
// Arquivos do projeto
// ---------------------------------------------------------------------------------------------------------------------

procedure TProjectFilesController.ListFolders;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    // sem filtro de escritorio: o project_id e o escopo (a policy deixa a equipe do escritorio e o convidado ativo)
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT f.*, coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at, x.id) FROM public.project_files x WHERE x.folder_id = f.id ' +
      'AND x.project_id = f.project_id), CAST(''[]'' AS jsonb)) AS files FROM public.project_folders f WHERE f.project_id = CAST(:p AS uuid)',
      'x.created_at, x.id'), [TFwkParam.Create('p', QueryUuid('project_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectFilesController.CreateFolder;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject: string;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['project_id', 'name']);
    LProject := BodyUuid(LBody, 'project_id');
    if LProject = '' then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('O campo project_id \u00e9 obrigat\u00f3rio'));
    if LBody.GetValue('name') = nil then
      raise ETramoHttp.Create(400, 'VAL-NAME', Pt('O nome da pasta \u00e9 obrigat\u00f3rio'));
    TrimRequired(LBody, 'name', 200);
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.project_folders AS f (project_id, name) VALUES (CAST(:p AS uuid), :n) RETURNING ' +
      'CAST(to_jsonb(f) || jsonb_build_object(''files'', CAST(''[]'' AS jsonb)) AS text) AS j',
      [TFwkParam.Create('p', LProject), TFwkParam.Create('n', JsonStr(LBody, 'name'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectFilesController.Upload;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LProject, LFolder, LName, LMime, LPath: string;
  LBytes: TBytes;
  LResult: TJSONValue;
  LWritten: Boolean;
begin
  LResult := nil;
  LWritten := False;
  LPath := '';
  try
    LCaller := Authenticate;
    LProject := QueryUuid('project_id');
    LFolder := QueryUuid('folder_id');
    LName := UploadName;
    LBytes := ReadUpload('project-files', LBucket, LMime);
    LPath := LProject + '/' + LFolder + '/' + UploadStamp + '_' + SafeFileName(LName);
    RequireStorageSpace(LCaller.UserId, LProject, Length(LBytes));

    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        // a pasta tem de ser DESTE projeto (a policy so confere o projeto e o escritorio)
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.project_folders f WHERE f.id = CAST(:f AS uuid) AND f.project_id = CAST(:p AS uuid)',
          [TFwkParam.Create('f', LFolder), TFwkParam.Create('p', LProject)]) then
          raise ETramoHttp.Create(422, 'REF-FOLDER', Pt('A pasta escolhida n\u00e3o existe neste projeto.'));
        LResult := QueryJson(ATx, 'INSERT INTO public.project_files AS pf (project_id, folder_id, name, file_path, file_type, file_size) VALUES (' +
          'CAST(:p AS uuid), CAST(:f AS uuid), :n, :fp, :t, CAST(:s AS bigint)) RETURNING CAST(to_jsonb(pf) AS text) AS j',
          [TFwkParam.Create('p', LProject), TFwkParam.Create('f', LFolder), TFwkParam.Create('n', LName), TFwkParam.Create('fp', LPath),
           TFwkParam.Create('t', LMime), TFwkParam.Create('s', IntToStr(Length(LBytes)))]);
        // o arquivo entra ainda dentro da transacao: se a gravacao falha, a linha nao fica
        StoragePut('project-files', LPath, LBytes);
        LWritten := True;
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if LWritten then
        StorageDelete('project-files', LPath);
      RenderException(E);
    end;
  end;
end;

procedure TProjectFilesController.FolderImpact;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone,
      'SELECT CAST(jsonb_build_object(''files'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', f.id, ''name'', f.name, ' +
      '''file_path'', f.file_path, ''created_by'', f.created_by) ORDER BY f.name) FROM public.project_files f WHERE f.folder_id = CAST(:id AS uuid)), CAST(''[]'' AS jsonb)), ' +
      '''uploaders'', coalesce((SELECT jsonb_agg(jsonb_build_object(''id'', u.created_by, ''count'', u.n, ''name'', ' +
      'CASE WHEN u.created_by IS NULL THEN ''sem autor (arquivos antigos)'' ELSE coalesce(p.full_name, ''Pessoa fora do escrit\u00f3rio'') END) ORDER BY u.n DESC) ' +
      'FROM (SELECT f.created_by, count(*) AS n FROM public.project_files f WHERE f.folder_id = CAST(:id AS uuid) GROUP BY f.created_by) u ' +
      'LEFT JOIN public.profiles p ON p.id = u.created_by), CAST(''[]'' AS jsonb))) AS text) AS j',
      [TFwkParam.Create('id', PathUuid('id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectFilesController.RemoveFolder;
var
  LCaller: TTramoCaller;
  LId: string;
  LWithFiles: Boolean;
  LPaths: TArray<string>;
  LPath: string;
  LDeleted: Integer;
  LResult: TJSONObject;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LWithFiles := SameText(Trim(Context.Request.QueryStringParam('with_files')), 'true');
    LPaths := [];
    LDeleted := 0;
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LCount, LGone: Integer;
        LList: TFwkRowSet;
        I: Integer;
      begin
        LCount := 0;
        if GDb.QueryOne('SELECT count(*) AS n FROM public.project_files f WHERE f.folder_id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], LRow, ATx) then
          try
            LCount := StrToIntDef(VarText(LRow['n']), 0);
          finally
            LRow.Free;
          end;
        if (LCount > 0) and not LWithFiles then
          raise ETramoHttp.CreateData(409, 'FOLDER-NOT-EMPTY', Format(Pt('A pasta tem %d arquivo(s). Exclua os arquivos antes \u2014 a pasta s\u00f3 sai vazia.'), [LCount]),
            TJSONObject.Create.AddPair('file_count', TJSONNumber.Create(LCount)));
        if LCount > 0 then
        begin
          LList := GDb.Query('SELECT coalesce(f.file_path, '''') AS fp FROM public.project_files f WHERE f.folder_id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx);
          try
            SetLength(LPaths, LList.Count);
            for I := 0 to LList.Count - 1 do
              LPaths[I] := VarText(LList[I]['fp']);
          finally
            LList.Free;
          end;
          // a policy de quem apaga cada arquivo (quem enviou ou a gestao): se algum nao sai, nada sai
          LGone := GDb.Execute('DELETE FROM public.project_files f WHERE f.folder_id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx);
          if LGone < LCount then
            raise ETramoHttp.Create(403, 'FORBIDDEN', Format(Pt('%d arquivo(s) n\u00e3o podem ser exclu\u00eddos por voc\u00ea (sem permiss\u00e3o) \u2014 nada foi exclu\u00eddo.'), [LCount - LGone]));
          LDeleted := LGone;
        end;
        if GDb.Execute('DELETE FROM public.project_folders d WHERE d.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o: a gest\u00e3o exclui qualquer pasta; quem criou a pasta exclui s\u00f3 se ela estiver vazia.'));
      end);
    // os arquivos saem do disco depois que o banco aceitou
    for LPath in LPaths do
      if LPath <> '' then
        StorageDelete('project-files', NormalizeStoredPath('project-files', LPath));
    LResult := TJSONObject.Create;
    LResult.AddPair('deleted', TJSONBool.Create(True));
    LResult.AddPair('files_deleted', TJSONNumber.Create(LDeleted));
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectFilesController.RemoveFile;
var
  LCaller: TTramoCaller;
  LId, LStored: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LStored := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne('SELECT f.file_path AS fp FROM public.project_files f WHERE f.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Arquivo n\u00e3o encontrado'));
        try
          LStored := VarText(LRow['fp']);
        finally
          LRow.Free;
        end;
        // primeiro a linha: se a policy recusar (0 linhas), o arquivo fica
        if GDb.Execute('DELETE FROM public.project_files WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt(FILE_NO_PERMISSION));
      end);
    StorageDelete('project-files', NormalizeStoredPath('project-files', LStored));
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ---------------------------------------------------------------------------------------------------------------------
// Itens (eletros) do projeto
// ---------------------------------------------------------------------------------------------------------------------

function ItemFields: TArray<TPatchField>;
begin
  SetLength(Result, 5);
  Result[0] := PF('project_id', pkUuid);
  Result[1] := PF('name', pkText);
  Result[2] := PF('dimensions', pkText);
  Result[3] := PF('notes', pkText);
  Result[4] := PF('link_url', pkText);
end;

// A pasta das fotos de um item (Item 302 do v1): <projeto>/itens/<item>
function ItemFolder(const AProject, AItem: string): string;
begin
  Result := LowerCase(AProject) + '/itens/' + LowerCase(AItem);
end;

// O projeto e a capa do item que a pessoa le; 404 se nao le.
procedure ReadItem(const ATx: IFwkTransaction; const AId: string; out AProject, ACover: string);
var
  LRow: TFwkRow;
begin
  if not GDb.QueryOne('SELECT CAST(i.project_id AS text) AS p, coalesce(i.image_url, '''') AS img FROM public.project_items i WHERE i.id = CAST(:id AS uuid)',
    [TFwkParam.Create('id', AId)], LRow, ATx) then
    raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Item n\u00e3o encontrado'));
  try
    AProject := VarText(LRow['p']);
    ACover := VarText(LRow['img']);
  finally
    LRow.Free;
  end;
end;

// Grava a capa (ou nula) conferindo que quem esta logado pode alterar o item; devolve o item.
function UpdateCover(const ATx: IFwkTransaction; const AId, APath: string): TJSONValue;
begin
  Result := QueryJson(ATx, 'UPDATE public.project_items i SET image_url = NULLIF(:path, '''') WHERE i.id = CAST(:id AS uuid) RETURNING CAST(to_jsonb(i) AS text) AS j',
    [TFwkParam.Create('path', APath), TFwkParam.Create('id', AId)]);
  if Result is TJSONNull then
  begin
    Result.Free;
    raise ETramoHttp.Create(403, 'FORBIDDEN', Pt(ITEM_NO_PERMISSION));
  end;
end;

procedure TProjectItemsController.CreateBatch;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LProject: string;
  LItems: TJSONValue;
  LResult: TJSONArray;
begin
  LBody := nil;
  LResult := TJSONArray.Create;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    LProject := BodyUuid(LBody, 'project_id');
    LItems := LBody.GetValue('items');
    if (LProject = '') or not (LItems is TJSONArray) or (TJSONArray(LItems).Count > 200) then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('Informe project_id e items (at\u00e9 200)'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LItem: TJSONValue;
        LName: string;
        LRow: TJSONValue;
      begin
        for LItem in TJSONArray(LItems) do
        begin
          if not (LItem is TJSONObject) then
            raise ETramoHttp.Create(400, 'VAL-ITEMS', Pt('Item inv\u00e1lido'));
          LName := Trim(JsonStr(TJSONObject(LItem), 'name'));
          if (LName = '') or (Length(LName) > 200) then
            raise ETramoHttp.Create(400, 'VAL-NAME', Pt('Cada item precisa de nome (at\u00e9 200 caracteres)'));
          LRow := QueryJson(ATx, 'INSERT INTO public.project_items AS i (project_id, name, dimensions, notes) VALUES (CAST(:p AS uuid), :n, ' +
            'NULLIF(:d, ''''), NULLIF(:o, '''')) RETURNING CAST(to_jsonb(i) AS text) AS j',
            [TFwkParam.Create('p', LProject), TFwkParam.Create('n', LName), TFwkParam.Create('d', JsonStr(TJSONObject(LItem), 'dimensions')),
             TFwkParam.Create('o', JsonStr(TJSONObject(LItem), 'notes'))]);
          LResult.AddElement(LRow);
        end;
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TProjectItemsController.ListPhotos;
var
  LCaller: TTramoCaller;
  LId, LProject, LCover, LPath: string;
  LPaths: TJSONArray;
  LResult: TJSONObject;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        ReadItem(ATx, LId, LProject, LCover);
      end);
    LCover := NormalizeStoredPath('project-files', LCover);
    LPaths := TJSONArray.Create;
    if LCover <> '' then
      LPaths.Add(LCover);
    for LPath in StorageListDir('project-files', ItemFolder(LProject, LId)) do
      if LPath <> LCover then
        LPaths.Add(LPath);
    LResult := TJSONObject.Create;
    LResult.AddPair('paths', LPaths);
    RenderOk(LResult);
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectItemsController.AddPhoto;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LId, LMime, LPath: string;
  LBytes: TBytes;
  LItem: TJSONValue;
  LResult: TJSONObject;
  LWritten: Boolean;
begin
  LItem := nil;
  LWritten := False;
  LPath := '';
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBytes := ReadUpload('project-files', LBucket, LMime);
    if not LMime.StartsWith('image/') then
      raise ETramoHttp.Create(415, 'FILE-TYPE', Pt('Esse tipo de arquivo n\u00e3o \u00e9 aceito.'));
    RequireStorageSpace(LCaller.UserId, '', Length(LBytes));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LProject, LCover: string;
      begin
        ReadItem(ATx, LId, LProject, LCover);
        LPath := ItemFolder(LProject, LId) + '/' + UploadStamp + '.' + ExtensionFor(LMime);
        // a mesma regra de quem altera o item (o banco recusa os outros); sem capa, a foto nova vira a capa
        if LCover = '' then
          LItem := UpdateCover(ATx, LId, LPath)
        else
          LItem := UpdateCover(ATx, LId, LCover);
        StoragePut('project-files', LPath, LBytes);
        LWritten := True;
      end);
    LResult := TJSONObject.Create;
    LResult.AddPair('path', LPath);
    LResult.AddPair('item', LItem);
    LItem := nil;
    RenderCreated(LResult);
  except
    on E: Exception do
    begin
      LItem.Free;
      if LWritten then
        StorageDelete('project-files', LPath);
      RenderException(E);
    end;
  end;
end;

procedure TProjectItemsController.RemovePhoto;
var
  LCaller: TTramoCaller;
  LId, LPath: string;
  LItem: TJSONValue;
begin
  LItem := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LPath := Trim(Context.Request.QueryStringParam('path'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LProject, LCover, LCoverPath: string;
      begin
        ReadItem(ATx, LId, LProject, LCover);
        LCoverPath := NormalizeStoredPath('project-files', LCover);
        // so a foto da pasta do item ou a capa dele
        if not (LPath.StartsWith(ItemFolder(LProject, LId) + '/') or ((LCoverPath <> '') and (LPath = LCoverPath))) or not IsSafePath(LPath) then
          raise ETramoHttp.Create(400, 'VAL-PATH', Pt('Esta foto n\u00e3o \u00e9 deste item'));
        if LPath = LCoverPath then
          LItem := UpdateCover(ATx, LId, '')
        else
          LItem := UpdateCover(ATx, LId, LCover);
      end);
    StorageDelete('project-files', LPath);
    RenderOk(LItem);
    LItem := nil;
  except
    on E: Exception do
    begin
      LItem.Free;
      RenderException(E);
    end;
  end;
end;

procedure TProjectItemsController.SetCover;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LPath: string;
  LItem: TJSONValue;
begin
  LBody := nil;
  LItem := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    LPath := Trim(JsonStr(LBody, 'path'));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LProject, LCover: string;
      begin
        ReadItem(ATx, LId, LProject, LCover);
        if (LPath <> '') and (not LPath.StartsWith(ItemFolder(LProject, LId) + '/') or not IsSafePath(LPath)) and
          (LPath <> NormalizeStoredPath('project-files', LCover)) then
          raise ETramoHttp.Create(400, 'VAL-PATH', Pt('Esta foto n\u00e3o \u00e9 deste item'));
        LItem := UpdateCover(ATx, LId, LPath);
      end);
    RenderOk(LItem);
    LItem := nil;
  except
    on E: Exception do
    begin
      LItem.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TProjectItemsController.RemoveBriefingItem;
var
  LCaller: TTramoCaller;
  LId, LProject, LCover: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        ReadItem(ATx, LId, LProject, LCover);
        if GDb.QueryOne('SELECT CAST(public.delete_briefing_item(CAST(:id AS uuid)) AS text) AS x', [TFwkParam.Create('id', LId)], LRow, ATx) then
          LRow.Free;
      end);
    if LCover <> '' then
      StorageDelete('project-files', NormalizeStoredPath('project-files', LCover));
    StorageDeleteDir('project-files', ItemFolder(LProject, LId));
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectItemsController.ListItems;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList('SELECT i.* FROM public.project_items i WHERE i.project_id = CAST(:p AS uuid)', 'x.created_at, x.id'),
      [TFwkParam.Create('p', QueryUuid('project_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectItemsController.CreateItem;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LCols, LVals: string;
  LParams: TArray<TFwkParam>;
begin
  LBody := nil;
  try
    LCaller := Authenticate;
    LBody := ReadBody;
    if (BodyUuid(LBody, 'project_id') = '') or (LBody.GetValue('name') = nil) then
      raise ETramoHttp.Create(400, 'VAL-REQUIRED', Pt('Informe project_id e name'));
    TrimRequired(LBody, 'name', 200);
    BuildInsert(LBody, ItemFields, LCols, LVals, LParams);
    RenderCreated(JsonAsUserFound(LCaller.UserId, rlNone,
      'INSERT INTO public.project_items AS i (' + LCols + ') VALUES (' + LVals + ') RETURNING CAST(to_jsonb(i) AS text) AS j', LParams));
  except
    on E: Exception do
      RenderException(E);
  end;
  LBody.Free;
end;

procedure TProjectItemsController.UpdateItem;
var
  LCaller: TTramoCaller;
  LBody: TJSONObject;
  LId, LSet: string;
  LParams: TArray<TFwkParam>;
  LResult: TJSONValue;
begin
  LBody := nil;
  LResult := nil;
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBody := ReadBody;
    RejectUnknownKeys(LBody, ['name', 'dimensions', 'notes', 'link_url']);
    if LBody.GetValue('name') <> nil then
    begin
      if LBody.GetValue('name') is TJSONNull then
        raise ETramoHttp.Create(400, 'VAL-NULL', Pt('O campo name n\u00e3o pode ser nulo'));
      TrimRequired(LBody, 'name', 200);
    end;
    LSet := BuildPatch(LBody, ItemFields, LParams);
    SetLength(LParams, Length(LParams) + 1);
    LParams[High(LParams)] := TFwkParam.Create('id', LId);
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.project_items i WHERE i.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)]) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Item n\u00e3o encontrado'));
        LResult := QueryJson(ATx, 'UPDATE public.project_items i SET ' + LSet + ' WHERE i.id = CAST(:id AS uuid) RETURNING CAST(to_jsonb(i) AS text) AS j', LParams);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt(ITEM_NO_PERMISSION));
      end);
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      RenderException(E);
    end;
  end;
  LBody.Free;
end;

procedure TProjectItemsController.SetImage;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LId, LMime, LPath, LOld: string;
  LBytes: TBytes;
  LResult: TJSONValue;
  LWritten: Boolean;
begin
  LResult := nil;
  LWritten := False;
  LPath := '';
  LOld := '';
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LBytes := ReadUpload('project-files', LBucket, LMime);
    if not LMime.StartsWith('image/') then
      raise ETramoHttp.Create(415, 'FILE-TYPE', Pt('Esse tipo de arquivo n\u00e3o \u00e9 aceito.'));
    RequireStorageSpace(LCaller.UserId, '', Length(LBytes));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
        LProject: string;
      begin
        if not GDb.QueryOne('SELECT CAST(i.project_id AS text) AS p, coalesce(i.image_url, '''') AS img FROM public.project_items i WHERE i.id = CAST(:id AS uuid)',
          [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Item n\u00e3o encontrado'));
        try
          LProject := VarText(LRow['p']);
          LOld := VarText(LRow['img']);
        finally
          LRow.Free;
        end;
        LPath := LProject + '/itens/' + UploadStamp + '.' + ExtensionFor(LMime);
        LResult := QueryJson(ATx, 'UPDATE public.project_items i SET image_url = :path WHERE i.id = CAST(:id AS uuid) RETURNING CAST(to_jsonb(i) AS text) AS j',
          [TFwkParam.Create('path', LPath), TFwkParam.Create('id', LId)]);
        if LResult is TJSONNull then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt(ITEM_NO_PERMISSION));
        StoragePut('project-files', LPath, LBytes);
        LWritten := True;
      end);
    // a foto antiga so sai depois que o banco aceitou a nova
    if LOld <> '' then
      StorageDelete('project-files', NormalizeStoredPath('project-files', LOld));
    RenderOk(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if LWritten then
        StorageDelete('project-files', LPath);
      RenderException(E);
    end;
  end;
end;

procedure TProjectItemsController.RemoveItem;
var
  LCaller: TTramoCaller;
  LId, LImage, LProject: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LImage := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne('SELECT coalesce(i.image_url, '''') AS img, CAST(i.project_id AS text) AS p FROM public.project_items i WHERE i.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Item n\u00e3o encontrado'));
        try
          LImage := VarText(LRow['img']);
          LProject := VarText(LRow['p']);
        finally
          LRow.Free;
        end;
        if GDb.Execute('DELETE FROM public.project_items WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt(ITEM_NO_PERMISSION));
      end);
    if LImage <> '' then
      StorageDelete('project-files', NormalizeStoredPath('project-files', LImage));
    // as fotos da pasta do item (Item 302 do v1)
    if LProject <> '' then
      StorageDeleteDir('project-files', ItemFolder(LProject, LId));
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ---------------------------------------------------------------------------------------------------------------------
// Referencias do projeto
// ---------------------------------------------------------------------------------------------------------------------

procedure TProjectReferencesController.ListReferences;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlNone, SqlList(
      'SELECT r.id, r.project_id, r.url, r.name, r.size, r.created_at, r.created_by FROM public.project_references r WHERE r.project_id = CAST(:p AS uuid)',
      'x.created_at, x.id'), [TFwkParam.Create('p', QueryUuid('project_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TProjectReferencesController.Upload;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LProject, LName, LMime, LPath: string;
  LBytes: TBytes;
  LResult: TJSONValue;
  LWritten: Boolean;
begin
  LResult := nil;
  LWritten := False;
  LPath := '';
  try
    LCaller := Authenticate;
    LProject := QueryUuid('project_id');
    LName := UploadName;
    LBytes := ReadUpload('project-files', LBucket, LMime);
    LPath := LProject + '/referencias/' + UploadStamp + '_' + SafeFileName(LName);
    RequireStorageSpace(LCaller.UserId, LProject, Length(LBytes));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        LResult := QueryJson(ATx, 'INSERT INTO public.project_references AS r (project_id, url, name, size) VALUES (CAST(:p AS uuid), :u, :n, CAST(:s AS bigint)) ' +
          'RETURNING CAST(jsonb_build_object(''id'', r.id, ''project_id'', r.project_id, ''url'', r.url, ''name'', r.name, ''size'', r.size, ' +
          '''created_at'', r.created_at, ''created_by'', r.created_by) AS text) AS j',
          [TFwkParam.Create('p', LProject), TFwkParam.Create('u', LPath), TFwkParam.Create('n', LName), TFwkParam.Create('s', IntToStr(Length(LBytes)))]);
        StoragePut('project-files', LPath, LBytes);
        LWritten := True;
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if LWritten then
        StorageDelete('project-files', LPath);
      RenderException(E);
    end;
  end;
end;

procedure TProjectReferencesController.RemoveReference;
var
  LCaller: TTramoCaller;
  LId, LStored: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LStored := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        if not GDb.QueryOne('SELECT r.url AS u FROM public.project_references r WHERE r.id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Refer\u00eancia n\u00e3o encontrada'));
        try
          LStored := VarText(LRow['u']);
        finally
          LRow.Free;
        end;
        if GDb.Execute('DELETE FROM public.project_references WHERE id = CAST(:id AS uuid)', [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt(REFERENCE_NO_PERMISSION));
      end);
    StorageDelete('project-files', NormalizeStoredPath('project-files', LStored));
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

// ---------------------------------------------------------------------------------------------------------------------
// Anexos de lancamento (comprovantes)
// ---------------------------------------------------------------------------------------------------------------------

procedure TFinanceAttachmentsController.ListAttachments;
var
  LCaller: TTramoCaller;
begin
  try
    LCaller := Authenticate;
    RenderOk(JsonAsUser(LCaller.UserId, rlFinance, SqlList(
      'SELECT a.* FROM public.lancamento_anexos a WHERE a.lancamento_id = CAST(:l AS uuid) AND a.office_id = ' + MY_OFFICE, 'x.created_at DESC, x.id'),
      [TFwkParam.Create('l', QueryUuid('lancamento_id'))]));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

procedure TFinanceAttachmentsController.Upload;
var
  LCaller: TTramoCaller;
  LBucket: TStorageBucket;
  LLancamento, LName, LMime, LPath, LSafe: string;
  LBytes: TBytes;
  LResult: TJSONValue;
  LWritten: Boolean;
begin
  LResult := nil;
  LWritten := False;
  LPath := '';
  try
    LCaller := Authenticate;
    LLancamento := QueryUuid('lancamento_id');
    LName := UploadName;
    LSafe := SafeFileName(LName);
    if Length(LSafe) < 3 then
      raise ETramoHttp.Create(422, 'FILE-NAME', Pt('Nome de arquivo inv\u00e1lido. Por favor, renomeie o arquivo.'));
    LBytes := ReadUpload('lancamento-anexos', LBucket, LMime);
    // {usuario}/{lancamento}/{hora}_{nome}: o mesmo caminho do front de hoje
    LPath := LCaller.UserId + '/' + LLancamento + '/' + UploadStamp + '_' + LSafe;
    RequireStorageSpace(LCaller.UserId, '', Length(LBytes));
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      begin
        RequireRule(ATx, rlFinance);
        if not RowExists(ATx, 'SELECT 1 AS x FROM public.lancamentos l WHERE l.id = CAST(:l AS uuid) AND l.office_id = ' + MY_OFFICE, [TFwkParam.Create('l', LLancamento)]) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Lan\u00e7amento n\u00e3o encontrado'));
        LResult := QueryJson(ATx, 'INSERT INTO public.lancamento_anexos AS a (lancamento_id, user_id, arquivo_nome, arquivo_path, arquivo_tamanho, arquivo_tipo) VALUES (' +
          'CAST(:l AS uuid), auth.uid(), :n, :p, CAST(:s AS bigint), :t) RETURNING CAST(to_jsonb(a) AS text) AS j',
          [TFwkParam.Create('l', LLancamento), TFwkParam.Create('n', LName), TFwkParam.Create('p', LPath),
           TFwkParam.Create('s', IntToStr(Length(LBytes))), TFwkParam.Create('t', LMime)]);
        StoragePut('lancamento-anexos', LPath, LBytes);
        LWritten := True;
      end);
    RenderCreated(LResult);
    LResult := nil;
  except
    on E: Exception do
    begin
      LResult.Free;
      if LWritten then
        StorageDelete('lancamento-anexos', LPath);
      RenderException(E);
    end;
  end;
end;

procedure TFinanceAttachmentsController.RemoveAttachment;
var
  LCaller: TTramoCaller;
  LId, LStored: string;
begin
  try
    LCaller := Authenticate;
    LId := PathUuid('id');
    LStored := '';
    RunAsUser(GDb, LCaller.UserId,
      procedure(const ATx: IFwkTransaction)
      var
        LRow: TFwkRow;
      begin
        RequireRule(ATx, rlFinance);
        if not GDb.QueryOne('SELECT a.arquivo_path AS p FROM public.lancamento_anexos a WHERE a.id = CAST(:id AS uuid) AND a.office_id = ' + MY_OFFICE,
          [TFwkParam.Create('id', LId)], LRow, ATx) then
          raise ETramoHttp.Create(404, 'NOT-FOUND', Pt('Anexo n\u00e3o encontrado ou sem permiss\u00e3o'));
        try
          LStored := VarText(LRow['p']);
        finally
          LRow.Free;
        end;
        if GDb.Execute('DELETE FROM public.lancamento_anexos WHERE id = CAST(:id AS uuid) AND office_id = ' + MY_OFFICE, [TFwkParam.Create('id', LId)], ATx) = 0 then
          raise ETramoHttp.Create(403, 'FORBIDDEN', Pt('Sem permiss\u00e3o para esta opera\u00e7\u00e3o'));
      end);
    StorageDelete('lancamento-anexos', NormalizeStoredPath('lancamento-anexos', LStored));
    RenderOk(TJSONObject.Create.AddPair('deleted', TJSONBool.Create(True)));
  except
    on E: Exception do
      RenderException(E);
  end;
end;

end.
