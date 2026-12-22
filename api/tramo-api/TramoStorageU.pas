unit TramoStorageU;

// Armazenamento de arquivos em DISCO LOCAL (decisao D6: local primeiro; trocar por S3/MinIO depois mexe so nesta unidade) e a URL assinada.
//
// O Supabase Storage tinha 5 buckets com limite de tamanho e de tipo (changelog, Item 261). Aqui sao os mesmos 5, como pastas dentro de
// tramo.storage_root (/data/files): <root>/<bucket>/<caminho do objeto>. O caminho do objeto e o MESMO que o front ja grava nas tabelas
// (project_files.file_path, project_items.image_url, project_references.url, lancamento_anexos.arquivo_path), entao os arquivos copiados do
// Supabase na Fase 4 caem no lugar certo sem reescrever a tabela.
//
// Seguranca:
//  - o caminho vem do SERVIDOR (ids e nome limpo); mesmo assim toda leitura e gravacao passa por IsSafePath (sem "..", sem barra no fim,
//    so letras, numeros, ponto, sublinhado e hifen por trecho) e o caminho final e conferido contra a raiz;
//  - gravar nunca sobrescreve (upsert falso, como o front): grava num arquivo temporario e renomeia;
//  - o tipo declarado tem de estar na lista do bucket E o inicio do arquivo tem de ser do tipo declarado (PNG que e executavel nao entra);
//  - a URL assinada e HMAC-SHA256 de bucket|caminho|validade|nome-de-download com uma chave so do servidor; vale ate a validade, nao verifica
//    quem abre (e um bearer, igual ao createSignedUrl do Supabase), por isso e curta (1 h por padrao).

interface

uses
  System.SysUtils,
  System.Classes;

type
  EStorageError = class(Exception);
  EStorageExists = class(EStorageError);

  TStorageBucket = record
    Name: string;
    IsPublic: Boolean;   // avatars e logos: a URL e fixa e vai direto em <img src> (e no PDF), sem assinatura
    MaxBytes: Int64;
    Mimes: string;       // ',tipo,tipo/*,' em minusculas
  end;

{ Os 5 buckets do Supabase. }
function FindBucket(const AName: string; out ABucket: TStorageBucket): Boolean;

{ Caminho de objeto valido: trechos de [A-Za-z0-9._-], sem "." nem "..", sem vazio, ate 400 caracteres. }
function IsSafePath(const APath: string): Boolean;

{ O que a tabela guarda pode ser o caminho puro (dado novo) ou a URL publica completa do Supabase (dado antigo): devolve o caminho puro,
  ou '' se nao der para extrair. Mesma regra do extractStoragePath do front. }
function NormalizeStoredPath(const ABucket, AValue: string): string;

{ Nome de arquivo limpo para o disco: so [A-Za-z0-9._-], no maximo 100 caracteres; nunca vazio. }
function SafeFileName(const AName: string): string;

{ Tipo (sem parametros, minusculo) do cabecalho Content-Type. }
function CleanMime(const AHeader: string): string;

function MimeAllowed(const ABucket: TStorageBucket; const AMime: string): Boolean;

{ O inicio do arquivo e do tipo declarado? Tipos que nao sabemos conferir passam. }
function ContentMatchesMime(const AMime: string; const ABytes: TBytes): Boolean;

{ Regra de arquivos do Pedro (10/11/2026): o zip do Office (.docx/.xlsx/.pptx) com macro (vbaProject.bin em qualquer pasta) e recusado. }
function HasOfficeMacro(const AMime: string; const ABytes: TBytes): Boolean;

{ Tipo de conteudo pela extensao, para servir o arquivo. }
function ContentTypeOf(const APath: string): string;

{ Extensao (sem ponto) para um tipo aceito; '' se nao conhecer. }
function ExtensionFor(const AMime: string): string;

