import { useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, Power, PowerOff, ShieldCheck, Smartphone } from 'lucide-react';
import { ApiError, createUser, getTwoFactorPolicy, listUsers, resetUserPassword, resetUserTwoFactor, setTwoFactorPolicy, updateUser, type UsuarioComSenha, type UsuarioDoPainel } from '../lib/api';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { BotaoCopiar } from '../components/BotaoCopiar';
import { Chip } from '../components/Chip';
import { Dialogo } from '../components/Dialogo';
import { ErroTela, Esqueleto } from '../components/Estados';
import { Interruptor } from '../components/Interruptor';
import { ListaEmPaginas } from '../components/Paginas';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

type Acao = { tipo: 'novo' } | { tipo: 'senha' | 'celular' | 'desativar' | 'reativar' | 'nome'; u: UsuarioDoPainel };

export default function Users() {
  useTitulo('Usuários');
  const lista = useAsync((s) => listUsers(s), 'usuarios');
  const [acao, setAcao] = useState<Acao | null>(null);
  const usuarios = lista.data;
  const fechar = () => setAcao(null);
  const feito = () => {
    lista.recarregar();
  };

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className="rotulo">Sistema</p>
          <h1 className="mt-2 text-[26px] leading-tight">Usuários</h1>
          <p className="mt-1 max-w-3xl text-paper-300">
            Quem entra neste painel. Todos podem tudo. O usuário novo recebe uma senha temporária, mostrada uma vez aqui, e troca a senha no primeiro
            acesso.
          </p>
        </div>
        <button type="button" onClick={() => setAcao({ tipo: 'novo' })} className="botao-primario">
          <Plus aria-hidden className="h-4 w-4" /> Novo usuário
        </button>
      </header>

      <ExigirDeTodos versao={usuarios} />

      <div className="mt-4">
        {lista.loading && !usuarios ? (
          <Esqueleto className="h-40 w-full" />
        ) : lista.error ? (
          <ErroTela erro={lista.error} aoTentar={lista.recarregar} />
        ) : (
          usuarios && (
            <ListaEmPaginas nome="usuarios" itens={usuarios}>
              {(u) => (
                <li key={u.id} className={`grid gap-x-6 gap-y-3 px-5 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-center ${u.active ? '' : 'opacity-70'}`}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-paper-50">
                      <span className="truncate">{u.display_name || u.username}</span>
                      {u.is_me && <Chip tom="marca">Você</Chip>}
                      {!u.active ? <Chip>Desativado</Chip> : u.must_change_password ? <Chip tom="aviso">Senha temporária</Chip> : null}
                      {u.two_factor && (
                        <span title="Usa a confirmação em duas etapas" className="inline-flex items-center gap-1 text-[13px] font-normal text-ok">
                          <ShieldCheck aria-hidden className="h-4 w-4" /> Duas etapas
                        </span>
                      )}
                    </p>
                    <p className="num truncate text-[13px] text-paper-500">{u.username}</p>
                  </div>
                  <p className="text-sm text-paper-300">
                    {u.active ? (u.last_login_at ? `Último acesso ${dataHora(u.last_login_at)}` : 'Ainda não entrou') : `Desativado em ${dataHora(u.deactivated_at)}`}
                    <span className="block text-paper-500">
                      Criado em {dataHora(u.created_at)}
                      {u.created_by ? ` por ${u.created_by}` : ' (linha de comando)'}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2 md:justify-end">
                    <button type="button" onClick={() => setAcao({ tipo: 'nome', u })} className="botao-discreto px-3" aria-label={`Mudar o nome de ${u.username}`}>
                      <Pencil aria-hidden className="h-4 w-4" /> Nome
                    </button>
                    {!u.is_me && u.active && (
                      <button type="button" onClick={() => setAcao({ tipo: 'senha', u })} className="botao-discreto px-3">
                        <KeyRound aria-hidden className="h-4 w-4" /> Senha temporária
                      </button>
                    )}
                    {!u.is_me && u.active && u.two_factor && (
                      <button type="button" onClick={() => setAcao({ tipo: 'celular', u })} className="botao-discreto px-3">
                        <Smartphone aria-hidden className="h-4 w-4" /> Perdeu o celular
                      </button>
                    )}
                    {!u.is_me &&
                      (u.active ? (
                        <button type="button" onClick={() => setAcao({ tipo: 'desativar', u })} className="botao-discreto px-3">
                          <PowerOff aria-hidden className="h-4 w-4" /> Desativar
                        </button>
                      ) : (
                        <button type="button" onClick={() => setAcao({ tipo: 'reativar', u })} className="botao-discreto px-3">
                          <Power aria-hidden className="h-4 w-4" /> Reativar
                        </button>
                      ))}
                  </div>
                </li>
              )}
            </ListaEmPaginas>
          )
        )}
      </div>

      <Dialogo aberto={acao?.tipo === 'novo'} aoFechar={fechar} titulo="Novo usuário">
        <NovoUsuario aoFechar={fechar} aoCriar={feito} />
      </Dialogo>
      <Dialogo aberto={acao?.tipo === 'senha'} aoFechar={fechar} titulo="Gerar senha temporária">
        {acao?.tipo === 'senha' && <NovaSenha u={acao.u} aoFechar={fechar} aoGerar={feito} />}
      </Dialogo>
      <Dialogo aberto={acao?.tipo === 'celular'} aoFechar={fechar} titulo="Desligar as duas etapas">
        {acao?.tipo === 'celular' && <PerdeuCelular u={acao.u} aoFechar={fechar} aoMudar={feito} />}
      </Dialogo>
      <Dialogo aberto={acao?.tipo === 'desativar' || acao?.tipo === 'reativar'} aoFechar={fechar} titulo={acao?.tipo === 'reativar' ? 'Reativar usuário' : 'Desativar usuário'}>
        {acao && (acao.tipo === 'desativar' || acao.tipo === 'reativar') && <Ativar u={acao.u} ativar={acao.tipo === 'reativar'} aoFechar={fechar} aoMudar={feito} />}
      </Dialogo>
      <Dialogo aberto={acao?.tipo === 'nome'} aoFechar={fechar} titulo="Mudar o nome">
        {acao?.tipo === 'nome' && <MudarNome u={acao.u} aoFechar={fechar} aoMudar={feito} />}
      </Dialogo>
    </>
  );
}

