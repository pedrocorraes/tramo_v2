import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  cancelTransfer,
  checkStorage,
  createTransfer,
  getStorage,
  putStorage,
  type Bucket,
  type Contagem,
  type PaginaDosArquivos,
  type PedidoDeTransferencia,
  type Servico,
  type Transferencia,
} from '../lib/api';
import { dataHora } from '../lib/format';
import { Chip } from './Chip';
import { Dialogo } from './Dialogo';
import { ErroTela, Esqueleto } from './Estados';
import { ListaEmPaginas } from './Paginas';

const BUCKETS: Record<Bucket, string> = {
  'project-files': 'Arquivos de projetos',
  construction_media: 'Fotos e vídeos de obra',
  'lancamento-anexos': 'Anexos do financeiro',
  avatars: 'Fotos de perfil',
  logos: 'Logotipos',
};

const SERVICOS: Record<Servico, { nome: string; endereco: string; texto: string }> = {
  r2: {
    nome: 'Cloudflare R2',
    endereco: 'https://<id da conta>.r2.cloudflarestorage.com',
    texto: 'No Cloudflare, crie um bucket e um token de API do R2 com leitura e escrita só nele.',
  },
  b2: {
    nome: 'Backblaze B2',
    endereco: 'https://s3.<região>.backblazeb2.com',
    texto: 'No Backblaze, crie um bucket privado e uma Application Key só para ele. O endereço aparece na página do bucket.',
  },
  s3: { nome: 'Outro compatível com S3', endereco: 'https://…', texto: 'Informe também a região, se o serviço pedir.' },
};

const PEDIDOS: Record<Transferencia, { botao: string; titulo: string; texto: string; andamento: string; feito: string }> = {
  to_external: {
    botao: 'Mover para o externo',
    titulo: 'Mover os arquivos para o armazenamento externo?',
    texto: 'Os arquivos novos passam a ser gravados no externo e os que estão no disco são copiados para lá. Nada é apagado do disco. O sistema continua em uso durante a cópia.',
    andamento: 'Copiando para o externo',
    feito: 'Cópia para o externo',
  },
  to_disk: {
    botao: 'Trazer de volta para o disco',
    titulo: 'Trazer os arquivos de volta para o disco?',
    texto: 'Os arquivos novos voltam a ser gravados no disco e os que estão no externo são copiados para cá. Nada é apagado do externo. Confira antes se o disco do servidor tem espaço.',
    andamento: 'Copiando para o disco',
    feito: 'Volta para o disco',
  },
  delete_disk: {
    botao: 'Apagar a cópia do disco',
    titulo: 'Apagar do disco os arquivos já copiados?',
    texto: 'Só é apagado o que está no externo com o mesmo tamanho. Depois disso os anexos dependem do armazenamento externo, e o backup passa a buscá-los lá.',
    andamento: 'Apagando do disco',
    feito: 'Limpeza do disco',
  },
  delete_external: {
    botao: 'Apagar a cópia do externo',
    titulo: 'Apagar do externo os arquivos já copiados?',
    texto: 'Só é apagado o que está no disco com o mesmo tamanho. Não há como desfazer no armazenamento externo.',
    andamento: 'Apagando do externo',
    feito: 'Limpeza do externo',
  },
};

const tamanho = (bytes: number) => {
  if (!bytes) return '0';
  const mb = bytes / 1048576;
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : mb < 1024 ? `${mb.toFixed(1).replace('.', ',')} MB` : `${(mb / 1024).toFixed(2).replace('.', ',')} GB`;
};

const contagem = (files: number) => (files === 1 ? '1 arquivo' : `${files.toLocaleString('pt-BR')} arquivos`);
const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Não consegui concluir o pedido.');
const contado = (c: PaginaDosArquivos['usage']['external']): Contagem | null => (c && c.error === undefined ? c : null);
const emAndamento = (p: PaginaDosArquivos) => p.transfers.find((t) => t.status === 'requested' || t.status === 'running');

/* ------------------------------------------------------------------ situação atual */

