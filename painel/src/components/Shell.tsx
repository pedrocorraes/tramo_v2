import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { FileClock, HardDrive, KeyRound, Layers, ListChecks, LogOut, Mail, Menu, Plug, Receipt, ScrollText, Settings, TicketPercent, TriangleAlert, Users, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Dialogo } from './Dialogo';
import { Logo, Simbolo } from './Logo';
import { TrocaDeSenha } from './TrocaDeSenha';
import { Versao } from './Versao';

interface Item {
  nome: string;
  icone: LucideIcon;
  /** Sem `para` = a tela ainda não existe; o item aparece apagado, com o aviso "em breve". */
  para?: string;
}

// O menu já mostra o painel inteiro que a API permite, para quem usa saber o que vem. Só "Faturas" (soltas, fora da assinatura) ainda não existe.
const GRUPOS: { grupo: string; itens: Item[] }[] = [
  { grupo: 'Começar', itens: [{ nome: 'Assistente de configuração', icone: ListChecks, para: '/assistente' }] },
  { grupo: 'Catálogo', itens: [{ nome: 'Planos e pacotes', icone: Layers, para: '/planos' }] },
  {
    grupo: 'Cobrança',
    itens: [
      { nome: 'Assinaturas', icone: Receipt, para: '/assinaturas' },
      { nome: 'Cupons', icone: TicketPercent, para: '/cupons' },
      { nome: 'Faturas', icone: FileClock },
      { nome: 'Financeiro', icone: TriangleAlert, para: '/financeiro' },
    ],
  },
  {
    grupo: 'Sistema',
    itens: [
      { nome: 'Usuários', icone: Users, para: '/usuarios' },
      { nome: 'Integrações', icone: Plug, para: '/integracoes' },
      { nome: 'E-mails', icone: Mail, para: '/emails' },
      { nome: 'Auditoria', icone: ScrollText, para: '/auditoria' },
      { nome: 'Armazenamento e backup', icone: HardDrive, para: '/armazenamento' },
      { nome: 'Configurações', icone: Settings, para: '/configuracoes' },
    ],
  },
];

function Menu_({ aoEscolher }: { aoEscolher?: () => void }) {
  return (
    <nav aria-label="Seções do painel" className="space-y-7">
      {GRUPOS.map((g) => (
        <div key={g.grupo}>
          <p className="rotulo px-3">{g.grupo}</p>
          <ul className="mt-2.5 space-y-0.5">
            {g.itens.map((i) => {
              const Icone = i.icone;
              return (
              <li key={i.nome}>
                {i.para ? (
                  <NavLink
                    to={i.para}
                    onClick={aoEscolher}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                        isActive ? 'bg-ink-800 text-paper-50' : 'text-paper-300 hover:bg-ink-850 hover:text-paper-50'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {/* a marca do item atual: a linha de chamada da cota, na borda do menu */}
                        <span aria-hidden className={`absolute -left-4 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-tramo-400 transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`} />
                        <Icone aria-hidden className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-tramo-400' : 'text-paper-500 group-hover:text-paper-300'}`} />
                        <span className="font-medium">{i.nome}</span>
                      </>
                    )}
                  </NavLink>
                ) : (
                  <span aria-disabled="true" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-paper-500">
                    <Icone aria-hidden className="h-[18px] w-[18px] shrink-0 text-ink-600" />
                    <span className="font-medium">{i.nome}</span>
                    <span className="ml-auto rounded border border-ink-700 px-1.5 py-1 font-label text-[11px] font-semibold uppercase leading-none tracking-[0.1em] text-paper-500">
                      em breve
                    </span>
                  </span>
                )}
              </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Pessoa() {
  const { usuario, sair } = useAuth();
  const [trocar, setTrocar] = useState(false);
  const [trocou, setTrocou] = useState(false);
  if (!usuario) return null;
  const iniciais = usuario.nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return (
    <div className="border-t border-ink-700 p-4">
      <div className="flex items-center gap-3 px-1">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-700 font-label text-[15px] font-semibold tracking-wide text-paper-50">
          {iniciais || '?'}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium text-paper-50">{usuario.nome}</p>
          <p className="num truncate text-xs text-paper-500">{usuario.username}</p>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        <button type="button" onClick={() => { setTrocou(false); setTrocar(true); }} className="botao-discreto w-full">
          <KeyRound aria-hidden className="h-4 w-4" />
          Trocar senha
        </button>
        <button type="button" onClick={() => void sair()} className="botao-discreto w-full">
          <LogOut aria-hidden className="h-4 w-4" />
          Sair
        </button>
      </div>
      <Versao className="mt-3 px-1" />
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
    </div>
  );
}

export function Shell() {
  const [aberto, setAberto] = useState(false);
  const { pathname } = useLocation();

  // no celular o menu fecha ao trocar de tela e com a tecla Esc
  useEffect(() => setAberto(false), [pathname]);
  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aberto]);

  return (
    <div className="min-h-[calc(100dvh-var(--faixa))] lg:grid lg:grid-cols-[264px_1fr]">
      {/* barra lateral (computador) */}
      <aside className="sticky top-[var(--faixa)] hidden h-[calc(100dvh-var(--faixa))] flex-col border-r border-ink-700 bg-ink-900 lg:flex">
        <div className="px-7 pb-6 pt-7">
          <Logo className="h-8 w-auto" />
          <p className="rotulo mt-4">Painel administrativo</p>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-2">
          <Menu_ />
        </div>
        <Pessoa />
      </aside>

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
              <Menu_ aoEscolher={() => setAberto(false)} />
            </div>
            <Pessoa />
          </div>
        )}
      </header>

      <main className="min-w-0">
        <div className="mx-auto w-full max-w-[1120px] px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