{ Grava sem sobrescrever (EStorageExists se ja existe). }
procedure StoragePut(const ABucket, APath: string; const ABytes: TBytes);
{ Abre para leitura; nil se nao existe. Quem chama libera. }
function StorageOpen(const ABucket, APath: string): TFileStream;
function StorageExists(const ABucket, APath: string): Boolean;
{ Apaga se existe; nunca levanta erro (arquivo orfao e melhor que operacao pela metade). }
procedure StorageDelete(const ABucket, APath: string);
{ Apaga a pasta inteira de um prefixo de UM trecho (o id do projeto). }
procedure StorageDeleteTree(const ABucket, APrefix: string);
{ Os arquivos de uma pasta (so o primeiro nivel), como "pasta/nome", em ordem de nome; [] se a pasta nao existe. AFolder
  e montado pelo servidor (ex.: <projeto>/itens/<item>), nunca vindo do cliente. Arquivos que comecam com "." ficam fora. }
function StorageListDir(const ABucket, AFolder: string): TArray<string>;
{ Apaga uma pasta de varios trechos (ex.: <projeto>/itens/<item>) e o que ha nela; nunca levanta erro. }
procedure StorageDeleteDir(const ABucket, AFolder: string);

function NowUnix: Int64;

{ Parte da URL que vai depois de "/api/v1/files/object?": b, p, e, s e (opcional) d. }
function SignQuery(const ABucket, APath: string; const AExpiresAt: Int64; const ADownload: string): string;
{ Assinatura e validade conferem? }
function VerifySigned(const ABucket, APath: string; const AExpiresAt: Int64; const ADownload, ASignature: string): Boolean;

{ Nome para o cabecalho Content-Disposition: sem aspas, quebra de linha nem barra. }
function CleanDownloadName(const AName: string): string;

{ Codificacao por porcentagem (UTF-8) so com o que e seguro em URL: letras, numeros, - _ . ~. O espaco vira %20 (o TNetEncoding.URL
  usa "+", que no filename*= do Content-Disposition e um "+" de verdade). }
function UrlEncodeValue(const AText: string): string;

implementation

uses
  System.IOUtils,
  System.Hash,
  System.NetEncoding,
  System.DateUtils,
  TramoGlobalsU;

const
  MB = 1024 * 1024;
  IMAGE_SUBTYPES = ',png,jpeg,jpg,gif,webp,svg+xml,bmp,tiff,heic,heif,avif,';

function FindBucket(const AName: string; out ABucket: TStorageBucket): Boolean;
begin
  Result := True;
  ABucket.Name := AName;
  ABucket.IsPublic := False;
  if AName = 'project-files' then
  begin
    ABucket.MaxBytes := 25 * MB;
    // Regra de arquivos do Pedro (10/11/2026): imagens, PDF e os tres do Office novo (.docx, .xlsx, .pptx). Sairam os antigos (.doc,
    // .xls, .ppt) e os do iWork; os com macro (.docm, .xlsm, .pptm) nunca estiveram na lista e o zip com macro e recusado pelo conteudo.
    ABucket.Mimes := ',image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,';
  end
  else if AName = 'construction_media' then
  begin
    ABucket.MaxBytes := 10 * MB;
    ABucket.Mimes := ',image/*,';
  end
  else if AName = 'lancamento-anexos' then
  begin
    ABucket.MaxBytes := 5 * MB;
    ABucket.Mimes := ',application/pdf,image/png,image/jpeg,image/jpg,';
  end
  else if AName = 'avatars' then
  begin
    ABucket.IsPublic := True;
    ABucket.MaxBytes := 2 * MB;
    ABucket.Mimes := ',image/jpeg,image/png,image/webp,';
  end
  else if AName = 'logos' then
  begin
    ABucket.IsPublic := True;
    ABucket.MaxBytes := 2 * MB;
    ABucket.Mimes := ',image/png,image/jpeg,image/svg+xml,image/webp,';
  end
  else
    Result := False;
end;

function IsSafePath(const APath: string): Boolean;
var
  LSeg: string;
  C: Char;
begin
  Result := False;
  if (APath = '') or (Length(APath) > 400) then
    Exit;
  for LSeg in APath.Split(['/']) do
  begin
    if (LSeg = '') or (LSeg = '.') or (LSeg = '..') or (Length(LSeg) > 200) then
      Exit;
    for C in LSeg do
      if not CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9', '.', '_', '-']) then
        Exit;
  end;
  Result := True;
end;

function NormalizeStoredPath(const ABucket, AValue: string): string;
var
  LText, LMarker: string;
  LPos: Integer;
