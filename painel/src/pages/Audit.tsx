import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { listAudit, type RegistroDeAuditoria } from '../lib/api';
import { dataHora } from '../lib/format';
import { useTitulo } from '../lib/titulo';
import { ErroTela, Esqueleto, Vazio } from '../components/Estados';
import { Paginador, usePaginas } from '../components/Paginas';

/** O nome de cada ação, como quem usa o painel fala. */
const ACAO: Record<string, string> = {
  login: 'Entrou no painel',
  logout: 'Saiu do painel',
  login_failed: 'Senha errada ao entrar',
  login_throttled: 'Entrada bloqueada por tentativas demais',
  login_blocked: 'Endereço bloqueado por senhas erradas',
  password_changed: 'Trocou a senha',
  password_wrong_current: 'Errou a senha atual ao trocar',
  password_throttled: 'Troca de senha bloqueada por tentativas demais',
  user_created: 'Usuário criado no servidor',
  password_reset: 'Senha redefinida no servidor',
  'plan.create': 'Criou plano ou pacote',
  'plan.update': 'Mudou ajustes do plano',
  'resource.update': 'Mudou o texto de uma função',
  'plan.targets': 'Mudou os planos de um pacote',
  'draft.create': 'Abriu rascunho',
  'draft.update': 'Editou rascunho',
  'draft.delete': 'Descartou rascunho',
  'plan.publish': 'Publicou versão',
  'catalog.receive_code': 'Gerou o código para receber planos',
  'catalog.transfer': 'Transferiu planos para a produção',
  'plan.transfer': 'Recebeu plano da homologação',
  'resource.transfer': 'Recebeu textos das funções',
  'tax.retry': 'Pôs a nota fiscal de novo na fila',
  'tax.send': 'Enviou a nota fiscal à prefeitura',
  'tax.issue': 'Mandou emitir a nota fiscal',
  'tax.external': 'Registrou nota emitida no Bling',
  'catalog.sync': 'Reenviou o catálogo ao Tramo',
  'installments.create': 'Nova regra de parcelamento',
  'settings.update': 'Mudou regras de cobrança',
  'company.update': 'Mudou dados da empresa',
  'billing.exception_resolve': 'Resolveu pendência',
  'billing.exception_refund': 'Estornou pela pendência',
  'bling.connect_start': 'Começou a conectar o Bling',
  'bling.connect': 'Conectou o Bling',
  'bling.disconnect': 'Desconectou o Bling',
  'bling.test_order': 'Criou um pedido de teste no Bling',
  'bling.test_order_delete': 'Apagou o pedido de teste do Bling',
  'integration.values': 'Mudou credenciais de uma integração',
  'integration.environment': 'Trocou o ambiente de uma integração',
  'integration.reveal': 'Viu a senha de um usuário de teste',
  'coupon.create': 'Criou um cupom',
  two_factor_failed: 'Código do celular errado',
  two_factor_throttled: 'Código do celular bloqueado por tentativas demais',
  'two_factor.enable': 'Ligou a confirmação em duas etapas',
  'two_factor.disable': 'Desligou a confirmação em duas etapas',
  'two_factor.policy': 'Mudou a exigência das duas etapas',
  'two_factor.recovery_codes': 'Gerou códigos de reserva',
  'two_factor.recovery_used': 'Usou um código de reserva',
  'user.reset_two_factor': 'Desligou as duas etapas de um usuário',
  'user.create': 'Criou um usuário do painel',
  'user.reset_password': 'Gerou senha temporária para um usuário',
  'user.update': 'Mudou o nome de um usuário',
  'user.deactivate': 'Desativou um usuário',
  'user.reactivate': 'Reativou um usuário',
  'coupon.update': 'Mudou um cupom',
  'email_template.update': 'Editou um modelo de e-mail',
  'email_template.reset': 'Voltou um modelo de e-mail ao de fábrica',
  'backup.rules': 'Mudou as regras de backup',
  'backup.destination': 'Salvou um destino de backup',
  'backup.destination.test': 'Testou um destino de backup',
  'backup.run': 'Pediu uma cópia de backup agora',
  'backup.destination.delete': 'Excluiu um destino de backup',
  'storage.config': 'Mudou o armazenamento dos arquivos',
  'storage.check': 'Testou o armazenamento dos arquivos',
  'storage.transfer': 'Pediu a transferência dos arquivos',
  'storage.cancel': 'Cancelou uma transferência de arquivos',
  'monitor.settings': 'Mudou a configuração do monitor',
  'monitor.ack': 'Marcou um alerta como ciente',
  'monitor.unblock': 'Liberou um endereço bloqueado',
  'monitor.test': 'Enviou um e-mail de teste do monitor',
  'usage.settings': 'Mudou os ajustes do uso do sistema',
  'usage.screen': 'Mudou uma página na contagem de uso',
  'usage.contact': 'Anotou um contato com um escritório',
  'usage.contact_email': 'Enviou um e-mail a um escritório',
  'usage.contact_reply': 'Anotou a resposta de um contato',
  'usage.contact_block': 'Mudou o "Não quer ser procurado" de um escritório',
  'usage.news_stop': 'Mudou o envio de novidades a um escritório',
};

