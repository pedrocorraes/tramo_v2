unit AdminEmailU;

// Modelos dos e-mails de cobranca: o texto que o cliente recebe. Cada tipo de e-mail (email_outbox.kind) tem UM modelo em
// email_templates, editavel no painel: assunto e HTML com marcadores {{nome}} e blocos {{#if nome}}...{{/if}} (o bloco so
// aparece se a variavel tiver valor; um bloco nao entra dentro do outro). As variaveis de cada tipo (de onde vem o valor e
// como formatar: texto, dinheiro, data) ficam na propria linha do modelo. Todo valor entra no HTML ja escapado.

interface

uses
  System.JSON;

{ Monta o assunto e o HTML de um e-mail. ASample = usa os dados de exemplo do modelo (previa); senao AData e o cliente
  ACustomerId. ASubjectOverride / AHtmlOverride (nao vazios) trocam o que esta salvo: a previa do que ainda se edita.
  Devolve False se nao existe modelo desse tipo. }
function RenderEmail(const AKind: string; const AData: TJSONObject; const ACustomerId: Int64; const ASample: Boolean;
  const ASubjectOverride, AHtmlOverride: string; out ASubject, AHtml: string): Boolean;

{ Confere o que se vai salvar: assunto e corpo preenchidos, so marcadores que existem neste tipo, blocos fechados, nada que
  execute (script, iframe, onclick...). Levanta EAdminHttp 422 VAL-EMAIL. 404 EMAIL-TEMPLATE-NOT-FOUND se o tipo nao existe. }
procedure ValidateEmailTemplate(const AKind, ASubject, AHtml: string);

implementation

uses
  System.SysUtils,
  System.StrUtils,
  System.Classes,
  System.RegularExpressions,
  System.Generics.Collections,
  Fwk.Database,
  AdminDbU,
  AdminGlobalsU,
  AdminUtilU;

const
  MAX_SUBJECT = 200;
  MAX_HTML = 100000;

type
  TEmailContext = record
    Office, Owner, Company, Support, Phone: string;
  end;

function EscHtml(const AText: string): string;
begin
  Result := StringReplace(AText, '&', '&amp;', [rfReplaceAll]);
  Result := StringReplace(Result, '<', '&lt;', [rfReplaceAll]);
  Result := StringReplace(Result, '>', '&gt;', [rfReplaceAll]);
  Result := StringReplace(Result, '"', '&quot;', [rfReplaceAll]);
  Result := StringReplace(Result, '''', '&#39;', [rfReplaceAll]);
end;

function MoneyText(const ACents: Int64): string;
var
  LAbs: Int64;
  LInt: string;
  I, LCount: Integer;
begin
  LAbs := Abs(ACents);
  LInt := IntToStr(LAbs div 100);
  Result := '';
  LCount := 0;
  for I := Length(LInt) downto 1 do
  begin
    if (LCount > 0) and (LCount mod 3 = 0) then
      Result := '.' + Result;
    Result := LInt[I] + Result;
    Inc(LCount);
  end;
  Result := 'R$ ' + Result + ',' + Format('%.2d', [LAbs mod 100]);
  if ACents < 0 then
    Result := '-' + Result;
end;

{ AAAA-MM-DD (ou data e hora ISO) -> DD/MM/AAAA; o que nao for data fica como veio. }
function DateText(const AText: string): string;
begin
  if (Length(AText) >= 10) and (AText[5] = '-') and (AText[8] = '-') then
    Result := Copy(AText, 9, 2) + '/' + Copy(AText, 6, 2) + '/' + Copy(AText, 1, 4)
  else
    Result := AText;
end;

{ O valor de um caminho do JSON dos dados (checkout.url), como texto. }
function SourceText(const AData: TJSONObject; const ASource: string): string;
var
  LParts: TArray<string>;
  LPart: string;
  LCur: TJSONValue;
begin
  Result := '';
  if AData = nil then
    Exit;
  LCur := AData;
  LParts := ASource.Split(['.']);
  for LPart in LParts do
  begin
    if LCur is TJSONObject then
      LCur := TJSONObject(LCur).GetValue(LPart)
    else
    begin
      LCur := nil;
      Break;
    end;
  end;
  if LCur is TJSONString then
    Result := TJSONString(LCur).Value
  else if LCur is TJSONNumber then
    Result := TJSONNumber(LCur).ToString
  else if LCur is TJSONBool then
    Result := LowerCase(BoolToStr(TJSONBool(LCur).AsBoolean, True));
end;

procedure LoadContext(const ACustomerId: Int64; const ASample: Boolean; out ACtx: TEmailContext);
var
  LRow: TFwkRow;
begin
  ACtx.Office := '';
  ACtx.Owner := '';
  ACtx.Company := '';
  ACtx.Support := '';
  ACtx.Phone := '';
  if ASample then
  begin
    ACtx.Office := 'Est' + #$00FA + 'dio Exemplo Arquitetura';
    ACtx.Owner := 'Maria Souza';
  end
  else if ACustomerId > 0 then
  begin
    if GDb.QueryOne('SELECT name, owner_name FROM customers WHERE id = CAST(:c AS bigint)', [PNum('c', ACustomerId)], LRow) then
      try
        ACtx.Office := VarText(LRow['name']);
        ACtx.Owner := VarText(LRow['owner_name']);
      finally
        LRow.Free;
      end;
  end;
  if GDb.QueryOne('SELECT COALESCE(NULLIF(btrim(trade_name), ''''), NULLIF(btrim(legal_name), ''''), '''') AS company, ' +
    'btrim(email_support) AS support, btrim(phone) AS phone FROM company WHERE id = 1', nil, LRow) then
    try
      ACtx.Company := VarText(LRow['company']);
      ACtx.Support := VarText(LRow['support']);
      ACtx.Phone := VarText(LRow['phone']);
    finally
      LRow.Free;
    end;
  if ACtx.Company = '' then
    ACtx.Company := 'Tramo';
  if ASample then
  begin
    if ACtx.Support = '' then
      ACtx.Support := 'suporte@exemplo.com.br';
    if ACtx.Phone = '' then
      ACtx.Phone := '(11) 4000-0000';
  end;