begin
  Result := '';
  LText := Trim(AValue);
  if LText = '' then
    Exit;
  if not (LText.StartsWith('http://', True) or LText.StartsWith('https://', True)) then
  begin
    if IsSafePath(LText) then
      Result := LText;
    Exit;
  end;
  LMarker := '/' + ABucket + '/';
  LPos := Pos(LMarker, LText);
  if LPos > 0 then
  begin
    Result := Copy(LText, LPos + Length(LMarker), MaxInt);
    LPos := Pos('?', Result);
    if LPos > 0 then
      Result := Copy(Result, 1, LPos - 1);
    if not IsSafePath(Result) then
      Result := '';
  end;
end;

function SafeFileName(const AName: string): string;
var
  C: Char;
  LDot: Integer;
  LBase, LExt: string;
begin
  Result := '';
  for C in Trim(AName) do
    if CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9', '.', '_', '-']) then
      Result := Result + C
    else
      Result := Result + '_';
  { "..", "." e nome so de pontos nao servem: pontos repetidos viram um e o nome nao comeca por ponto }
  while Pos('..', Result) > 0 do
    Result := StringReplace(Result, '..', '.', [rfReplaceAll]);
  while Result.StartsWith('.') do
    Delete(Result, 1, 1);
  if Length(Result) > 100 then
  begin
    LDot := LastDelimiter('.', Result);
    if (LDot > 0) and (Length(Result) - LDot <= 10) then
    begin
      LExt := Copy(Result, LDot, MaxInt);
      LBase := Copy(Result, 1, 100 - Length(LExt));
      Result := LBase + LExt;
    end
    else
      Result := Copy(Result, 1, 100);
  end;
  if Result = '' then
    Result := 'arquivo';
end;

function CleanMime(const AHeader: string): string;
var
  LPos: Integer;
begin
  Result := LowerCase(Trim(AHeader));
  LPos := Pos(';', Result);
  if LPos > 0 then
    Result := Trim(Copy(Result, 1, LPos - 1));
end;

function MimeAllowed(const ABucket: TStorageBucket; const AMime: string): Boolean;
var
  LType, LSub: string;
  LSlash: Integer;
begin
  Result := False;
  if (AMime = '') or (Pos(',', AMime) > 0) then
    Exit;
  if Pos(',' + AMime + ',', ABucket.Mimes) > 0 then
    Exit(True);
  LSlash := Pos('/', AMime);
  if LSlash < 2 then
    Exit;
  LType := Copy(AMime, 1, LSlash - 1);
  LSub := Copy(AMime, LSlash + 1, MaxInt);
  { "image/*" vale so para os subtipos de imagem conhecidos (nada de image/x-qualquer-coisa) }
  if (LType = 'image') and (Pos(',image/*,', ABucket.Mimes) > 0) and (Pos(',' + LSub + ',', IMAGE_SUBTYPES) > 0) then
    Result := True;
end;

function StartsWithBytes(const ABytes: TBytes; const APrefix: array of Byte; const AFrom: Integer = 0): Boolean;
var
  I: Integer;
begin
  Result := Length(ABytes) >= AFrom + Length(APrefix);
  if not Result then
    Exit;
  for I := 0 to High(APrefix) do
    if ABytes[AFrom + I] <> APrefix[I] then
      Exit(False);
end;

function ContainsAscii(const ABytes: TBytes; const AText: string; const ALimit: Integer): Boolean;
var
  I, J, LMax: Integer;
  LMatch: Boolean;
begin
  Result := False;
  LMax := Length(ABytes) - Length(AText);
  if LMax > ALimit then
    LMax := ALimit;
  for I := 0 to LMax do
  begin
    LMatch := True;
    for J := 1 to Length(AText) do
      if ABytes[I + J - 1] <> Byte(Ord(AText[J])) then
      begin
        LMatch := False;
        Break;
      end;
    if LMatch then
      Exit(True);
  end;
end;

function ContentMatchesMime(const AMime: string; const ABytes: TBytes): Boolean;
var
  I: Integer;
