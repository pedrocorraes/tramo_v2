import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { CheckCircle2, Pencil, PlugZap, Plus, Save, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import {
  ApiError,
  createBackupDestination,
  deleteBackupDestination,
  getBackup,
  getBackupRequest,
  putBackupRules,
  runBackupItem,
  testBackupDestination,
  updateBackupDestination,
  type DestinoDoBackup,
  type ExecucaoDoBackup,
  type Frequencia,
  type PaginaDoBackup,
  type RegraDoBackup,
  type CertificadoDoDestino,
  type SituacaoDoTipo,
  type TipoDeDado,
  type TipoDeDestino,
} from '../lib/api';
import { avisos, FREQUENCIAS, TIPOS } from '../lib/backup';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Aba, Abas, useAbas } from '../components/Abas';
import { ArquivosDosClientes } from '../components/ArquivosDosClientes';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { Interruptor } from '../components/Interruptor';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { ListaEmPaginas } from '../components/Paginas';

const TIPOS_DE_DESTINO: Record<TipoDeDestino, { nome: string; texto: string }> = {
  sftp: { nome: 'SFTP (pelo acesso SSH)', texto: 'Porta 22; na Hostinger, 65002. O usuário e a senha são os do acesso SSH. Se o seu acesso é de FTP, na porta 21, escolha FTP com TLS.' },
  ftps: { nome: 'FTP com TLS (FTPS)', texto: 'Porta 21, com o mesmo endereço, usuário e senha do FileZilla. Se o servidor tiver certificado próprio, a tela o mostra para você confirmar.' },
  b2: { nome: 'Backblaze B2', texto: 'Crie no Backblaze um bucket privado e uma Application Key só para ele.' },
};

const tamanho = (bytes: number) => {
  if (!bytes) return '—';
  const mb = bytes / 1048576;
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : mb < 1024 ? `${mb.toFixed(1).replace('.', ',')} MB` : `${(mb / 1024).toFixed(2).replace('.', ',')} GB`;
};

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId && e.status >= 500 ? `${base} (código ${e.requestId})` : base;
};

function Campo({ rotulo, ajuda, ...extra }: { rotulo: string; ajuda?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="rotulo block">{rotulo}</span>
      <input className="campo mt-2 w-full" autoComplete="off" {...extra} />
      {ajuda && <span className="mt-1 block text-sm text-paper-500">{ajuda}</span>}
    </label>
  );
}

/* ------------------------------------------------------------------ regras por tipo */

const soRegra = (i: SituacaoDoTipo): RegraDoBackup => ({
  item: i.item,
  enabled: i.enabled,
  destination_id: i.destination_id,
  frequency: i.frequency,
  keep_local_days: i.keep_local_days,
  keep_remote_days: i.keep_remote_days,
});

const andando = (i: SituacaoDoTipo) => i.request?.status === 'pending' || i.request?.status === 'running';

