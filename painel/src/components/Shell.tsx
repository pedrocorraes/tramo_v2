import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Activity, Banknote, ChartColumn, FileText, Gauge, HardDrive, KeyRound, Layers, LayoutDashboard, ListChecks, LogOut, Mail, Menu, MessagesSquare, Plug, Receipt, ScrollText, Settings, ShieldCheck, TicketPercent, TriangleAlert, Users, X, type LucideIcon } from 'lucide-react';
import { getMonitorSummary } from '../lib/api';
import { useAuth } from '../lib/auth';
import { temVersaoNova } from '../lib/versoes';
import { Dialogo } from './Dialogo';
import { DuasEtapas } from './DuasEtapas';
import { Logo, Simbolo } from './Logo';
import { TrocaDeSenha } from './TrocaDeSenha';
import { Versao } from './Versao';

interface Item {
  nome: string;
  icone: LucideIcon;
  /** Sem `para` = a tela ainda não existe; o item aparece apagado, com o aviso "em breve". */
  para?: string;
}

// O menu já mostra o painel inteiro que a API permite, para quem usa saber o que vem.
const GRUPOS: { grupo: string; itens: Item[] }[] = [
  {
    grupo: 'Início',
    itens: [
      { nome: 'Dashboard', icone: LayoutDashboard, para: '/' },
      { nome: 'Assistente de configuração', icone: ListChecks, para: '/assistente' },
    ],
  },
  { grupo: 'Catálogo', itens: [{ nome: 'Planos e pacotes', icone: Layers, para: '/planos' }] },
  {
    grupo: 'Clientes',
    itens: [
      { nome: 'Uso do sistema', icone: ChartColumn, para: '/uso' },
      { nome: 'Consumo por escritório', icone: Gauge, para: '/consumo' },
      { nome: 'Comunicações', icone: MessagesSquare, para: '/comunicacoes' },
    ],
  },
  {
    grupo: 'Cobrança',
    itens: [
      { nome: 'Assinaturas', icone: Receipt, para: '/assinaturas' },
      { nome: 'Cupons', icone: TicketPercent, para: '/cupons' },
      { nome: 'Cobranças', icone: Banknote, para: '/cobrancas' },
      { nome: 'Notas fiscais', icone: FileText, para: '/notas' },
      { nome: 'Pendências financeiras', icone: TriangleAlert, para: '/pendencias-financeiras' },
    ],
  },
  {
    grupo: 'Sistema',
    itens: [
      { nome: 'Monitor e alertas', icone: Activity, para: '/monitor' },
      { nome: 'Usuários', icone: Users, para: '/usuarios' },
      { nome: 'Integrações', icone: Plug, para: '/integracoes' },
      { nome: 'E-mails', icone: Mail, para: '/emails' },
      { nome: 'Auditoria', icone: ScrollText, para: '/auditoria' },
      { nome: 'Armazenamento e backup', icone: HardDrive, para: '/armazenamento' },
      { nome: 'Configurações', icone: Settings, para: '/configuracoes' },
    ],
  },
];