begin
  Result := True;
  if AMime = 'image/png' then
    Result := StartsWithBytes(ABytes, [$89, $50, $4E, $47, $0D, $0A, $1A, $0A])
  else if (AMime = 'image/jpeg') or (AMime = 'image/jpg') then
    Result := StartsWithBytes(ABytes, [$FF, $D8, $FF])
  else if AMime = 'image/gif' then
    Result := StartsWithBytes(ABytes, [$47, $49, $46, $38])
  else if AMime = 'image/webp' then
    Result := StartsWithBytes(ABytes, [$52, $49, $46, $46]) and StartsWithBytes(ABytes, [$57, $45, $42, $50], 8)
  else if AMime = 'image/bmp' then
    Result := StartsWithBytes(ABytes, [$42, $4D])
  else if AMime = 'application/pdf' then
    { o PDF pode ter lixo antes do cabecalho, ate 1 KB }
    Result := ContainsAscii(ABytes, '%PDF-', 1024)
  else if AMime = 'image/svg+xml' then
  begin
    { texto que comeca em "<" (depois de BOM e espacos) e tem a tag svg }
    I := 0;
    if StartsWithBytes(ABytes, [$EF, $BB, $BF]) then
      I := 3;
    while (I < Length(ABytes)) and (ABytes[I] in [$20, $09, $0A, $0D]) do
      Inc(I);
    Result := (I < Length(ABytes)) and (ABytes[I] = Ord('<')) and ContainsAscii(ABytes, '<svg', 4096);
  end
  else if (AMime = 'application/msword') or (AMime = 'application/vnd.ms-excel') or (AMime = 'application/vnd.ms-powerpoint') then
    Result := StartsWithBytes(ABytes, [$D0, $CF, $11, $E0]) or StartsWithBytes(ABytes, [$50, $4B, $03, $04])
  else if AMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then
    { o zip (um OLE antigo renomeado nao comeca com PK) com a pasta do Word }
    Result := StartsWithBytes(ABytes, [$50, $4B, $03, $04]) and ContainsAscii(ABytes, 'word/', MaxInt)
  else if AMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then
    Result := StartsWithBytes(ABytes, [$50, $4B, $03, $04]) and ContainsAscii(ABytes, 'xl/', MaxInt)
  else if AMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation' then
    Result := StartsWithBytes(ABytes, [$50, $4B, $03, $04]) and ContainsAscii(ABytes, 'ppt/', MaxInt)
  else if AMime.StartsWith('application/vnd.openxmlformats-officedocument.') or AMime.StartsWith('application/vnd.apple.') then
    Result := StartsWithBytes(ABytes, [$50, $4B, $03, $04]);
end;

function HasOfficeMacro(const AMime: string; const ABytes: TBytes): Boolean;
begin
  Result := AMime.StartsWith('application/vnd.openxmlformats-officedocument.') and ContainsAscii(ABytes, 'vbaProject.bin', MaxInt);
end;

function ContentTypeOf(const APath: string): string;
var
  LExt: string;
begin
  LExt := LowerCase(ExtractFileExt(APath));
  if (LExt = '.jpg') or (LExt = '.jpeg') then Result := 'image/jpeg'
  else if LExt = '.png' then Result := 'image/png'
  else if LExt = '.gif' then Result := 'image/gif'
  else if LExt = '.webp' then Result := 'image/webp'
  else if LExt = '.svg' then Result := 'image/svg+xml'
  else if LExt = '.bmp' then Result := 'image/bmp'
  else if (LExt = '.tif') or (LExt = '.tiff') then Result := 'image/tiff'
  else if LExt = '.heic' then Result := 'image/heic'
  else if LExt = '.heif' then Result := 'image/heif'
  else if LExt = '.avif' then Result := 'image/avif'
  else if LExt = '.pdf' then Result := 'application/pdf'
  else if LExt = '.doc' then Result := 'application/msword'
  else if LExt = '.docx' then Result := 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  else if LExt = '.xls' then Result := 'application/vnd.ms-excel'
  else if LExt = '.xlsx' then Result := 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  else if LExt = '.ppt' then Result := 'application/vnd.ms-powerpoint'
  else if LExt = '.pptx' then Result := 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  else if LExt = '.pages' then Result := 'application/vnd.apple.pages'
  else if LExt = '.numbers' then Result := 'application/vnd.apple.numbers'
  else if (LExt = '.key') or (LExt = '.keynote') then Result := 'application/vnd.apple.keynote'
  else
    Result := 'application/octet-stream';