/** A senha temporária, mostrada uma vez, com o que fazer com ela. */
function SenhaMostrada({ r, aoFechar }: { r: UsuarioComSenha; aoFechar: () => void }) {
  return (
    <div className="space-y-4">
      <p className="text-paper-100">
        Passe para <strong className="font-medium">{r.user.display_name}</strong> o login e a senha temporária abaixo, por um meio seguro. No primeiro
        acesso, a pessoa troca a senha.
      </p>
      <dl className="cartao space-y-3 p-4">
        <div>
          <dt className="rotulo">Login</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-3">
            <span className="num text-paper-50">{r.user.username}</span>
            <BotaoCopiar texto={r.user.username} rotulo="o login" />
          </dd>
        </div>
        <div>
          <dt className="rotulo">Senha temporária</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-3">
            <code className="num rounded bg-ink-950 px-2 py-1 text-lg text-paper-50">{r.temporary_password}</code>
            <BotaoCopiar texto={r.temporary_password} rotulo="a senha temporária" />
          </dd>
        </div>
      </dl>
      <p className="text-sm text-warn">Esta senha não aparece de novo. Se perder, gere outra.</p>
      <button type="button" onClick={aoFechar} className="botao-primario w-full">
        Já passei, fechar
      </button>
    </div>
  );
}

function NovoUsuario({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: () => void }) {
  const [login, setLogin] = useState('');
  const [nome, setNome] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criado, setCriado] = useState<UsuarioComSenha | null>(null);
  const loginLimpo = login.trim().toLowerCase();
  const loginOk = /^[a-z0-9._-]{3,60}$/.test(loginLimpo);
  const pronto = loginOk && nome.trim() !== '';

  async function criar() {
    if (!pronto) return;
    setEnviando(true);
    setErro(null);
    try {
      setCriado(await createUser(loginLimpo, nome.trim()));
      aoCriar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui criar o usuário.'));
    } finally {
      setEnviando(false);
    }
  }

  if (criado) return <SenhaMostrada r={criado} aoFechar={aoFechar} />;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void criar();
      }}
    >
      <label className="block">
        <span className="rotulo block">Nome da pessoa</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="Maria Silva" className="campo mt-2 w-full" />
      </label>
      <label className="block">
        <span className="rotulo block">Login</span>
        <input
          value={login}
          onChange={(e) => setLogin(e.target.value.toLowerCase())}
          maxLength={60}
          autoComplete="off"
          spellCheck={false}
          placeholder="maria.silva"
          className={`campo num mt-2 w-full ${login && !loginOk ? 'border-bad' : ''}`}
        />
        <span className={`mt-1.5 block text-sm ${login && !loginOk ? 'text-bad' : 'text-paper-500'}`}>
          De 3 a 60 caracteres: letras minúsculas sem acento, números, ponto, hífen ou sublinhado. Não muda depois.
        </span>
      </label>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="submit" disabled={enviando || !pronto} className="botao-primario">
          {enviando ? 'Criando…' : 'Criar usuário'}
        </button>
      </div>
    </form>
  );
}

