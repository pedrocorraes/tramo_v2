import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LoaderCircle, TriangleAlert } from 'lucide-react';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useTitulo } from '../lib/titulo';
import { Logo } from '../components/Logo';
import { Versao } from '../components/Versao';

/**
 * A escada de planos: três degraus que sobem, desenhados como numa prancha, com a linha de medida de cada degrau.
 * É o "tramo" do nome (o trecho de escada entre dois patamares) e, ao mesmo tempo, a ordem dos planos.
 * O traço se desenha uma vez, quando a tela abre.
 */
function EscadaDePlanos() {
  const degraus = [
    { x: 40, topo: 232, nome: 'Basic' },
    { x: 200, topo: 162, nome: 'Pro' },
    { x: 360, topo: 92, nome: 'Premium' },
  ];
  return (
    <svg viewBox="32 72 504 270" className="h-auto w-full max-w-[520px]" role="img" aria-label="Três degraus de escada: Basic, Pro e Premium">
      <g fill="none" strokeLinecap="square">
        {/* os degraus */}
        <path
          d="M40 300 V232 H200 V162 H360 V92 H520 V300 Z"
          pathLength={1}
          className="animate-desenhar"
          stroke="rgb(var(--tramo-400))"
          strokeWidth={1.5}
          strokeDasharray={1}
          fill="rgb(var(--tramo-400) / 0.05)"
        />
        {/* a divisão entre degraus */}
        <path d="M200 232 V300 M360 162 V300" stroke="rgb(var(--tramo-400) / 0.35)" strokeWidth={1} strokeDasharray="3 5" />
        {/* a cota de cada degrau, abaixo da base */}
        {degraus.map((d) => (
          <g key={d.nome} stroke="rgb(var(--paper-500))" strokeWidth={1}>
            <path d={`M${d.x} 322 H${d.x + 160}`} />
            <path d={`M${d.x} 308 V332 M${d.x + 160} 308 V332`} stroke="rgb(var(--ink-600))" />
            <path d={`M${d.x - 4} 326 L${d.x + 4} 318 M${d.x + 156} 326 L${d.x + 164} 318`} stroke="rgb(var(--tramo-300))" />
          </g>
        ))}
      </g>
      {/* nome de cada degrau, em cima dele */}
      {degraus.map((d) => (
        <text
          key={d.nome}
          x={d.x + 14}
          y={d.topo + 30}
          fill="rgb(var(--paper-100))"
          style={{ font: '600 15px "Barlow Condensed", sans-serif', letterSpacing: '0.14em', textTransform: 'uppercase' }}
        >
          {d.nome}
        </text>
      ))}
    </svg>
  );
}

function ErroDeEntrada({ texto }: { texto: string }) {
  return (
    <p id="erro-login" role="alert" className="flex gap-2.5 rounded-lg border border-bad/40 bg-bad/10 px-3.5 py-3 text-[14px] text-bad">
      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      {texto}
    </p>
  );
}