end;

function ExtensionFor(const AMime: string): string;
begin
  if (AMime = 'image/jpeg') or (AMime = 'image/jpg') then Result := 'jpg'
  else if AMime = 'image/png' then Result := 'png'
  else if AMime = 'image/webp' then Result := 'webp'
  else if AMime = 'image/gif' then Result := 'gif'
  else if AMime = 'image/svg+xml' then Result := 'svg'
  else if AMime = 'image/bmp' then Result := 'bmp'
  else if AMime = 'image/tiff' then Result := 'tiff'
  else if AMime = 'image/heic' then Result := 'heic'
  else if AMime = 'image/heif' then Result := 'heif'
  else if AMime = 'image/avif' then Result := 'avif'
  else if AMime = 'application/pdf' then Result := 'pdf'
  else
    Result := '';
end;

// Arquivo no disco do objeto, ou '' se o bucket ou o caminho nao servem. A raiz e conferida de novo depois de montar o caminho.
function ObjectFile(const ABucket, APath: string): string;
var
  LRoot, LBucketDir, LFull: string;
  LBucket: TStorageBucket;
begin
  Result := '';
  if not FindBucket(ABucket, LBucket) or not IsSafePath(APath) then
    Exit;
  LRoot := IncludeTrailingPathDelimiter(GCfg.Get('tramo.storage_root', '/data/files'));
  LBucketDir := LRoot + ABucket + PathDelim;
  LFull := LBucketDir + StringReplace(APath, '/', PathDelim, [rfReplaceAll]);
  if not LFull.StartsWith(LBucketDir) then
    Exit;
  Result := LFull;
end;

procedure StoragePut(const ABucket, APath: string; const ABytes: TBytes);
var
  LFile, LTmp: string;
  LStream: TFileStream;
begin
  LFile := ObjectFile(ABucket, APath);
  if LFile = '' then
    raise EStorageError.Create('caminho de armazenamento invalido');
  ForceDirectories(ExtractFilePath(LFile));
  if FileExists(LFile) then
    raise EStorageExists.Create('o arquivo ja existe');
  LTmp := LFile + '.part-' + IntToHex(Random(MaxInt), 8);
  LStream := TFileStream.Create(LTmp, fmCreate);
  try
    if Length(ABytes) > 0 then
      LStream.WriteBuffer(ABytes[0], Length(ABytes));
  finally
    LStream.Free;
  end;
  if FileExists(LFile) then
  begin
    DeleteFile(LTmp);
    raise EStorageExists.Create('o arquivo ja existe');
  end;
  if not RenameFile(LTmp, LFile) then
  begin
    DeleteFile(LTmp);
    raise EStorageError.Create('nao foi possivel gravar o arquivo');
  end;
end;

function StorageOpen(const ABucket, APath: string): TFileStream;
var
  LFile: string;
begin
  Result := nil;
  LFile := ObjectFile(ABucket, APath);
  if (LFile <> '') and FileExists(LFile) then
    Result := TFileStream.Create(LFile, fmOpenRead or fmShareDenyNone);
end;

function StorageExists(const ABucket, APath: string): Boolean;
var
  LFile: string;
begin
  LFile := ObjectFile(ABucket, APath);
  Result := (LFile <> '') and FileExists(LFile);
end;

procedure StorageDelete(const ABucket, APath: string);
var
  LFile: string;
begin
  try
    LFile := ObjectFile(ABucket, APath);
    if (LFile <> '') and FileExists(LFile) then
      DeleteFile(LFile);
  except
    { arquivo orfao e melhor que a operacao pela metade }
  end;
end;

function StorageListDir(const ABucket, AFolder: string): TArray<string>;
var
  LDir, LName: string;
  LFiles: TArray<string>;
  LList: TStringList;