end;

function ContextValue(const ACtx: TEmailContext; const ASource: string): string;
begin
  if ASource = '@escritorio' then
    Result := ACtx.Office
  else if ASource = '@responsavel' then
    Result := ACtx.Owner
  else if ASource = '@empresa' then
    Result := ACtx.Company
  else if ASource = '@email_suporte' then
    Result := ACtx.Support
  else if ASource = '@telefone' then
    Result := ACtx.Phone
  else
    Result := '';
end;

{ As variaveis do tipo: nome -> texto pronto (formatado, ainda sem escapar). }
function BuildVars(const ADefs: TJSONArray; const AData: TJSONObject; const ACtx: TEmailContext): TDictionary<string, string>;
var
  LItem: TJSONValue;
  LDef: TJSONObject;
  LName, LSource, LFormat, LRaw: string;
  LMap, LMapped: TJSONValue;
  LCents: Int64;
begin
  Result := TDictionary<string, string>.Create;
  if ADefs = nil then
    Exit;
  for LItem in ADefs do
  begin
    if not (LItem is TJSONObject) then
      Continue;
    LDef := TJSONObject(LItem);
    LName := JStr(LDef, 'name');
    LSource := JStr(LDef, 'source');
    LFormat := JStr(LDef, 'format', 'text');
    if (LName = '') or (LSource = '') then
      Continue;
    if LSource[1] = '@' then
      LRaw := ContextValue(ACtx, LSource)
    else
      LRaw := SourceText(AData, LSource);
    LMap := JVal(LDef, 'map');
    if (LMap is TJSONObject) and (LRaw <> '') then
    begin
      LMapped := TJSONObject(LMap).GetValue(LRaw);
      if LMapped = nil then
        LMapped := TJSONObject(LMap).GetValue('_');
      if LMapped is TJSONString then
        LRaw := TJSONString(LMapped).Value;
    end
    else if (LMap is TJSONObject) and (LRaw = '') then
    begin
      LMapped := TJSONObject(LMap).GetValue('_');
      if LMapped is TJSONString then
        LRaw := TJSONString(LMapped).Value;
    end;
    if (LFormat = 'money') and (LRaw <> '') then
    begin
      LCents := StrToInt64Def(LRaw, 0);
      if (LCents = 0) and (JVal(LDef, 'empty_if_zero') is TJSONBool) and TJSONBool(JVal(LDef, 'empty_if_zero')).AsBoolean then
        LRaw := ''
      else
        LRaw := MoneyText(LCents);
    end
    else if (LFormat = 'date') and (LRaw <> '') then
      LRaw := DateText(LRaw);
    Result.AddOrSetValue(LName, LRaw);
  end;
end;

function ApplyTemplate(const AText: string; const AVars: TDictionary<string, string>; const AEscape: Boolean): string;
var
  LText, LName, LInner, LValue: string;
  LOpen, LClose, LEnd: Integer;
  LOut: TStringBuilder;
