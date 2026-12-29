import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  ApiError,
  createBackupDestination,
  deleteBackupDestination,
  getBackup,
  putBackupRules,
  updateBackupDestination,
  type DestinoDoBackup,
  type ExecucaoDoBackup,
  type Frequencia,
  type PaginaDoBackup,
  type RegraDoBackup,
  type SituacaoDoTipo,
  type TipoDeDado,
  type TipoDeDestino,
} from '../lib/api';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Aba, Abas, useAbas } from '../components/Abas';
import { ArquivosDosClientes } from '../components/ArquivosDosClientes';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { Interruptor } from '../components/Interruptor';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';

const TIPOS: Record<TipoDeDado, { nome: string; texto: string; desligado: string }> = {
  database: {
    nome: 'Banco de dados',
    texto: 'O banco do Tramo e o do painel. Leva junto o .env, sem o qual a cópia não se restaura.',
    desligado: 'Sem cópia do banco, perder o servidor é perder os dados dos escritórios. Antes de um deploy ele ainda é copiado, só no servidor.',
  },
  files: {
    nome: 'Arquivos dos clientes',
    texto: 'Os anexos enviados pelos escritórios. O que estiver no armazenamento externo é baixado de lá para a cópia.',
    desligado: 'O banco guarda só o caminho: numa restauração os anexos não voltam.',
  },
  redis: {
    nome: 'Redis',
    texto: 'Sessões, limites de acesso e filas.',
    desligado: 'Numa restauração, todos precisam entrar de novo.',
  },
};

const FREQUENCIAS: Record<Frequencia, { nome: string; minimo: number; atraso: number }> = {
  daily: { nome: 'Todo dia', minimo: 1, atraso: 36 },
  weekly: { nome: 'Toda semana', minimo: 8, atraso: 8 * 24 },
  monthly: { nome: 'Todo mês', minimo: 32, atraso: 32 * 24 },
};

const TIPOS_DE_DESTINO: Record<TipoDeDestino, { nome: string; texto: string }> = {
  sftp: { nome: 'Hospedagem (SFTP)', texto: 'Na Hostinger, a porta costuma ser 65002 e o usuário e a senha são os do acesso SSH.' },
  ftps: { nome: 'Hospedagem (FTPS)', texto: 'Use o nome do servidor que aparece no certificado; na Hostinger, o endereço terminado em hstgr.io.' },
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

/** O que merece atenção agora, do mais grave para o menos. */
function avisos(p: PaginaDoBackup): { tom: 'text-bad' | 'text-warn'; texto: string }[] {
  const graves: { tom: 'text-bad'; texto: string }[] = [];
  const leves: { tom: 'text-warn'; texto: string }[] = [];
  for (const i of p.items) {
    const nome = TIPOS[i.item].nome;
    if (!i.enabled) {
      leves.push({ tom: 'text-warn', texto: `${nome}: backup desligado.` });
      continue;
    }
    if (i.last_run?.status === 'failed') graves.push({ tom: 'text-bad', texto: `${nome}: o último backup falhou. ${i.last_run.error}` });
    if (i.last_ok_at && Date.now() - new Date(i.last_ok_at).getTime() > FREQUENCIAS[i.frequency].atraso * 3600_000) {
      graves.push({ tom: 'text-bad', texto: `${nome}: o último backup que deu certo foi em ${dataHora(i.last_ok_at)}. Confira o servidor.` });
    }
    if (i.destination_id === null) leves.push({ tom: 'text-warn', texto: `${nome}: a cópia fica só no servidor.` });
  }
  if (p.password_on_server === false) {
    leves.unshift({ tom: 'text-warn', texto: 'O servidor não tem a senha dos backups. Sem ela nada é enviado para fora. Defina a senha no TramoServices, em Backups.' });
  }
  if (!p.alert_email) leves.push({ tom: 'text-warn', texto: 'Sem e-mail de aviso, uma falha só aparece nesta tela.' });
  else if (!p.email_real) leves.push({ tom: 'text-warn', texto: 'O envio de e-mail não está funcionando: o aviso de falha não chega. Confira em Integrações, E-mail.' });
  return [...graves, ...leves];
}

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
          return (
            <fieldset key={r.item} className="cartao px-4 py-3">
              <legend className="sr-only">{t.nome}</legend>
              <Interruptor marcado={r.enabled} aoMudar={(v) => mudar(r.item, { enabled: v })}>
                <span className="font-semibold">{t.nome}</span>
                <span className="ml-2 text-sm text-paper-500">{t.texto}</span>
              </Interruptor>
              {!r.enabled ? (
                <p className="mt-2 text-sm text-warn">{t.desligado}</p>
              ) : (
                <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                    rotulo="Dias no servidor"
                    type="number"
                    min={minimo}
                    max={365}
                    required
                    value={r.keep_local_days || ''}
                    onChange={(e) => mudar(r.item, { keep_local_days: Number(e.target.value) })}
                  />
                  <Campo
                    rotulo="Dias no destino"
                    type="number"
                    min={r.destination_id === null ? 1 : minimo}
                    max={3650}
                    required
                    disabled={r.destination_id === null}
                    value={r.keep_remote_days || ''}
                    onChange={(e) => mudar(r.item, { keep_remote_days: Number(e.target.value) })}
                  />
                </div>
              )}
            </fieldset>
          );
        })}
      </div>

      <div className="cartao sticky bottom-0 z-10 mt-3 px-4 py-3">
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
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const guardado = d !== null && d.type === tipo;

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    aoOcupar(true);
    setErro(null);
    const corpo = {
      name: nome.trim(),
      type: tipo,
      host: host.trim(),
      port: Number(porta) || 0,
      username: usuario.trim(),
      folder: pasta.trim(),
      bucket: bucket.trim(),
      key_id: keyId.trim(),
      secret: segredo,
    };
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
    <form onSubmit={(e) => void salvar(e)} className="space-y-4">
      <Campo rotulo="Nome" required maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} ajuda="Como ele aparece na escolha de cada tipo." />
      <label className="block">
        <span className="rotulo block">Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoDeDestino)} className="campo mt-2 w-full">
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
          <Campo rotulo="Endereço do servidor" required value={host} onChange={(e) => setHost(e.target.value)} placeholder="só o nome, sem ftp://" />
          <Campo rotulo="Porta" inputMode="numeric" value={porta} onChange={(e) => setPorta(e.target.value)} placeholder={tipo === 'sftp' ? '22' : '21'} />
          <Campo rotulo="Usuário" required value={usuario} onChange={(e) => setUsuario(e.target.value)} />
          <Campo rotulo="Pasta" required value={pasta} onChange={(e) => setPasta(e.target.value)} placeholder="backups-tramo" ajuda="Fora de public_html." />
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
        ajuda={guardado ? 'Deixe vazio para manter a que está guardada.' : 'Fica cifrada no banco e não aparece de novo.'}
      />
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <button type="submit" disabled={enviando} className="botao-primario w-full">
        {enviando ? 'Gravando…' : 'Gravar destino'}
      </button>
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
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-3">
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
            <p className="mb-3 max-w-4xl text-sm text-paper-300">Cada tipo de dado tem a sua regra: se é copiado, com que frequência, para onde vai e por quanto tempo fica. O que sai do servidor vai num arquivo com senha.</p>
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
          <ul className="cartao divide-y divide-ink-700">
            {p.runs.map((r) => (
              <Execucao key={r.id} r={r} />
            ))}
          </ul>
        )}
      </Aba>
    </div>
  );
}