export default function Login() {
  useTitulo('Entrar');
  const { usuario, expirou, entrar, entrarComCodigo } = useAuth();
  const navegar = useNavigate();
  const local = useLocation();
  const de = (local.state as { de?: string } | null)?.de || '/planos';

  const [user, setUser] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campoSenha = useRef<HTMLInputElement>(null);
  // senha certa e confirmação em duas etapas ligada: falta o código do celular
  const [bilhete, setBilhete] = useState<string | null>(null);
  const [codigo, setCodigo] = useState('');
  const [comReserva, setComReserva] = useState(false);
  const campoCodigo = useRef<HTMLInputElement>(null);

  if (usuario) return <Navigate to={de} replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setErro(null);
    setEnviando(true);
    try {
      const b = await entrar(user, senha);
      if (b) {
        setSenha('');
        setCodigo('');
        setComReserva(false);
        setBilhete(b);
        setEnviando(false);
        return;
      }
      navegar(de, { replace: true });
    } catch (ex) {
      setSenha('');
      setErro(ex instanceof ApiError ? ex.message : 'Não foi possível entrar. Tente de novo.');
      setEnviando(false);
      campoSenha.current?.focus();
    }
  }

  function voltarParaSenha(aviso: string | null) {
    setBilhete(null);
    setCodigo('');
    setErro(aviso);
    setEnviando(false);
  }

  async function enviarCodigo(e: FormEvent) {
    e.preventDefault();
    if (enviando || !bilhete) return;
    setErro(null);
    setEnviando(true);
    try {
      await entrarComCodigo(bilhete, codigo);
      navegar(de, { replace: true });
    } catch (ex) {
      if (ex instanceof ApiError && ex.code === 'TICKET-EXPIRED') return voltarParaSenha(ex.message);
      setCodigo('');
      setErro(ex instanceof ApiError ? ex.message : 'Não foi possível entrar. Tente de novo.');
      setEnviando(false);
      campoCodigo.current?.focus();
    }
  }

  return (
    <div className="min-h-[calc(100dvh-var(--faixa))] lg:grid lg:grid-cols-[1.15fr_1fr]">
      {/* o lado da marca: a prancheta */}
      <section className="prancheta relative hidden flex-col justify-between overflow-hidden border-r border-ink-700 bg-ink-900 p-12 lg:flex xl:p-16">
        <Logo className="h-9 w-auto self-start" />
        <div className="py-10">
          <EscadaDePlanos />
        </div>
        <div className="max-w-md">
          <p className="rotulo">Painel administrativo</p>
          <h1 className="mt-4 text-[40px] font-semibold leading-[1.05]">Planos, preços e assinaturas do Tramo.</h1>
          <p className="mt-4 text-paper-300">Aqui a equipe define o que cada plano inclui e acompanha quem assina.</p>
        </div>
      </section>

      {/* o formulário */}
      <section className="flex min-h-[calc(100dvh-var(--faixa))] items-center justify-center px-6 py-12 lg:min-h-0">
        <div className="w-full max-w-[380px]">
          <div className="mb-10 lg:hidden">
            <Logo className="h-8 w-auto" />
            <p className="rotulo mt-4">Painel administrativo</p>
          </div>

          <h2 className="text-[28px] leading-tight">{bilhete ? 'Confirme que é você' : 'Entrar'}</h2>
          <p className="mt-1.5 text-paper-300">
            {!bilhete
              ? 'Use o usuário e a senha do painel.'
              : comReserva
                ? 'Digite um dos códigos de reserva que você guardou. Cada um vale uma vez.'
                : 'Abra o aplicativo autenticador no celular e digite os 6 números que aparecem para o Tramo Painel.'}
          </p>

          {expirou && !erro && (
            <p role="status" className="mt-6 flex gap-2.5 rounded-lg border border-warn/40 bg-warn/10 px-3.5 py-3 text-[14px] text-warn">
              <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              Sua sessão acabou. Entre de novo para continuar.
            </p>
          )}

          {bilhete && (
            <form onSubmit={(e) => void enviarCodigo(e)} className="mt-8 space-y-5" noValidate>
              <div>
                <label htmlFor="codigo" className="mb-1.5 block font-medium text-paper-100">
                  {comReserva ? 'Código de reserva' : 'Código'}
                </label>
                <input
                  key={comReserva ? 'reserva' : 'aplicativo'}
                  id="codigo"
                  ref={campoCodigo}
                  name="codigo"
                  type="text"
                  inputMode={comReserva ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  autoFocus
                  required
                  maxLength={comReserva ? 12 : 7}
                  placeholder={comReserva ? 'XXXXX-XXXXX' : '000 000'}
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  aria-invalid={erro ? true : undefined}
                  aria-describedby={erro ? 'erro-login' : undefined}
                  className="campo num text-lg tracking-[0.2em]"
                />
              </div>
              {erro && <ErroDeEntrada texto={erro} />}
              <button type="submit" disabled={enviando || codigo.replace(/[\s-]/g, '').length < (comReserva ? 10 : 6)} className="botao-primario w-full">
                {enviando ? 'Conferindo…' : 'Confirmar'}
              </button>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <button type="button" onClick={() => voltarParaSenha(null)} className="inline-flex items-center gap-1.5 text-paper-500 hover:text-paper-50">
                  <ArrowLeft aria-hidden className="h-4 w-4" /> Voltar para a senha
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setComReserva((v) => !v);
                    setCodigo('');
                    setErro(null);
                  }}
                  className="text-paper-300 underline underline-offset-4 hover:text-paper-50"
                >
                  {comReserva ? 'Usar o aplicativo' : 'Estou sem o celular'}
                </button>
              </div>
              {comReserva && (
                <p className="text-sm text-paper-500">Não tem os códigos? Peça a outra pessoa da equipe que use “Perdeu o celular” na tela Usuários.</p>
              )}
            </form>
          )}

          <form onSubmit={enviar} className={bilhete ? 'hidden' : 'mt-8 space-y-5'} noValidate>
            <div>
              <label htmlFor="usuario" className="mb-1.5 block font-medium text-paper-100">
                Usuário
              </label>
              <input
                id="usuario"
                name="usuario"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                required
                value={user}
                onChange={(e) => setUser(e.target.value)}
                aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? 'erro-login' : undefined}
                className="campo"
              />
            </div>
            <div>
              <label htmlFor="senha" className="mb-1.5 block font-medium text-paper-100">
                Senha
              </label>
              <div className="relative">
                <input
                  id="senha"
                  ref={campoSenha}
                  name="senha"
                  type={verSenha ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  aria-invalid={erro ? true : undefined}
                  aria-describedby={erro ? 'erro-login' : undefined}
                  className="campo pr-12"
                />
                <button
                  type="button"
                  onClick={() => setVerSenha((v) => !v)}
                  aria-label={verSenha ? 'Esconder a senha' : 'Mostrar a senha'}
                  aria-pressed={verSenha}
                  className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-paper-500 transition-colors hover:text-paper-100"
                >
                  {verSenha ? <EyeOff aria-hidden className="h-[18px] w-[18px]" /> : <Eye aria-hidden className="h-[18px] w-[18px]" />}
                </button>
              </div>
            </div>

            {erro && !bilhete && <ErroDeEntrada texto={erro} />}

            <button type="submit" disabled={enviando || !user.trim() || !senha} className="botao-primario w-full">
              {enviando ? (
                <>
                  <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
                  Entrando…
                </>
              ) : (
                'Entrar'
              )}
            </button>
          </form>

          <p className="mt-8 text-sm text-paper-500">
            O acesso é só da equipe do Tramo. Não tem usuário? Peça a quem cuida do servidor: não há cadastro por aqui.
          </p>
          <Versao className="mt-6" />
        </div>
      </section>
    </div>
  );
}