const ALVO: Record<string, string> = {
  plan: 'plano',
  plan_version: 'versão',
  installment_rule: 'regra',
  settings: 'configurações',
  company: 'empresa',
  billing_exception: 'pendência',
  admin_user: 'usuário',
  security: 'segurança',
  email_template: 'e-mail',
  integration: 'integração',
  resource: 'função',
  catalog: 'catálogo',
  coupon: 'cupom',
  tax_invoice: 'nota',
  session: 'sessão',
  backup_items: 'backup',
  backup_destinations: 'destino',
  file_storage: 'armazenamento',
  file_transfers: 'transferência',
  monitor_settings: 'monitor',
  monitor_alerts: 'alerta',
  login_blocks: 'endereço',
  usage: 'uso do sistema',
  office: 'escritório',
};

/** Alvos que só existem uma vez: o número do registro não diz nada a quem lê. */
const UNICOS = new Set(['company', 'file_storage', 'usage']);

/** O código de um escritório é longo demais para a linha: ficam os 8 primeiros caracteres. */
const curto = (id: string) => (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) ? id.slice(0, 8) : id);

/** O detalhe guardado, em uma linha curta (as chaves como vieram; é para conferência, não para leitura corrida). */
function resumo(detalhe: unknown): string {
  if (detalhe == null) return '';
  if (typeof detalhe !== 'object') return String(detalhe);
  const t = JSON.stringify(detalhe);
  if (t === '{}' || t === '[]') return '';
  return t.length > 160 ? `${t.slice(0, 157)}…` : t;
}

/** O dia neste computador, como o campo de data escreve (AAAA-MM-DD). */
const diaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PRONTOS: [string, number][] = [
  ['Hoje', 0],
  ['7 dias', 6],
  ['30 dias', 29],
];