/** Um item do menu. No trilho fechado só o ícone aparece; o nome continua lá para o leitor de tela. */
function Linha({ i, trilho, soIcone, aoEscolher, alertas = 0 }: { i: Item; trilho?: boolean; soIcone?: boolean; aoEscolher?: () => void; alertas?: number }) {
  const Icone = i.icone;
  // em janela baixa os itens encolhem, para o menu caber sem barra de rolagem
  const altura = trilho ? 'h-[30px] text-[14px] [@media(max-height:750px)]:h-[27px]' : 'py-2.5';
  const nome = <span className={soIcone ? 'sr-only' : 'font-medium'}>{i.nome}</span>;
  if (!i.para) {
    return (
      <span aria-disabled="true" title={soIcone ? `${i.nome} (em breve)` : undefined} className={`flex items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-3 text-paper-500 ${altura}`}>
        <Icone aria-hidden className="h-[18px] w-[18px] shrink-0 text-ink-600" />
        {nome}
        <span hidden={soIcone} className="ml-auto rounded border border-ink-700 px-1.5 py-1 font-label text-[11px] font-semibold uppercase leading-none tracking-[0.1em] text-paper-500">
          em breve
        </span>
      </span>
    );
  }
  return (
    <NavLink
      to={i.para}
      end={i.para === '/'}
      onClick={aoEscolher}
      title={soIcone ? i.nome : undefined}
      className={({ isActive }) =>
        `group flex items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-3 transition-colors ${altura} ${
          // a marca do item atual: a linha de chamada da cota, na borda do item
          isActive ? 'bg-ink-800 text-paper-50 shadow-[inset_2px_0_0_rgb(var(--tramo-400))]' : 'text-paper-300 hover:bg-ink-850 hover:text-paper-50'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative shrink-0">
            <Icone aria-hidden className={`h-[18px] w-[18px] ${isActive ? 'text-tramo-400' : 'text-paper-500 group-hover:text-paper-300'}`} />
            {soIcone && alertas > 0 && <span aria-hidden className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-warn" />}
          </span>
          {nome}
          {alertas > 0 && (
            <span className={soIcone ? 'sr-only' : 'num ml-auto rounded-full bg-warn/15 px-1.5 text-xs text-warn'}>
              {alertas}
              <span className="sr-only"> {alertas === 1 ? 'alerta aberto' : 'alertas abertos'}</span>
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/** O menu do celular: a lista inteira, com o nome de cada grupo. */
function Menu_({ aoEscolher, alertas }: { aoEscolher?: () => void; alertas: number }) {
  return (
    <nav aria-label="Seções do painel" className="space-y-7">
      {GRUPOS.map((g) => (
        <div key={g.grupo}>
          <p className="rotulo px-3">{g.grupo}</p>
          <ul className="mt-2.5 space-y-0.5">
            {g.itens.map((i) => (
              <li key={i.nome}>
                <Linha i={i} aoEscolher={aoEscolher} alertas={i.para === '/monitor' ? alertas : 0} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Quem está logado. No trilho fechado só as iniciais; aberto, os botões viram ícones e a versão continua à vista. */
function Pessoa({ trilho }: { trilho?: 'aberto' | 'fechado' }) {
  const { usuario, sair } = useAuth();
  const [trocar, setTrocar] = useState(false);
  const [trocou, setTrocou] = useState(false);
  const [duasEtapas, setDuasEtapas] = useState(false);
  const [escolher, setEscolher] = useState(false);
  // lido a cada troca de tela: abrir "O que mudou" apaga o aviso
  const { pathname } = useLocation();
  const novidade = pathname !== '/versoes' && temVersaoNova();
  if (!usuario) return null;
  const iniciais = usuario.nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const trocarSenha = () => { setTrocou(false); setTrocar(true); };
  const icone = 'grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-ink-600 text-paper-100 transition-colors hover:border-paper-500 hover:bg-ink-800';
  const fechado = trilho === 'fechado';
  return (
    <div className="overflow-hidden border-t border-ink-700 p-4">
      <div className={`flex items-center gap-3 ${trilho ? '' : 'px-1'}`}>
        <span aria-hidden title={fechado ? usuario.nome : undefined} className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-700 font-label text-[15px] font-semibold tracking-wide text-paper-50">
          {iniciais || '?'}
          {fechado && novidade && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink-900 bg-tramo-400" />}
        </span>
        <div className={fechado ? 'sr-only' : 'min-w-0 flex-1'}>
          <p className="truncate font-medium text-paper-50">{usuario.nome}</p>
          <p className="num truncate text-xs text-paper-500">{usuario.username}</p>
        </div>
        {trilho === 'aberto' && (
          <>
            {/* um botão só: com dois, o nome da pessoa não cabe no menu */}
            <button type="button" onClick={() => setEscolher(true)} title="Senha e duas etapas" aria-label="Senha e duas etapas" className={icone}>
              <KeyRound aria-hidden className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => void sair()} title="Sair" aria-label="Sair" className={icone}>
              <LogOut aria-hidden className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
      {!trilho && (
        <div className="mt-3 space-y-2">
          <button type="button" onClick={trocarSenha} className="botao-discreto w-full">
            <KeyRound aria-hidden className="h-4 w-4" />
            Trocar senha
          </button>
          <button type="button" onClick={() => setDuasEtapas(true)} className="botao-discreto w-full">
            <ShieldCheck aria-hidden className="h-4 w-4" />
            Confirmação em duas etapas
          </button>
          <button type="button" onClick={() => void sair()} className="botao-discreto w-full">
            <LogOut aria-hidden className="h-4 w-4" />
            Sair
          </button>
        </div>
      )}
      {/* sempre montada, só escondida: senão a versão seria perguntada ao servidor a cada vez que o menu abre */}
      <div hidden={fechado} className="mt-3 whitespace-nowrap px-1">
        <Versao novidade={novidade} />
      </div>
      <Dialogo aberto={escolher} aoFechar={() => setEscolher(false)} titulo="A sua entrada no painel">
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => {
              setEscolher(false);
              trocarSenha();
            }}
            className="botao-discreto"
          >
            <KeyRound aria-hidden className="h-4 w-4" />
            Trocar senha
          </button>
          <button
            type="button"
            onClick={() => {
              setEscolher(false);
              setDuasEtapas(true);
            }}
            className="botao-discreto"
          >
            <ShieldCheck aria-hidden className="h-4 w-4" />
            Confirmação em duas etapas
          </button>
        </div>
      </Dialogo>
      <Dialogo aberto={trocar} aoFechar={() => setTrocar(false)} titulo="Trocar a sua senha">
        {trocou ? (
          <div className="space-y-4">
            <p role="status" className="text-ok">
              Senha trocada. Se você estava logado em outro computador, de lá saiu.
            </p>
            <button type="button" onClick={() => setTrocar(false)} className="botao-primario w-full">
              Fechar
            </button>
          </div>
        ) : (
          <TrocaDeSenha login={usuario.username} aoTrocar={() => setTrocou(true)} />
        )}
      </Dialogo>
      <Dialogo aberto={duasEtapas} aoFechar={() => setDuasEtapas(false)} titulo="Confirmação em duas etapas">
        <DuasEtapas aoConcluir={() => setDuasEtapas(false)} />
      </Dialogo>
    </div>
  );
}

/**
 * A barra lateral do computador: um trilho estreito de ícones que abre, por cima da tela, quando o mouse ou o teclado
 * chegam nele. Cabe inteira na altura de um notebook, sem barra de rolagem própria.
 */
function Trilho({ alertas }: { alertas: number }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="hidden lg:block">
      <aside
        onMouseEnter={() => setAberto(true)}
        onMouseLeave={() => setAberto(false)}
        onFocus={() => setAberto(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAberto(false)}
        className={`fixed bottom-0 left-0 top-[var(--faixa)] z-30 flex flex-col border-r border-ink-700 bg-ink-900 transition-[width] duration-200 ${aberto ? 'w-64 shadow-2xl' : 'w-[68px]'}`}
      >
        <div className="flex h-14 shrink-0 items-center overflow-hidden px-[18px]">{aberto ? <Logo className="h-7 w-auto" /> : <Simbolo className="h-8 w-8" />}</div>
        <nav aria-label="Seções do painel" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3">
          {GRUPOS.map((g, n) => (
            <ul key={g.grupo} aria-label={g.grupo} className={n ? 'mt-1.5 border-t border-ink-700 pt-1.5' : ''}>
              {g.itens.map((i) => (
                <li key={i.nome}>
                  <Linha i={i} trilho soIcone={!aberto} alertas={i.para === '/monitor' ? alertas : 0} />
                </li>
              ))}
            </ul>
          ))}
        </nav>
        <Pessoa trilho={aberto ? 'aberto' : 'fechado'} />
      </aside>
    </div>
  );
}

/**
 * Quantos alertas do monitor estão abertos. Pergunta só ao trocar de tela, e não de tempos em tempos: um pedido automático
 * contaria como uso e o painel esquecido aberto nunca sairia sozinho.
 */
function useAlertas(tela: string): number {
  const [quantos, setQuantos] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    getMonitorSummary(ctl.signal)
      .then((r) => setQuantos(r.open))
      .catch(() => undefined);
    return () => ctl.abort();
  }, [tela]);
  return quantos;
}

export function Shell() {
  const [aberto, setAberto] = useState(false);
  const { pathname } = useLocation();
  const alertas = useAlertas(pathname);

  // no celular o menu fecha ao trocar de tela e com a tecla Esc
  useEffect(() => setAberto(false), [pathname]);
  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aberto]);

  return (
    <div className="min-h-[calc(100dvh-var(--faixa))] lg:grid lg:grid-cols-[68px_1fr]">
      {/* barra lateral (computador) */}
      <Trilho alertas={alertas} />

      {/* barra do alto (celular) */}
      <header className="sticky top-[var(--faixa)] z-20 border-b border-ink-700 bg-ink-900/95 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <Simbolo className="h-7 w-7" />
          <p className="rotulo flex-1">Painel administrativo</p>
          <button
            type="button"
            onClick={() => setAberto((v) => !v)}
            aria-expanded={aberto}
            aria-controls="menu-celular"
            className="botao-discreto !px-3 !py-2"
          >
            {aberto ? <X aria-hidden className="h-4 w-4" /> : <Menu aria-hidden className="h-4 w-4" />}
            <span>{aberto ? 'Fechar' : 'Menu'}</span>
          </button>
        </div>
        {aberto && (
          <div id="menu-celular" className="max-h-[calc(100dvh-60px-var(--faixa))] overflow-y-auto border-t border-ink-700 bg-ink-900">
            <div className="px-4 py-5 pl-8">
              <Menu_ alertas={alertas} aoEscolher={() => setAberto(false)} />
            </div>
            <Pessoa />
          </div>
        )}
      </header>

      <main className="min-w-0">
        <div className="mx-auto w-full max-w-[1240px] px-5 py-8 sm:px-8 lg:px-12">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