begin
  // 1) blocos com if (o texto de dentro so fica se a variavel tem valor)
  LText := AText;
  while True do
  begin
    LOpen := Pos('{{#if ', LText);
    if LOpen = 0 then
      Break;
    LClose := PosEx('}}', LText, LOpen);
    if LClose = 0 then
      Break;
    LEnd := PosEx('{{/if}}', LText, LClose);
    if LEnd = 0 then
      Break;
    LName := Trim(Copy(LText, LOpen + 6, LClose - LOpen - 6));
    LInner := Copy(LText, LClose + 2, LEnd - LClose - 2);
    if not (AVars.TryGetValue(LName, LValue) and (LValue <> '')) then
      LInner := '';
    LText := Copy(LText, 1, LOpen - 1) + LInner + Copy(LText, LEnd + 7, MaxInt);
  end;
  // 2) marcadores com o nome da variavel
  LOut := TStringBuilder.Create;
  try
    while True do
    begin
      LOpen := Pos('{{', LText);
      if LOpen = 0 then
      begin
        LOut.Append(LText);
        Break;
      end;
      LClose := PosEx('}}', LText, LOpen);
      if LClose = 0 then
      begin
        LOut.Append(LText);
        Break;
      end;
      LOut.Append(Copy(LText, 1, LOpen - 1));
      LName := Trim(Copy(LText, LOpen + 2, LClose - LOpen - 2));
      if AVars.TryGetValue(LName, LValue) then
      begin
        if AEscape then
          LOut.Append(EscHtml(LValue))
        else
          LOut.Append(LValue);
      end;
      LText := Copy(LText, LClose + 2, MaxInt);
    end;
    Result := LOut.ToString;
  finally
    LOut.Free;
  end;
end;

{ A linha do modelo: assunto e corpo salvos, as definicoes das variaveis e os dados de exemplo. Quem chama libera os JSON. }
function LoadTemplate(const AKind: string; out ASubject, AHtml: string; out ADefs: TJSONArray; out ASampleData: TJSONObject): Boolean;
var
  LRow: TFwkRow;
  LValue: TJSONValue;
begin
  Result := False;
  ADefs := nil;
  ASampleData := nil;
  ASubject := '';
  AHtml := '';
  if not GDb.QueryOne('SELECT subject, html, CAST(variables AS text) AS variables, CAST(sample AS text) AS sample ' +
    'FROM email_templates WHERE kind = :k', [PTxt('k', AKind)], LRow) then
    Exit;
  try
    ASubject := VarText(LRow['subject']);
    AHtml := VarText(LRow['html']);
    LValue := TJSONObject.ParseJSONValue(VarText(LRow['variables']));
    if LValue is TJSONArray then
      ADefs := TJSONArray(LValue)
    else
      LValue.Free;
    LValue := TJSONObject.ParseJSONValue(VarText(LRow['sample']));
    if LValue is TJSONObject then
      ASampleData := TJSONObject(LValue)
    else
      LValue.Free;
  finally
    LRow.Free;
  end;
  Result := True;
end;

function RenderEmail(const AKind: string; const AData: TJSONObject; const ACustomerId: Int64; const ASample: Boolean;
  const ASubjectOverride, AHtmlOverride: string; out ASubject, AHtml: string): Boolean;
var
  LSubjectT, LHtmlT: string;
  LDefs: TJSONArray;
  LSampleData: TJSONObject;
  LCtx: TEmailContext;
  LVars: TDictionary<string, string>;