/** "Fazer agora" de um tipo, com o andamento. Vale a regra gravada, por isso espera as mudanças da tela serem gravadas. */
function FazerAgora({ i, mudou, pronto, aoMudar }: { i: SituacaoDoTipo; mudou: boolean; pronto: boolean; aoMudar: (n: PaginaDoBackup) => void }) {
  const [pedindo, setPedindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const q = i.request;
  const ocupado = pedindo || andando(i);

  async function pedir() {
    setPedindo(true);
    setErro(null);
    try {
      aoMudar(await runBackupItem(i.item));
    } catch (e) {
      setErro(mensagem(e, 'Não consegui pedir a cópia.'));
    } finally {
      setPedindo(false);
    }
  }

  let situacao = { tom: 'text-paper-500', texto: '' };
  if (erro) situacao = { tom: 'text-bad', texto: erro };
  else if (q?.status === 'pending') situacao = { tom: 'text-paper-300', texto: 'Aguardando o servidor…' };
  else if (q?.status === 'running') situacao = { tom: 'text-paper-300', texto: 'Copiando agora…' };
  else if (mudou) situacao = { tom: 'text-paper-500', texto: 'Grave as regras para copiar com elas.' };
  else if (q?.status === 'failed') situacao = { tom: 'text-bad', texto: `A cópia pedida falhou. ${q.message}` };
  else if (q?.status === 'ok')
    situacao = { tom: 'text-ok', texto: `Copiado em ${dataHora(q.finished_at ?? q.requested_at)}${i.last_run?.sent ? ' e enviado ao destino' : ', só no servidor'}.` };

  return (
    <>
      <button
        type="button"
        onClick={() => void pedir()}
        disabled={ocupado || mudou || !pronto}
        aria-label={`Fazer agora: ${TIPOS[i.item].nome}`}
        className="botao-discreto justify-center whitespace-nowrap !px-3.5 lg:col-start-6 lg:mt-[21px]"
      >
        <Save aria-hidden className="h-4 w-4" /> {ocupado ? 'Copiando…' : 'Fazer agora'}
      </button>
      <p role="status" className={`text-sm empty:hidden sm:col-span-2 lg:col-span-full lg:text-right ${situacao.tom}`}>
        {situacao.texto}
      </p>
    </>
  );
}

function Regras({ p, aoMudar }: { p: PaginaDoBackup; aoMudar: (n: PaginaDoBackup) => void }) {
  const [regras, setRegras] = useState<RegraDoBackup[]>(() => p.items.map(soRegra));
  const [email, setEmail] = useState(p.alert_email);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const mudar = (item: TipoDeDado, parte: Partial<RegraDoBackup>) => {
    setOk(false);
    setRegras((r) => r.map((x) => (x.item === item ? { ...x, ...parte } : x)));
  };

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      aoMudar(await putBackupRules({ alert_email: email.trim(), items: regras }));
      setOk(true);
    } catch (err) {
      setErro(mensagem(err, 'Não consegui gravar as regras.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={(e) => void salvar(e)}>
      <div className="space-y-3">
        {regras.map((r) => {
          const t = TIPOS[r.item];
          const minimo = FREQUENCIAS[r.frequency].minimo;
          const gravada = p.items.find((x) => x.item === r.item);
          return (
            <fieldset key={r.item} className="cartao grid items-start gap-x-3.5 gap-y-2 px-4 py-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_150px_190px_118px_118px_auto]">
              <legend className="sr-only">{t.nome}</legend>
              <div className="sm:col-span-2 lg:col-span-1">
                <Interruptor marcado={r.enabled} aoMudar={(v) => mudar(r.item, { enabled: v })}>
                  <span className="font-semibold">{t.nome}</span>
                </Interruptor>
                <p className="mt-1 text-sm leading-snug text-paper-500">{t.texto}</p>
              </div>
              {!r.enabled ? (
                <p className="text-sm text-warn sm:col-span-2 lg:col-span-4 lg:self-center">{t.desligado}</p>
              ) : (
                <>
                  <label className="block">
                    <span className="rotulo block">Frequência</span>
                    <select value={r.frequency} onChange={(e) => mudar(r.item, { frequency: e.target.value as Frequencia })} className="campo mt-2 w-full">
                      {Object.entries(FREQUENCIAS).map(([v, f]) => (
                        <option key={v} value={v}>
                          {f.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="rotulo block">Destino</span>
                    <select
                      value={r.destination_id ?? ''}
                      onChange={(e) => mudar(r.item, { destination_id: e.target.value ? Number(e.target.value) : null })}
                      className="campo mt-2 w-full"
                    >
                      <option value="">Só no servidor</option>
                      {p.destinations.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Campo
                    rotulo="No servidor"
                    type="number"
                    min={minimo}
                    max={365}
                    required
                    value={r.keep_local_days || ''}
                    onChange={(e) => mudar(r.item, { keep_local_days: Number(e.target.value) })}
                  />
                  <Campo
                    rotulo="No destino"
                    type="number"
                    min={r.destination_id === null ? 1 : minimo}
                    max={3650}
                    required
                    disabled={r.destination_id === null}
                    value={r.keep_remote_days || ''}
                    onChange={(e) => mudar(r.item, { keep_remote_days: Number(e.target.value) })}
                  />
                </>
              )}
              {gravada && <FazerAgora i={gravada} mudou={JSON.stringify(soRegra(gravada)) !== JSON.stringify(r)} pronto={p.host_ready} aoMudar={aoMudar} />}
            </fieldset>
          );
        })}
      </div>

      <div className="cartao sticky bottom-0 z-10 mt-3 px-4 py-2.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:max-w-sm">
            <Campo
              rotulo="E-mail de aviso de falha"
              type="email"
              value={email}
              onChange={(e) => {
                setOk(false);
                setEmail(e.target.value);
              }}
            />
          </div>
          <button type="submit" disabled={enviando} className="botao-primario">
            {enviando ? 'Gravando…' : 'Gravar regras'}
          </button>
          {ok && (
            <p role="status" className="py-2.5 text-sm text-ok">
              Gravado. Vale a partir do próximo backup.
            </p>
          )}
        </div>
        {erro && (
          <p role="alert" className="mt-3 text-sm text-bad">
            {erro}
          </p>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ destinos */

/** O teste de conexão, com os dados que foram testados. */
/** SFTP e FTP são protocolos diferentes, apesar do nome: cada um tem as suas portas. Devolve o tipo que combina com a porta. */
function tipoDaPorta(tipo: TipoDeDestino, porta: number): TipoDeDestino | null {
  if (tipo === 'sftp' && porta === 21) return 'ftps';
  if (tipo === 'ftps' && (porta === 22 || porta === 65002)) return 'sftp';
  return null;
}

/**
 * O certificado está em nome de outro servidor da internet? É o sinal de endereço digitado errado: confiar nele mandaria o
 * usuário e a senha a quem não devia. O certificado de fábrica (localhost) não diz nada sobre o endereço.
 */
function deOutroServidor(nome: string, host: string): boolean {
  const n = nome.toLowerCase().replace(/^\*\./, '');
  const h = host.toLowerCase();
  if (!n.includes('.') || n.startsWith('localhost')) return false;
  return h !== n && !h.endsWith(`.${n}`);
}

interface Teste {
  dados: string;
  situacao: 'testando' | 'ok' | 'falhou';
  texto: string;
  certificado?: CertificadoDoDestino | null;
}

function FormDestino({ d, aoSalvar, aoOcupar }: { d: DestinoDoBackup | null; aoSalvar: (n: PaginaDoBackup) => void; aoOcupar: (v: boolean) => void }) {
  const [nome, setNome] = useState(d?.name ?? '');
  const [tipo, setTipo] = useState<TipoDeDestino>(d?.type ?? 'sftp');
  const [host, setHost] = useState(d?.host ?? '');
  const [porta, setPorta] = useState(d?.port ? String(d.port) : '');
  const [usuario, setUsuario] = useState(d?.username ?? '');
  const [pasta, setPasta] = useState(d?.folder ?? '');
  const [bucket, setBucket] = useState(d?.bucket ?? '');
  const [keyId, setKeyId] = useState(d?.key_id ?? '');
  const [segredo, setSegredo] = useState('');
  // o certificado confirmado vale para um servidor: mudou o tipo, o endereço ou a porta, confirma-se de novo
  const [certificado, setCertificado] = useState(d?.cert_pin ?? '');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [teste, setTeste] = useState<Teste | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const vivo = useRef<AbortController | null>(null);
  const guardado = d !== null && d.type === tipo;
  const outroTipo = tipoDaPorta(tipo, Number(porta));

  useEffect(() => () => vivo.current?.abort(), []);

  const corpo = {
    name: nome.trim(),
    type: tipo,
    host: host.trim(),
    port: Number(porta) || 0,
    username: usuario.trim(),
    folder: pasta.trim(),
    bucket: bucket.trim(),
    key_id: keyId.trim(),
    cert_pin: certificado,
    secret: segredo,
  };
  // o que o teste prova: tudo, menos o nome. Mudou qualquer um destes, o teste não vale mais.
  const dados = JSON.stringify({ ...corpo, name: '' });
  const igualAoGravado =
    d !== null && segredo === '' && d.type === tipo && d.host === corpo.host && d.port === corpo.port && d.username === corpo.username && d.folder === corpo.folder && d.bucket === corpo.bucket && d.key_id === corpo.key_id && d.cert_pin === certificado;
  const vale = teste !== null && teste.dados === dados;
  const podeGravar = igualAoGravado || (vale && teste.situacao === 'ok');
  const testando = teste?.situacao === 'testando';
  const achado = vale && teste.situacao === 'falhou' ? teste.certificado : null;
  const estranho = achado ? deOutroServidor(achado.name, corpo.host) : false;

  function mudarServidor(mudar: () => void) {
    mudar();
    setCertificado('');
  }

  async function testar(confirmado = certificado) {
    if (!form.current?.reportValidity()) return;
    const enviado = { ...corpo, cert_pin: confirmado };
    const dados = JSON.stringify({ ...enviado, name: '' });
    setCertificado(confirmado);
    vivo.current?.abort();
    const controle = new AbortController();
    vivo.current = controle;
    const dizer = (situacao: Teste['situacao'], texto: string, achado?: CertificadoDoDestino | null) => {
      if (!controle.signal.aborted) setTeste({ dados, situacao, texto, certificado: achado });
    };
    setErro(null);
    dizer('testando', 'Pedindo ao servidor…');
    try {
      const { id } = await testBackupDestination({ ...enviado, ...(d ? { id: d.id } : {}) });
      // quem desiste é a API (3 minutos sem atender, 5 sem terminar); o limite daqui é só uma garantia
      for (let vez = 0; vez < 240 && !controle.signal.aborted; vez++) {
        await new Promise((r) => setTimeout(r, 1500));
        const q = await getBackupRequest(id, controle.signal);
        if (q.status === 'ok') return dizer('ok', `Conexão certa: ${q.message}.`);
        if (q.status === 'failed') return dizer('falhou', `Não funcionou: ${q.message}`, q.certificate);
        dizer('testando', q.status === 'pending' ? 'Aguardando o servidor…' : 'O servidor está testando o destino. O primeiro teste pode levar um minuto.');
      }
      dizer('falhou', 'O servidor não respondeu. Tente de novo.');
    } catch (err) {
      dizer('falhou', mensagem(err, 'Não consegui testar.'));
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!podeGravar) return;
    setEnviando(true);
    aoOcupar(true);
    setErro(null);
    try {
      aoSalvar(d ? await updateBackupDestination(d.id, corpo) : await createBackupDestination(corpo));
    } catch (err) {
      setErro(mensagem(err, 'Não consegui gravar o destino.'));
    } finally {
      setEnviando(false);
      aoOcupar(false);
    }
  }

  return (
    <form ref={form} onSubmit={(e) => void salvar(e)} className="space-y-4">
      <Campo rotulo="Nome" required maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} ajuda="Como ele aparece na escolha de cada tipo." />
      <label className="block">
        <span className="rotulo block">Tipo</span>
        <select value={tipo} onChange={(e) => mudarServidor(() => setTipo(e.target.value as TipoDeDestino))} className="campo mt-2 w-full">
          {Object.entries(TIPOS_DE_DESTINO).map(([v, t]) => (
            <option key={v} value={v}>
              {t.nome}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-sm text-paper-500">{TIPOS_DE_DESTINO[tipo].texto}</span>
      </label>
      {tipo === 'b2' ? (
        <>
          <Campo rotulo="Bucket" required value={bucket} onChange={(e) => setBucket(e.target.value)} />
          <Campo rotulo="Key ID" required value={keyId} onChange={(e) => setKeyId(e.target.value)} />
          <Campo rotulo="Pasta dentro do bucket" value={pasta} onChange={(e) => setPasta(e.target.value)} ajuda="Opcional." />
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Endereço do servidor" required value={host} onChange={(e) => mudarServidor(() => setHost(e.target.value))} placeholder="só o nome, sem ftp://" />
          <Campo rotulo="Porta" inputMode="numeric" value={porta} onChange={(e) => mudarServidor(() => setPorta(e.target.value))} placeholder={tipo === 'sftp' ? '22' : '21'} />
          <Campo rotulo="Usuário" required value={usuario} onChange={(e) => setUsuario(e.target.value)} />
          <Campo rotulo="Pasta" required value={pasta} onChange={(e) => setPasta(e.target.value)} placeholder="backups-tramo" ajuda="Fora de public_html." />
        </div>
      )}
      {outroTipo && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/40 px-4 py-3 text-sm">
          <span className="text-warn">
            A porta {porta.trim()} é de {outroTipo === 'ftps' ? 'FTP, e não de SFTP' : 'SFTP, e não de FTP'}.
          </span>
          <button type="button" onClick={() => mudarServidor(() => setTipo(outroTipo))} className="botao-discreto !py-2">
            Trocar para {TIPOS_DE_DESTINO[outroTipo].nome}
          </button>
        </div>
      )}
      <Campo
        rotulo={tipo === 'b2' ? 'Application Key' : 'Senha'}
        type="password"
        autoComplete="new-password"
        required={!guardado}
        placeholder={guardado ? 'guardada' : ''}
        value={segredo}
        onChange={(e) => setSegredo(e.target.value)}
        ajuda={guardado ? 'Deixe vazio para manter a que está guardada.' : d ? 'O tipo mudou: digite a senha de novo.' : 'Fica cifrada no banco e não aparece de novo.'}
      />
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div role="status" className="flex min-h-[20px] items-start gap-2 text-sm">
        {teste && !vale && !testando ? (
          <span className="text-warn">Os dados mudaram depois do teste. Teste de novo.</span>
        ) : achado ? (
          <span className="text-warn">Falta confirmar o certificado do servidor.</span>
        ) : teste ? (
          <>
            {teste.situacao === 'ok' && <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ok" />}
            {teste.situacao === 'falhou' && <XCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-bad" />}
            <span className={teste.situacao === 'ok' ? 'text-ok' : teste.situacao === 'falhou' ? 'text-bad' : 'text-paper-300'}>{teste.texto}</span>
          </>
        ) : (
          <span className="text-paper-500">{igualAoGravado ? 'Mudar só o nome não pede teste.' : 'Para gravar, a conexão precisa passar no teste.'}</span>
        )}
      </div>
      {achado && (
        // aparece fora da vista numa tela baixa: a janela rola até ela
        <div ref={(e) => e?.scrollIntoView({ block: 'end' })} className="rounded-lg border border-warn/40 px-4 py-3 text-sm">
          <p className="text-paper-100">
            {certificado ? 'O servidor trocou de certificado. O novo foi' : 'O servidor apresentou um certificado'} emitido para{' '}
            <strong className="font-medium">{achado.name || 'sem nome'}</strong>
            {achado.until && `, válido até ${achado.until.split('-').reverse().join('/')}`}.
          </p>
          {estranho && (
            <p className="mt-2 font-medium text-bad">
              Atenção: esse nome não é {corpo.host}. Confira letra por letra se o endereço está certo. Se estiver errado e você confiar, o usuário e a senha
              vão para o servidor de outra pessoa.
            </p>
          )}
          <p className="num mt-2 break-all text-xs text-paper-300">SHA-256: {achado.sha256}</p>
          <p className="mt-2 text-paper-300">Compare com o que o FileZilla mostra no cadeado. Se for o mesmo, confirme: só ele será aceito.</p>
          <button type="button" onClick={() => void testar(achado.pin)} className="botao-discreto mt-3 !py-2">
            <ShieldCheck aria-hidden className="h-4 w-4" /> {estranho ? 'O endereço está certo: confiar e testar' : 'Confiar neste certificado e testar'}
          </button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => void testar()} disabled={testando || enviando || outroTipo !== null} className="botao-discreto w-full justify-center">
          <PlugZap aria-hidden className="h-4 w-4" /> {testando ? 'Testando…' : 'Testar conexão'}
        </button>
        <button type="submit" disabled={enviando || testando || !podeGravar} className="botao-primario w-full">
          {enviando ? 'Gravando…' : 'Gravar destino'}
        </button>
      </div>
    </form>
  );
}

function Destinos({ p, aoMudar }: { p: PaginaDoBackup; aoMudar: (n: PaginaDoBackup) => void }) {
  // undefined = fechado; null = destino novo
  const [aberto, setAberto] = useState<DestinoDoBackup | null | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const usos = (id: number) => p.items.filter((i) => i.destination_id === id).map((i) => TIPOS[i.item].nome);

  async function apagar(d: DestinoDoBackup) {
    if (!window.confirm(`Apagar o destino "${d.name}"? As cópias que já estão lá continuam lá.`)) return;
    setErro(null);
    try {
      aoMudar(await deleteBackupDestination(d.id));
    } catch (e) {
      setErro(mensagem(e, 'Não consegui apagar o destino.'));
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl">Destinos</h2>
          <p className="mt-1.5 text-paper-300">Cadastre uma vez e escolha, em cada tipo, para onde a cópia vai.</p>
        </div>
        <button type="button" onClick={() => setAberto(null)} className="botao-discreto">
          <Plus aria-hidden className="h-4 w-4" /> Novo destino
        </button>
      </div>
      <div className="mt-4">
        {p.destinations.length === 0 ? (
          <Vazio titulo="Nenhum destino cadastrado">Sem destino, as cópias ficam só no servidor e se perdem junto com ele.</Vazio>
        ) : (
          <ul className="cartao divide-y divide-ink-700">
            {p.destinations.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-paper-50">{d.name}</p>
                  <p className="truncate text-sm text-paper-500">
                    {TIPOS_DE_DESTINO[d.type].nome} · {d.type === 'b2' ? d.bucket : `${d.host}, pasta ${d.folder}`}
                  </p>
                  <p className="text-sm text-paper-500">{usos(d.id).length ? `Usado por: ${usos(d.id).join(', ')}` : 'Nenhum tipo usa'}</p>
                </div>
                <button type="button" onClick={() => setAberto(d)} className="botao-discreto !px-4 !py-2">
                  <Pencil aria-hidden className="h-4 w-4" /> Editar
                </button>
                <button type="button" onClick={() => void apagar(d)} disabled={usos(d.id).length > 0} className="botao-discreto !px-4 !py-2">
                  <Trash2 aria-hidden className="h-4 w-4" /> Apagar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
      <Dialogo aberto={aberto !== undefined} aoFechar={() => setAberto(undefined)} titulo={aberto ? 'Editar destino' : 'Novo destino'} ocupado={ocupado}>
        <FormDestino
          d={aberto ?? null}
          aoOcupar={setOcupado}
          aoSalvar={(n) => {
            aoMudar(n);
            setAberto(undefined);
          }}
        />
      </Dialogo>
    </section>
  );
}

/* ------------------------------------------------------------------ execuções e página */

function Execucao({ r }: { r: ExecucaoDoBackup }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
      <Chip tom={r.status === 'ok' ? 'ok' : 'aviso'}>{r.status === 'ok' ? 'Enviado' : r.status === 'local' ? 'Só no servidor' : 'Falhou'}</Chip>
      <span className="text-paper-100">{r.item ? TIPOS[r.item].nome : 'Backup'}</span>
      <span className="num text-sm text-paper-300">{dataHora(r.started_at)}</span>
      <span className="num text-sm text-paper-500">{tamanho(r.size_bytes)}</span>
      <span className="num min-w-0 truncate text-sm text-paper-500">{r.file_name}</span>
      {r.error && <span className="w-full text-sm text-bad">{r.error}</span>}
    </li>
  );
}

export default function Backups() {
  useTitulo('Armazenamento e backup');
  const { data, error, recarregar } = useAsync(getBackup, 'backup');
  const [salvo, setSalvo] = useState<PaginaDoBackup | null>(null);
  const p = salvo ?? data;

  // enquanto o servidor copia, a página se atualiza sozinha
  const copiando = p?.items.some(andando) ?? false;
  useEffect(() => {
    if (!copiando) return;
    const c = new AbortController();
    const t = setTimeout(() => {
      getBackup(c.signal)
        .then(setSalvo)
        // falha passageira: a cópia nova do objeto agenda a próxima tentativa
        .catch(() => !c.signal.aborted && setSalvo((x) => (x ? { ...x } : x)));
    }, 3000);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [copiando, p]);

  const [aba, setAba] = useAbas(['arquivos', 'backup', 'destinos', 'execucoes']);
  const lista = p ? avisos(p) : [];
  const falhas = p ? p.runs.filter((r) => r.status === 'failed').length : 0;

  const carregando = error ? <ErroTela erro={error} aoTentar={recarregar} /> : <Esqueleto className="h-72" />;

  return (
    <div>
      <h1 className="text-[26px] leading-tight">Armazenamento e backup</h1>
      <p className="mt-1 max-w-3xl text-paper-300">Onde ficam os arquivos dos clientes e como cada tipo de dado é copiado.</p>

      <Abas
        rotulo="Assuntos"
        className="mt-3"
        atual={aba}
        aoEscolher={setAba}
        itens={[
          { id: 'arquivos', nome: 'Arquivos dos clientes' },
          { id: 'backup', nome: 'Backup', alerta: lista.length },
          { id: 'destinos', nome: 'Destinos' },
          { id: 'execucoes', nome: 'Últimas execuções', alerta: falhas },
        ]}
      />

      <Aba ativa={aba === 'arquivos'} className="mt-3">
        <ArquivosDosClientes />
      </Aba>

      <Aba ativa={aba === 'backup'} className="mt-3">
        {!p || error ? (
          carregando
        ) : (
          <>
            {lista.length > 0 && (
              <ul className="cartao mb-3 grid gap-x-6 gap-y-1 px-4 py-2.5 text-sm lg:grid-cols-2">
                {lista.map((a) => (
                  <li key={a.texto} className={a.tom}>
                    {a.texto}
                  </li>
                ))}
              </ul>
            )}
            <p className="mb-2 text-sm text-paper-300">A regra de cada tipo: com que frequência é copiado, para onde vai e por quanto tempo fica. O que sai do servidor vai num arquivo com senha.{!p.host_ready && ' O botão Fazer agora entra com a próxima publicação do sistema.'}</p>
            <Regras p={p} aoMudar={setSalvo} />
          </>
        )}
      </Aba>

      <Aba ativa={aba === 'destinos'} className="mt-3">
        {!p || error ? carregando : <Destinos p={p} aoMudar={setSalvo} />}
      </Aba>

      <Aba ativa={aba === 'execucoes'} className="mt-3">
        {!p || error ? (
          carregando
        ) : p.runs.length === 0 ? (
          <Vazio titulo="Nenhum backup informado ainda">A lista se enche quando o backup roda no servidor: a cada publicação e, em produção, todo dia às 03:30 (UTC).</Vazio>
        ) : (
          <ListaEmPaginas nome="backup-execucoes" itens={p.runs}>
            {(r) => <Execucao key={r.id} r={r} />}
          </ListaEmPaginas>
        )}
      </Aba>
    </div>
  );
}