export default function Audit() {
  useTitulo('Auditoria');
  const [usuario, setUsuario] = useState('');
  const [acao, setAcao] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [filtro, setFiltro] = useState({ username: '', action: '', from: '', to: '' });
  const [linhas, setLinhas] = useState<RegistroDeAuditoria[] | null>(null);
  const [erro, setErro] = useState<Error | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [fim, setFim] = useState(false);
  const [rodada, setRodada] = useState(0);
  const paginas = usePaginas('auditoria', linhas ?? [], Object.values(filtro).join(':'));
  const filtrado = Object.values(filtro).some(Boolean);

  function escolherDias(dias: number) {
    const inicio = new Date();
    inicio.setDate(inicio.getDate() - dias);
    const periodo = { from: diaLocal(inicio), to: diaLocal(new Date()) };
    setDe(periodo.from);
    setAte(periodo.to);
    setFiltro({ username: usuario.trim().toLowerCase(), action: acao, ...periodo });
  }

  function limpar() {
    setUsuario('');
    setAcao('');
    setDe('');
    setAte('');
    setFiltro({ username: '', action: '', from: '', to: '' });
  }

  // a primeira página: ao entrar e a cada filtro novo
  useEffect(() => {
    const ctl = new AbortController();
    setCarregando(true);
    setErro(null);
    listAudit(filtro, ctl.signal)
      .then((r) => {
        setLinhas(r);
        setFim(r.length < 100);
      })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setErro(e instanceof Error ? e : new Error(String(e)));
      })
      .finally(() => {
        if (!ctl.signal.aborted) setCarregando(false);
      });
    return () => ctl.abort();
  }, [filtro, rodada]);

  async function maisAntigos() {
    if (!linhas || linhas.length === 0) return;
    setCarregando(true);
    try {
      const r = await listAudit({ ...filtro, before: linhas[linhas.length - 1].id });
      setLinhas([...linhas, ...r]);
      setFim(r.length < 100);
    } catch (e) {
      setErro(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setCarregando(false);
    }
  }

  return (
    <>
      <header>
        <h1 className="text-[26px] leading-tight">Auditoria</h1>
        <p className="mt-1 max-w-3xl text-paper-300">Quem fez o quê no painel, e quando. Do mais recente para o mais antigo. Nada aqui se apaga pelo painel.</p>
      </header>

      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setFiltro({ username: usuario.trim().toLowerCase(), action: acao, from: de, to: ate });
        }}
      >
        <label className="block">
          <span className="rotulo block">Usuário</span>
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="Todos" className="campo mt-2 h-[46px] w-44" autoComplete="off" />
        </label>
        <label className="block">
          <span className="rotulo block">Ação</span>
          <select value={acao} onChange={(e) => setAcao(e.target.value)} className="campo mt-2 h-[46px] w-64">
            <option value="">Todas</option>
            {Object.entries(ACAO).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">De</span>
          <input type="date" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} className="campo num mt-2 h-[46px] w-[166px]" />
        </label>
        <label className="block">
          <span className="rotulo block">Até</span>
          <input type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} className="campo num mt-2 h-[46px] w-[166px]" />
        </label>
        <button type="submit" className="botao-discreto">
          <Search aria-hidden className="h-4 w-4" /> Filtrar
        </button>
        <div role="group" aria-label="Períodos prontos" className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2.5 text-sm">
          {PRONTOS.map(([nome, dias]) => (
            <button key={nome} type="button" onClick={() => escolherDias(dias)} className="text-tramo-300 underline-offset-4 hover:underline">
              {nome}
            </button>
          ))}
          {filtrado && (
            <button type="button" onClick={limpar} className="text-paper-300 underline-offset-4 hover:underline">
              Limpar
            </button>
          )}
        </div>
      </form>

      <div className="mt-3">
        {erro && !linhas ? (
          <ErroTela erro={erro} aoTentar={() => setRodada((n) => n + 1)} />
        ) : !linhas ? (
          <div aria-busy="true" aria-label="Carregando a auditoria" className="space-y-2">
            {[0, 1, 2, 3].map((n) => (
              <Esqueleto key={n} className="h-12 w-full" />
            ))}
          </div>
        ) : linhas.length === 0 ? (
          <Vazio titulo="Nenhum registro.">{filtrado ? 'Nada bate com esse filtro.' : undefined}</Vazio>
        ) : (
          <>
            <ul className="cartao divide-y divide-ink-700">
              {paginas.visiveis.map((l) => {
                const det = resumo(l.detail);
                return (
                  <li key={l.id} className="grid gap-x-6 gap-y-1 px-5 py-1.5 md:grid-cols-[210px_110px_minmax(0,1fr)] md:items-baseline">
                    <span className="num whitespace-nowrap text-[13px] text-paper-500">{dataHora(l.at)}</span>
                    <span className="truncate font-medium text-paper-100">{l.username === '-' ? 'sem usuário' : l.username}</span>
                    <div className="flex min-w-0 flex-col lg:flex-row lg:items-baseline lg:gap-3">
                      <p className="shrink-0 text-paper-100">
                        {ACAO[l.action] ?? l.action}
                        {l.entity_id && !UNICOS.has(l.entity ?? '') ? (
                          <span className="text-paper-500">
                            {' '}
                            · {ALVO[l.entity ?? ''] ?? l.entity}{' '}
                            <span className="num" title={l.entity_id}>
                              {curto(l.entity_id)}
                            </span>
                          </span>
                        ) : null}
                      </p>
                      {(det || l.ip) && (
                        <p className="num min-w-0 truncate text-[12px] text-paper-500" title={det}>
                          {l.ip ? `IP ${l.ip}` : ''}
                          {l.ip && det ? ' · ' : ''}
                          {det}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {erro && <p className="mt-3 text-sm text-bad">{erro.message}</p>}
            <Paginador p={paginas} aindaHa={!fim} aoBuscarMais={maisAntigos} buscando={carregando} />
          </>
        )}
      </div>
    </>
  );
}