begin
  Result := [];
  LDir := ObjectFile(ABucket, AFolder);
  if (LDir = '') or not TDirectory.Exists(LDir) then
    Exit;
  LFiles := TDirectory.GetFiles(LDir);
  LList := TStringList.Create;
  try
    for LName in LFiles do
      if not ExtractFileName(LName).StartsWith('.') then
        LList.Add(AFolder + '/' + ExtractFileName(LName));
    LList.Sort;
    Result := LList.ToStringArray;
  finally
    LList.Free;
  end;
end;

procedure StorageDeleteDir(const ABucket, AFolder: string);
var
  LDir: string;
begin
  try
    LDir := ObjectFile(ABucket, AFolder);
    if (LDir <> '') and TDirectory.Exists(LDir) then
      TDirectory.Delete(LDir, True);
  except
    { idem }
  end;
end;

procedure StorageDeleteTree(const ABucket, APrefix: string);
var
  LDir: string;
begin
  try
    if (Pos('/', APrefix) > 0) or not IsSafePath(APrefix) then
      Exit;
    LDir := ObjectFile(ABucket, APrefix);
    if (LDir <> '') and TDirectory.Exists(LDir) then
      TDirectory.Delete(LDir, True);
  except
    { idem }
  end;
end;

function NowUnix: Int64;
begin
  Result := DateTimeToUnix(Now, False);
end;

function StorageKey: string;
begin
  Result := GCfg.Get('tramo.storage_secret', '');
  { sem chave propria, deriva da chave do JWT (separacao de dominio: o mesmo segredo nunca assina duas coisas diferentes) }
  if Result = '' then
    Result := 'tramo-storage-v1|' + GCfg.Get('auth.jwt.secret', '');
  if Length(Result) < 24 then
    raise EStorageError.Create('chave de assinatura de arquivos nao configurada');
end;

function SignPayload(const ABucket, APath: string; const AExpiresAt: Int64; const ADownload: string): string;
begin
  Result := ABucket + #10 + APath + #10 + IntToStr(AExpiresAt) + #10 + ADownload;
end;

function UrlEncodeValue(const AText: string): string;
var
  LBytes: TBytes;
  B: Byte;
begin
  Result := '';
  LBytes := TEncoding.UTF8.GetBytes(AText);
  for B in LBytes do
    if (B in [Ord('A')..Ord('Z'), Ord('a')..Ord('z'), Ord('0')..Ord('9'), Ord('-'), Ord('_'), Ord('.'), Ord('~')]) then
      Result := Result + Char(B)
    else
      Result := Result + '%' + IntToHex(B, 2);
end;

function SignQuery(const ABucket, APath: string; const AExpiresAt: Int64; const ADownload: string): string;
begin
  Result := 'b=' + UrlEncodeValue(ABucket) + '&p=' + UrlEncodeValue(APath) + '&e=' + IntToStr(AExpiresAt) +
    '&s=' + THashSHA2.GetHMAC(SignPayload(ABucket, APath, AExpiresAt, ADownload), StorageKey);
  if ADownload <> '' then
    Result := Result + '&d=' + UrlEncodeValue(ADownload);
end;

function VerifySigned(const ABucket, APath: string; const AExpiresAt: Int64; const ADownload, ASignature: string): Boolean;
var
  LExpected, LGiven: string;
  I, LDiff: Integer;
begin
  Result := False;
  if (AExpiresAt <= 0) or (AExpiresAt < NowUnix) then
    Exit;
  LExpected := THashSHA2.GetHMAC(SignPayload(ABucket, APath, AExpiresAt, ADownload), StorageKey);
  LGiven := LowerCase(ASignature);
  if Length(LGiven) <> Length(LExpected) then
    Exit;
  { comparacao em tempo constante }
  LDiff := 0;
  for I := 1 to Length(LExpected) do
    LDiff := LDiff or (Ord(LExpected[I]) xor Ord(LGiven[I]));
  Result := LDiff = 0;
end;

function CleanDownloadName(const AName: string): string;
var
  C: Char;
begin
  Result := '';
  for C in Trim(AName) do
    if (Ord(C) >= 32) and not CharInSet(C, ['"', '\', '/', #127]) then
      Result := Result + C
    else
      Result := Result + '_';
  if Length(Result) > 200 then
    Result := Copy(Result, 1, 200);
end;

initialization
  Randomize;

end.