function Situacao({ p }: { p: PaginaDosArquivos }) {
  const disco = p.usage.disk;
  const externo = contado(p.usage.external);
  const erroExterno = p.usage.external?.error;
  const atual = p.mode === 'external' ? externo : disco;

  return (
    <div className="cartao p-5">
      <p className="rotulo">Hoje</p>
      <p className="mt-2 text-xl text-paper-50">
        Os arquivos dos clientes são gravados {p.mode === 'external' ? `no armazenamento externo (${SERVICOS[p.config.provider].nome}, bucket ${p.config.bucket})` : 'no disco do servidor'}.
      </p>
      {!p.api_online && (
        <p className="mt-3 text-sm text-warn">
          {p.api_seen_at
            ? `A API do Tramo não informa desde ${dataHora(p.api_seen_at)}. Os números abaixo são dessa hora.`
            : 'A API do Tramo ainda não informou nada. Os números aparecem depois que a versão nova for publicada no servidor.'}
        </p>
      )}
      {atual && (
        <p className="num mt-3 text-paper-300">
          {contagem(atual.files)}, {tamanho(atual.bytes)} no total
        </p>
      )}
      {disco && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-paper-500">
                <th scope="col" className="pb-2 font-medium">
                  Tipo
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  No disco
                </th>
                {externo && (
                  <th scope="col" className="pb-2 pl-4 text-right font-medium">
                    No externo
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {(Object.keys(BUCKETS) as Bucket[]).map((b) => (
                <tr key={b}>
                  <th scope="row" className="py-2 text-left font-normal text-paper-100">
                    {BUCKETS[b]}
                  </th>
                  {[disco, externo].map(
                    (c, i) =>
                      c && (
                        <td key={i} className="num py-2 pl-4 text-right text-paper-300">
                          {c.buckets[b]?.files ?? 0} · {tamanho(c.buckets[b]?.bytes ?? 0)}
                        </td>
                      ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {erroExterno && <p className="mt-3 text-sm text-bad">Não consegui contar o que está no externo: {erroExterno}.</p>}
      {p.usage.at && <p className="mt-3 text-sm text-paper-500">Contado em {dataHora(p.usage.at)}.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ configuração do externo */

function Configuracao({ p, aoMudar }: { p: PaginaDosArquivos; aoMudar: (n: PaginaDosArquivos) => void }) {
  const c = p.config;
  const [campos, setCampos] = useState({ provider: c.provider, endpoint: c.endpoint, region: c.region, bucket: c.bucket, prefix: c.prefix, key_id: c.key_id, secret: '' });
  const [mexeu, setMexeu] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ocupado = emAndamento(p) !== undefined;

  const mudar = (parte: Partial<typeof campos>) => {
    setMexeu(true);
    setCampos((v) => ({ ...v, ...parte }));
  };

  async function enviar(pedido: () => Promise<PaginaDosArquivos>, gravou: boolean) {
    setEnviando(true);
    setErro(null);
    try {
      const n = await pedido();
      aoMudar(n);
      if (gravou) {
        setMexeu(false);
        const g = n.config;
        setCampos({ provider: g.provider, endpoint: g.endpoint, region: g.region, bucket: g.bucket, prefix: g.prefix, key_id: g.key_id, secret: '' });
      }
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setEnviando(false);
    }
  }

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    void enviar(() => putStorage(campos), true);
  };

  const texto = (rotulo: string, chave: 'endpoint' | 'region' | 'bucket' | 'prefix' | 'key_id' | 'secret', extra: { placeholder?: string; ajuda?: string; fixo?: boolean; obrigatorio?: boolean }) => (
    <label className="block">
      <span className="rotulo block">{rotulo}</span>
      <input
        className="campo mt-2 w-full"
        type={chave === 'secret' ? 'password' : 'text'}
        autoComplete={chave === 'secret' ? 'new-password' : 'off'}
        spellCheck={false}
        value={campos[chave]}
        placeholder={extra.placeholder}
        required={extra.obrigatorio}
        disabled={extra.fixo}
        onChange={(e) => mudar({ [chave]: e.target.value })}
      />
      {extra.ajuda && <span className="mt-1 block text-sm text-paper-500">{extra.ajuda}</span>}
    </label>
  );

  return (
    <form onSubmit={salvar} className="cartao p-5">
      <h3 className="text-lg font-semibold">Armazenamento externo</h3>
      <p className="mt-1 text-sm text-paper-300">Cadastrar não muda nada: os arquivos só saem do disco quando você mandar mover.</p>
      {!p.key_available && <p className="mt-3 text-sm text-warn">O servidor não tem a chave que cifra os segredos (BLING_TOKEN_KEY). Sem ela a chave secreta não pode ser gravada.</p>}
      {p.locked && <p className="mt-3 text-sm text-paper-500">Endereço, bucket e pasta ficam fixos enquanto houver arquivos guardados lá. A chave pode ser trocada.</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="rotulo block">Serviço</span>
          <select className="campo mt-2 w-full" value={campos.provider} disabled={p.locked} onChange={(e) => mudar({ provider: e.target.value as Servico })}>
            {Object.entries(SERVICOS).map(([v, s]) => (
              <option key={v} value={v}>
                {s.nome}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-sm text-paper-500">{SERVICOS[campos.provider].texto}</span>
        </label>
        {texto('Endereço', 'endpoint', { placeholder: SERVICOS[campos.provider].endereco, fixo: p.locked, obrigatorio: true })}
        {texto('Bucket', 'bucket', { fixo: p.locked, obrigatorio: true })}
        {texto('Pasta dentro do bucket', 'prefix', { fixo: p.locked, ajuda: 'Opcional. Útil para separar homologação de produção.' })}
        {texto('Key ID', 'key_id', { obrigatorio: true })}
        {texto(campos.provider === 'b2' ? 'Application Key' : 'Chave secreta', 'secret', {
          obrigatorio: !c.has_secret,
          placeholder: c.has_secret ? 'guardada' : '',
          ajuda: c.has_secret ? 'Deixe vazio para manter a que está guardada.' : 'Fica cifrada no banco e não aparece de novo.',
        })}
        {campos.provider === 's3' && texto('Região', 'region', { placeholder: 'us-east-1' })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={enviando || ocupado} className="botao-primario">
          Gravar armazenamento
        </button>
        <button type="button" disabled={enviando || mexeu || !c.has_secret || p.check.pending} onClick={() => void enviar(checkStorage, false)} className="botao-discreto">
          {p.check.pending ? 'Testando…' : 'Testar conexão'}
        </button>
        <span role="status" className="text-sm">
          {p.check.pending ? (
            <span className="text-paper-500">O teste é feito pelo servidor e leva até 30 segundos.</span>
          ) : mexeu ? (
            <span className="text-paper-500">Grave antes de testar.</span>
          ) : p.check.ok ? (
            <span className="text-ok">Conexão testada: gravou, leu e apagou um arquivo de teste.</span>
          ) : p.check.done ? (
            <span className="text-bad">O teste falhou: {p.check.message}.</span>
          ) : c.has_secret ? (
            <span className="text-paper-500">Ainda não testado.</span>
          ) : null}
        </span>
      </div>
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ transferências */

function Andamento({ t }: { t: PedidoDeTransferencia }) {
  const parte = t.total_files ? Math.round((100 * t.done_files) / t.total_files) : 0;
  return (
    <div className="mt-4">
      <p className="text-paper-100">{t.status === 'requested' ? `${PEDIDOS[t.direction].andamento}: aguardando o servidor…` : `${PEDIDOS[t.direction].andamento}…`}</p>
      <div role="progressbar" aria-label={PEDIDOS[t.direction].andamento} aria-valuenow={parte} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full bg-paper-100 transition-[width]" style={{ width: `${parte}%` }} />
      </div>
      <p className="num mt-2 text-sm text-paper-500">
        {t.done_files} de {t.total_files} · {tamanho(t.done_bytes)} de {tamanho(t.total_bytes)}
        {t.failed_files > 0 && <span className="text-bad"> · {t.failed_files} com falha</span>}
      </p>
    </div>
  );
}

const SITUACAO = { done: 'Concluída', failed: 'Com falha', canceled: 'Cancelada', requested: 'Aguardando', running: 'Em andamento' } as const;

function Transferencias({ p, aoMudar }: { p: PaginaDosArquivos; aoMudar: (n: PaginaDosArquivos) => void }) {
  const [confirmar, setConfirmar] = useState<Transferencia | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const atual = emAndamento(p);
  const passadas = p.transfers.filter((t) => t !== atual);
  const pedidos = (Object.keys(PEDIDOS) as Transferencia[]).filter((d) => p.can[d]);

  async function pedir(fazer: () => Promise<PaginaDosArquivos>) {
    setEnviando(true);
    setErro(null);
    try {
      aoMudar(await fazer());
      setConfirmar(null);
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cartao p-5">
      <h3 className="text-lg font-semibold">Transferir</h3>
      {atual ? (
        <>
          <Andamento t={atual} />
          <button type="button" disabled={enviando} onClick={() => void pedir(() => cancelTransfer(atual.id))} className="botao-discreto mt-4">
            Cancelar
          </button>
        </>
      ) : pedidos.length === 0 ? (
        <p className="mt-2 text-sm text-paper-500">Para mover os arquivos, cadastre o armazenamento externo e faça o teste de conexão.</p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-3">
          {pedidos.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                setErro(null);
                setConfirmar(d);
              }}
              className={d === 'to_external' && p.mode === 'disk' ? 'botao-primario' : 'botao-discreto'}
            >
              {d === 'to_external' && p.mode === 'external' ? 'Copiar o que ainda falta' : PEDIDOS[d].botao}
            </button>
          ))}
        </div>
      )}
      {erro && !confirmar && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}

      {passadas.length > 0 && (
        <ListaEmPaginas nome="arquivos-copias" itens={passadas} className="mt-6 divide-y divide-ink-700 border-t border-ink-700">
          {(t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
              <Chip tom={t.status === 'done' ? 'ok' : 'aviso'}>{SITUACAO[t.status]}</Chip>
              <span className="text-paper-100">{PEDIDOS[t.direction].feito}</span>
              <span className="num text-paper-300">{dataHora(t.requested_at)}</span>
              <span className="num text-paper-500">
                {t.done_files} de {t.total_files}, {tamanho(t.done_bytes)}
              </span>
              {t.error && <span className="w-full text-bad">{t.error}</span>}
            </li>
          )}
        </ListaEmPaginas>
      )}

      <Dialogo aberto={confirmar !== null} aoFechar={() => setConfirmar(null)} titulo={confirmar ? PEDIDOS[confirmar].titulo : ''} ocupado={enviando}>
        {confirmar && (
          <>
            <p className="text-paper-300">{PEDIDOS[confirmar].texto}</p>
            {erro && (
              <p role="alert" className="mt-3 text-sm text-bad">
                {erro}
              </p>
            )}
            <button type="button" disabled={enviando} onClick={() => void pedir(() => createTransfer(confirmar))} className="botao-primario mt-5 w-full">
              {PEDIDOS[confirmar].botao}
            </button>
          </>
        )}
      </Dialogo>
    </div>
  );
}

/* ------------------------------------------------------------------ seção */

export function ArquivosDosClientes() {
  const [p, setP] = useState<PaginaDosArquivos | null>(null);
  const [erro, setErro] = useState<Error | null>(null);

  const carregar = useCallback((signal?: AbortSignal) => {
    getStorage(signal)
      .then((n) => {
        setP(n);
        setErro(null);
      })
      .catch((e: unknown) => {
        if (!signal?.aborted) setErro(e instanceof Error ? e : new Error(String(e)));
      });
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    carregar(ctl.signal);
    return () => ctl.abort();
  }, [carregar]);

  // o servidor faz o teste e a transferência: enquanto há um dos dois, a tela acompanha
  const acompanhando = p !== null && (p.check.pending || emAndamento(p) !== undefined);
  useEffect(() => {
    const ctl = new AbortController();
    const id = window.setInterval(() => carregar(ctl.signal), acompanhando ? 4000 : 30000);
    return () => {
      ctl.abort();
      window.clearInterval(id);
    };
  }, [acompanhando, carregar]);

  return (
    <section aria-label="Arquivos dos clientes">
      {p ? (
        // a situação e a transferência de um lado, o cadastro do externo do outro
        <div className="grid items-start gap-3 xl:grid-cols-2">
          <div className="space-y-3">
            <Situacao p={p} />
            <Transferencias p={p} aoMudar={setP} />
          </div>
          <Configuracao p={p} aoMudar={setP} />
        </div>
      ) : erro ? (
        <ErroTela erro={erro} aoTentar={() => carregar()} />
      ) : (
        <Esqueleto className="h-60" />
      )}
    </section>
  );
}