function NovaSenha({ u, aoFechar, aoGerar }: { u: UsuarioDoPainel; aoFechar: () => void; aoGerar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [gerada, setGerada] = useState<UsuarioComSenha | null>(null);

  async function gerar() {
    setEnviando(true);
    setErro(null);
    try {
      setGerada(await resetUserPassword(u.id));
      aoGerar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gerar a senha.'));
    } finally {
      setEnviando(false);
    }
  }

  if (gerada) return <SenhaMostrada r={gerada} aoFechar={aoFechar} />;
  return (
    <div className="space-y-4">
      <p className="text-paper-100">
        Para quando <strong className="font-medium">{u.display_name || u.username}</strong> esqueceu a senha. A senha atual deixa de valer, a pessoa sai de
        onde estiver logada e troca a senha no próximo acesso.
      </p>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={() => void gerar()} disabled={enviando} className="botao-primario">
          {enviando ? 'Gerando…' : 'Gerar senha temporária'}
        </button>
      </div>
    </div>
  );
}

/** Exigir a confirmação em duas etapas de todos. Só quem já usa consegue ligar (o servidor confere). */
function ExigirDeTodos({ versao }: { versao: unknown }) {
  const regra = useAsync((s) => getTwoFactorPolicy(s), 'regra-duas-etapas');
  const { recarregar } = regra;
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // a contagem de quem falta muda quando a lista muda
  useEffect(() => {
    if (versao) recarregar();
  }, [versao, recarregar]);
  const r = regra.data;
  if (!r) return regra.error ? <p className="mt-4 text-sm text-warn">Não foi possível consultar a regra das duas etapas.</p> : <Esqueleto className="mt-5 h-16 w-full" />;
  async function mudar(exigir: boolean) {
    setEnviando(true);
    setErro(null);
    try {
      await setTwoFactorPolicy(exigir);
      recarregar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
    } finally {
      setEnviando(false);
    }
  }
  const faltam =
    r.users_without === 0
      ? 'Todos já usam.'
      : `${r.users_without === 1 ? '1 pessoa ainda não usa' : `${r.users_without} pessoas ainda não usam`}${r.required ? r.users_without === 1 ? ' e vai ligar no próximo acesso' : ' e vão ligar no próximo acesso' : ''}.`;
  return (
    <div className="cartao mt-5 px-5 py-3">
      <Interruptor
        marcado={r.required}
        desligado={enviando}
        aoMudar={(v) => void mudar(v)}
        apoio={`Além da senha, um código que aparece no celular. ${faltam}`}
      >
        Exigir a confirmação em duas etapas de todos
      </Interruptor>
      {erro && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}

function PerdeuCelular({ u, aoFechar, aoMudar }: { u: UsuarioDoPainel; aoFechar: () => void; aoMudar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function confirmar() {
    setEnviando(true);
    setErro(null);
    try {
      await resetUserTwoFactor(u.id);
      aoMudar();
      aoFechar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
      setEnviando(false);
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-paper-100">
        Para quando <strong className="font-medium">{u.display_name || u.username}</strong> perdeu ou trocou o celular e não tem um código de reserva. A pessoa
        sai de onde estiver logada, entra só com a senha e liga a confirmação de novo no aparelho novo.
      </p>
      <p className="text-sm text-warn">Confirme antes, por telefone ou pessoalmente, que o pedido é mesmo dela.</p>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={() => void confirmar()} disabled={enviando} className="botao-primario">
          {enviando ? 'Desligando…' : 'Desligar as duas etapas'}
        </button>
      </div>
    </div>
  );
}

function Ativar({ u, ativar, aoFechar, aoMudar }: { u: UsuarioDoPainel; ativar: boolean; aoFechar: () => void; aoMudar: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function confirmar() {
    setEnviando(true);
    setErro(null);
    try {
      await updateUser(u.id, { active: ativar });
      aoMudar();
      aoFechar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
      setEnviando(false);
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-paper-100">
        {ativar ? (
          <>
            <strong className="font-medium">{u.display_name || u.username}</strong> volta a entrar com a senha que tinha. Se não lembrar, gere uma senha
            temporária depois.
          </>
        ) : (
          <>
            <strong className="font-medium">{u.display_name || u.username}</strong> sai na hora de onde estiver logado e não consegue mais entrar. O histórico
            fica na auditoria, e dá para reativar depois.
          </>
        )}
      </p>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="button" onClick={() => void confirmar()} disabled={enviando} className="botao-primario">
          {enviando ? 'Gravando…' : ativar ? 'Reativar' : 'Desativar'}
        </button>
      </div>
    </div>
  );
}

function MudarNome({ u, aoFechar, aoMudar }: { u: UsuarioDoPainel; aoFechar: () => void; aoMudar: () => void }) {
  const [nome, setNome] = useState(u.display_name);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pronto = nome.trim() !== '' && nome.trim() !== u.display_name;
  async function gravar() {
    if (!pronto) return;
    setEnviando(true);
    setErro(null);
    try {
      await updateUser(u.id, { display_name: nome.trim() });
      aoMudar();
      aoFechar();
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
      setEnviando(false);
    }
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void gravar();
      }}
    >
      <label className="block">
        <span className="rotulo block">Nome de {u.username}</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} className="campo mt-2 w-full" />
      </label>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={enviando} className="botao-discreto">
          Cancelar
        </button>
        <button type="submit" disabled={enviando || !pronto} className="botao-primario">
          {enviando ? 'Gravando…' : 'Gravar'}
        </button>
      </div>
    </form>
  );
}
