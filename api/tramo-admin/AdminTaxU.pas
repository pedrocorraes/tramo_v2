unit AdminTaxU;

// Acompanhamento da nota fiscal depois de criada no Bling (migration 024). O Bling nao avisa quando alguem envia ou cancela
// uma nota por la: o sistema precisa perguntar. Quem cria a nota e a etapa tax_invoices do agendador.

interface

{ Le a nota no Bling e atualiza aqui numero, links, envio a prefeitura e cancelamento. EProviderError se o Bling falhar.
  False = o Bling nao conhece mais a nota. }
function RefreshTaxNote(const ATaxId: Int64; const ANow: TDateTime): Boolean;

{ Uma vez por dia: confere as notas criadas que ainda nao foram a prefeitura ou estao sem numero. }
function StepCheckNotes(const ANow: TDateTime): Integer;

implementation

uses
  System.SysUtils,
  Fwk.Database,
  AdminClockU,
  AdminDbU,
  AdminGlobalsU,
  AdminIntegrationsU,
  AdminProviderU,
  AdminUtilU;

function RefreshTaxNote(const ATaxId: Int64; const ANow: TDateTime): Boolean;
var
  LExternal: string;
  LNote: TTaxNote;
begin
  LExternal := QueryScalar('SELECT external_id AS v FROM tax_invoices WHERE id = CAST(:i AS bigint)', [PNum('i', ATaxId)]);
  if LExternal = '' then
    Exit(False);
  { nota do tempo da simulacao, com o Bling de verdade ja ligado: nem pergunta }
  Result := not (IntegrationIsReal('nfse') and LExternal.StartsWith('SIM-')) and TaxGateway.ReadNote(LExternal, LNote);
  if not Result then
  begin
    GDb.Execute('UPDATE tax_invoices SET checked_at = CAST(:n AS timestamptz), last_error = :e WHERE id = CAST(:i AS bigint)',
      [PTxt('n', IsoUtcMs(ANow)), PTxt('e', Pt('O Bling n\u00E3o encontrou esta nota.')), PNum('i', ATaxId)]);
    Exit;
  end;
  { so avanca: "pendente" no Bling nao desfaz um envio ja feito por aqui (a prefeitura pode demorar) }
  GDb.Execute('UPDATE tax_invoices SET checked_at = CAST(:n AS timestamptz), last_error = '''', ' +
    'number = COALESCE(NULLIF(:nu, ''''), number), series = COALESCE(NULLIF(:se, ''''), series), ' +
    'pdf_url = COALESCE(NULLIF(:p, ''''), pdf_url), xml_url = COALESCE(NULLIF(:x, ''''), xml_url), ' +
    'city_sent_at = CASE WHEN :s1 = ''sent'' AND NOT sent_to_city THEN CAST(:n2 AS timestamptz) ELSE city_sent_at END, ' +
    'sent_to_city = sent_to_city OR :s2 = ''sent'', ' +
    'status = CASE WHEN :s3 = ''canceled'' THEN ''canceled'' ELSE status END WHERE id = CAST(:i AS bigint) AND status IN (''issued'', ''review'')',
    [PTxt('n', IsoUtcMs(ANow)), PTxt('nu', LNote.Number), PTxt('se', LNote.Series), PTxt('p', LNote.PdfUrl), PTxt('x', LNote.XmlUrl),
     PTxt('s1', LNote.State), PTxt('n2', IsoUtcMs(ANow)), PTxt('s2', LNote.State), PTxt('s3', LNote.State), PNum('i', ATaxId)]);
end;

function StepCheckNotes(const ANow: TDateTime): Integer;
var
  LRows: TFwkRowSet;
  LRow: TFwkRow;
  LToday: string;
begin
  Result := 0;
  LToday := FormatIsoDate(UtcToBrtDate(ANow));
  if QueryScalar('SELECT value AS v FROM scheduler_state WHERE key = ''tax_check_last''', []) = LToday then
    Exit;
  LRows := GDb.Query('SELECT id FROM tax_invoices WHERE status = ''issued'' AND external_id <> '''' AND (NOT sent_to_city OR number = '''') ' +
    'ORDER BY checked_at NULLS FIRST, id LIMIT 100', []);
  try
    for LRow in LRows do
      try
        if RefreshTaxNote(Int64(LRow['id']), ANow) then
          Inc(Result);
      except
        { o Bling falhou: as que faltam ficam para amanha (ou para o botao Conferir no Bling) }
        on E: EProviderError do
          Break;
      end;
  finally
    LRows.Free;
  end;
  GDb.Execute('INSERT INTO scheduler_state (key, value, updated_at) VALUES (''tax_check_last'', :v, now()) ' +
    'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()', [PTxt('v', LToday)]);
end;

end.