begin
  ASubject := '';
  AHtml := '';
  Result := LoadTemplate(AKind, LSubjectT, LHtmlT, LDefs, LSampleData);
  if not Result then
    Exit;
  try
    if ASubjectOverride <> '' then
      LSubjectT := ASubjectOverride;
    if AHtmlOverride <> '' then
      LHtmlT := AHtmlOverride;
    LoadContext(ACustomerId, ASample, LCtx);
    if ASample then
      LVars := BuildVars(LDefs, LSampleData, LCtx)
    else
      LVars := BuildVars(LDefs, AData, LCtx);
    try
      ASubject := ApplyTemplate(LSubjectT, LVars, False);
      ASubject := Trim(StringReplace(StringReplace(ASubject, #13, ' ', [rfReplaceAll]), #10, ' ', [rfReplaceAll]));
      AHtml := ApplyTemplate(LHtmlT, LVars, True);
    finally
      LVars.Free;
    end;
  finally
    LDefs.Free;
    LSampleData.Free;
  end;
end;

procedure ValidateEmailTemplate(const AKind, ASubject, AHtml: string);
var
  LSubjectT, LHtmlT, LName, LToken, LList: string;
  LDefs: TJSONArray;
  LSampleData: TJSONObject;
  LKnown: TDictionary<string, Boolean>;
  LItem: TJSONValue;
  LUnknown: TStringList;
  LOpen, LClose, LDepth, LRound: Integer;
  LText, LKnownList: string;

  procedure Fail(const AMessage: string);
  begin
    raise EAdminHttp.Create(422, 'VAL-EMAIL', AMessage);
  end;

  procedure Check(const AName: string);
  begin
    if (AName <> '') and not LKnown.ContainsKey(AName) and (LUnknown.IndexOf(AName) < 0) then
      LUnknown.Add(AName);
  end;

begin
  if not LoadTemplate(AKind, LSubjectT, LHtmlT, LDefs, LSampleData) then
    raise EAdminHttp.Create(404, 'EMAIL-TEMPLATE-NOT-FOUND', Pt('Esse tipo de e-mail n'#$00E3'o existe.'));
  LUnknown := TStringList.Create;
  LKnown := TDictionary<string, Boolean>.Create;
  try
    LKnownList := '';
    if LDefs <> nil then
      for LItem in LDefs do
        if LItem is TJSONObject then
        begin
          LName := JStr(TJSONObject(LItem), 'name');
          if LName <> '' then
          begin
            LKnown.AddOrSetValue(LName, True);
            if LKnownList <> '' then
              LKnownList := LKnownList + ', ';
            LKnownList := LKnownList + LName;
          end;
        end;
    if Trim(ASubject) = '' then
      Fail(Pt('O assunto n'#$00E3'o pode ficar vazio.'));
    if Length(ASubject) > MAX_SUBJECT then
      Fail(Format(Pt('O assunto aceita no m'#$00E1'ximo %d caracteres.'), [MAX_SUBJECT]));
    if (Pos(#13, ASubject) > 0) or (Pos(#10, ASubject) > 0) then
      Fail(Pt('O assunto tem que ser uma linha s'#$00F3'.'));
    if Trim(AHtml) = '' then
      Fail(Pt('O corpo do e-mail n'#$00E3'o pode ficar vazio.'));
    if Length(AHtml) > MAX_HTML then
      Fail(Format(Pt('O corpo aceita no m'#$00E1'ximo %d caracteres.'), [MAX_HTML]));
    if TRegEx.IsMatch(AHtml, '<\s*(script|iframe|object|embed|link|form|base)\b', [roIgnoreCase]) or
      TRegEx.IsMatch(AHtml, '<\s*meta\s+[^>]*http-equiv', [roIgnoreCase]) then
      Fail(Pt('O corpo n'#$00E3'o pode ter script, iframe, formul'#$00E1'rio nem outros elementos que executam ou carregam c'#$00F3'digo.'));
    if TRegEx.IsMatch(AHtml, '[\s"''/]on[a-z]+\s*=', [roIgnoreCase]) or TRegEx.IsMatch(AHtml, 'javascript\s*:', [roIgnoreCase]) then
      Fail(Pt('O corpo n'#$00E3'o pode ter eventos (onclick e parecidos) nem links javascript:.'));

    { marcadores do assunto e do corpo }
    for LRound := 0 to 1 do
    begin
      if LRound = 0 then
        LText := ASubject
      else
        LText := AHtml;
      LDepth := 0;
      LOpen := Pos('{{', LText);
      while LOpen > 0 do
      begin
        LClose := PosEx('}}', LText, LOpen);
        if LClose = 0 then
          Fail(Pt('H'#$00E1' um "{{" sem o "}}" que fecha.'));
        LToken := Trim(Copy(LText, LOpen + 2, LClose - LOpen - 2));
        if LToken = '/if' then
        begin
          Dec(LDepth);
          if LDepth < 0 then
            Fail(Pt('H'#$00E1' um {{/if}} sem o {{#if ...}} correspondente.'));
        end
        else if StartsText('#if ', LToken) then
        begin
          Inc(LDepth);
          if LDepth > 1 then
            Fail(Pt('Um bloco {{#if}} n'#$00E3'o pode ficar dentro de outro.'));
          Check(Trim(Copy(LToken, 5, MaxInt)));
          if Trim(Copy(LToken, 5, MaxInt)) = '' then
            Fail(Pt('{{#if}} precisa do nome de uma vari'#$00E1'vel.'));
        end
        else if not TRegEx.IsMatch(LToken, '^[a-z][a-z0-9_]*$') then
          Fail(Format(Pt('Marcador inv'#$00E1'lido: {{%s}}. Use s'#$00F3' o nome da vari'#$00E1'vel, como {{valor}}.'), [Copy(LToken, 1, 40)]))
        else
          Check(LToken);
        LOpen := PosEx('{{', LText, LClose + 2);
      end;
      if LDepth <> 0 then
        Fail(Pt('H'#$00E1' um {{#if ...}} sem o {{/if}} que fecha.'));
    end;
    if LUnknown.Count > 0 then
    begin
      LList := '';
      for LName in LUnknown do
      begin
        if LList <> '' then
          LList := LList + ', ';
        LList := LList + '{{' + LName + '}}';
      end;
      Fail(Format(Pt('Vari'#$00E1'vel desconhecida neste e-mail: %s. As que valem aqui: %s.'), [LList, LKnownList]));
    end;
  finally
    LKnown.Free;
    LUnknown.Free;
    LDefs.Free;
    LSampleData.Free;
  end;
end;

end.
