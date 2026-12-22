unit TramoDeployUtilU;

{ Utilidades do app de deploy. Fonte ASCII (regra do projeto): texto com acento vai como escape barra-u-4-hexa e
  passa por Tx(), que decodifica em tempo de execucao. Depois de editar com acento, rode:
    node ..\..\api\tramo-api\tools\ascii-fonte.cjs .   }

interface

uses
  System.SysUtils, System.Classes;

{ Decodifica as sequencias barra-u-XXXX de um texto do fonte. }
function Tx(const AText: string): string;

{ Segredo aleatorio (letras e digitos) gerado pelo RNG do Windows. }
function SegredoAleatorio(const ATamanho: Integer): string;

{ Valida campos que viram parte de comandos remotos (nada de espaco, aspas, ; | & $ ...). }
function NomeSeguro(const AValor, APermitidos: string): Boolean;
function PastaRemotaValida(const AValor: string): Boolean;
function DominioValido(const AValor: string): Boolean;
function UsuarioValido(const AValor: string): Boolean;
function VersaoValida(const AValor: string): Boolean;
function EmailValido(const AValor: string): Boolean;
function HostKeyValida(const AValor: string): Boolean;
function EhIPv4(const AValor: string): Boolean;

{ Argumento para a linha de comando do Windows (regras do CommandLineToArgvW). }
function ArgWin(const AValor: string): string;

{ Grava texto em UTF-8 sem BOM e com fim de linha LF (scripts que vao para o Linux). }
procedure GravarLF(const ACaminho, ATexto: string);

{ Sobrescreve com zeros e apaga (arquivos com senha ou segredo). }
procedure ApagarSeguro(const ACaminho: string);

{ Zera o conteudo de uma string na memoria (melhor esforco). }
procedure ZerarTexto(var AText: string);

implementation

uses
  Winapi.Windows, System.IOUtils;

function RtlGenRandom(RandomBuffer: Pointer; RandomBufferLength: ULONG): BOOLEAN; stdcall;
  external 'advapi32.dll' name 'SystemFunction036';

function Tx(const AText: string): string;
var
  I, LCode: Integer;
  SB: TStringBuilder;
begin
  SB := TStringBuilder.Create(Length(AText));
  try
    I := 1;
    while I <= Length(AText) do
    begin
      if (AText[I] = '\') and (I + 5 <= Length(AText)) and (AText[I + 1] = 'u')
        and TryStrToInt('$' + Copy(AText, I + 2, 4), LCode) then
      begin
        SB.Append(Char(LCode));
        Inc(I, 6);
      end
      else
      begin
        SB.Append(AText[I]);
        Inc(I);
      end;
    end;
    Result := SB.ToString;
  finally
    SB.Free;
  end;
end;

function SegredoAleatorio(const ATamanho: Integer): string;
const
  ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
var
  LBytes: TBytes;
  I: Integer;
begin
  SetLength(Result, ATamanho);
  I := 1;
  SetLength(LBytes, 64);
  while I <= ATamanho do
  begin
    if not RtlGenRandom(@LBytes[0], Length(LBytes)) then
      raise Exception.Create('RNG do Windows falhou');
    for var B in LBytes do
      { 248 = 62 * 4: descarta o resto para nao enviesar }
      if (B < 248) and (I <= ATamanho) then
      begin
        Result[I] := ALFABETO[(B mod 62) + 1];
        Inc(I);
      end;
  end;
  FillChar(LBytes[0], Length(LBytes), 0);
end;

function NomeSeguro(const AValor, APermitidos: string): Boolean;
begin
  Result := AValor <> '';
  for var C in AValor do
    if not (CharInSet(C, ['A'..'Z', 'a'..'z', '0'..'9']) or (Pos(C, APermitidos) > 0)) then
      Exit(False);
end;

function PastaRemotaValida(const AValor: string): Boolean;
begin
  Result := (Length(AValor) > 1) and (AValor[1] = '/') and NomeSeguro(AValor, '/_.-')
    and (Pos('..', AValor) = 0) and (AValor[Length(AValor)] <> '/');
end;

function DominioValido(const AValor: string): Boolean;
begin
  Result := NomeSeguro(AValor, '.-') and (Pos('.', AValor) > 1);
end;

function UsuarioValido(const AValor: string): Boolean;
begin
  Result := NomeSeguro(AValor, '_-.') and CharInSet(AValor[1], ['a'..'z', 'A'..'Z', '_']);
end;

function VersaoValida(const AValor: string): Boolean;
begin
  Result := NomeSeguro(AValor, '._-') and (Length(AValor) <= 64);
end;

function EmailValido(const AValor: string): Boolean;
var
  P: Integer;
begin
  P := Pos('@', AValor);
  Result := (P > 1) and NomeSeguro(AValor, '@._+-') and DominioValido(Copy(AValor, P + 1, MaxInt));
end;

function HostKeyValida(const AValor: string): Boolean;
begin
  Result := AValor.StartsWith('SHA256:') and (Length(AValor) > 20) and NomeSeguro(Copy(AValor, 8, MaxInt), '+/=');
end;

function EhIPv4(const AValor: string): Boolean;
var
  Partes: TArray<string>;
  N: Integer;
begin
  Partes := AValor.Split(['.']);
  Result := Length(Partes) = 4;
  if Result then
    for var P in Partes do
      if (P = '') or (Length(P) > 3) or not NomeSeguro(P, '') or not TryStrToInt(P, N) or (N > 255) then
        Exit(False);
end;

function ArgWin(const AValor: string): string;
var
  NBarras: Integer;
  SB: TStringBuilder;
begin
  if (AValor <> '') and (AValor.IndexOfAny([' ', #9, '"']) < 0) then
    Exit(AValor);
  SB := TStringBuilder.Create;
  try
    SB.Append('"');
    NBarras := 0;
    for var C in AValor do
    begin
      if C = '\' then
        Inc(NBarras)
      else if C = '"' then
      begin
        SB.Append('\', NBarras * 2 + 1);
        NBarras := 0;
      end
      else
      begin
        if NBarras > 0 then SB.Append('\', NBarras);
        NBarras := 0;
      end;
      if C <> '\' then SB.Append(C);
    end;
    if NBarras > 0 then SB.Append('\', NBarras * 2);
    SB.Append('"');
    Result := SB.ToString;
  finally
    SB.Free;
  end;
end;

procedure GravarLF(const ACaminho, ATexto: string);
begin
  TFile.WriteAllText(ACaminho, ATexto.Replace(#13#10, #10), TUTF8Encoding.Create(False));
end;

procedure ApagarSeguro(const ACaminho: string);
var
  LStream: TFileStream;
  LZeros: TBytes;
begin
  if not TFile.Exists(ACaminho) then Exit;
  try
    LStream := TFileStream.Create(ACaminho, fmOpenWrite or fmShareExclusive);
    try
      SetLength(LZeros, LStream.Size);
      if Length(LZeros) > 0 then LStream.WriteBuffer(LZeros[0], Length(LZeros));
    finally
      LStream.Free;
    end;
  except
    { segue para apagar mesmo assim }
  end;
  TFile.Delete(ACaminho);
end;

procedure ZerarTexto(var AText: string);
begin
  if AText <> '' then
  begin
    UniqueString(AText);
    FillChar(PChar(AText)^, Length(AText) * SizeOf(Char), 0);
  end;
  AText := '';
end;

end.
