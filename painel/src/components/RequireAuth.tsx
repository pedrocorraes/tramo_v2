import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { DuasEtapas } from './DuasEtapas';
import { Logo } from './Logo';
import { Shell } from './Shell';
import { TrocaDeSenha } from './TrocaDeSenha';

/**
 * Só deixa passar quem entrou. Quem não entrou vai para /entrar e, depois do login, volta para onde estava.
 * Quem entrou com senha temporária (dada por outra pessoa no painel) só vê a troca de senha; depois segue para onde ia.
 * O mesmo vale para quem ainda não ligou a confirmação em duas etapas, quando o painel exige de todos.
 */
export function RequireAuth() {
  const { usuario, senhaTrocada, duasEtapasLigada, sair } = useAuth();
  const local = useLocation();
  if (!usuario) return <Navigate to="/entrar" replace state={{ de: local.pathname + local.search }} />;
  if (usuario.trocarSenha)
    return (
      <main className="grid min-h-[calc(100dvh-var(--faixa))] place-items-center px-5 py-10">
        <div className="w-full max-w-md">
          <Logo className="h-8 w-auto" />
          <h1 className="mt-8 text-[28px] leading-tight">Troque a sua senha</h1>
          <p className="mt-2 text-paper-300">
            Olá, {usuario.nome}. Você entrou com uma senha temporária. Escolha a sua senha para continuar; a temporária deixa de valer.
          </p>
          <div className="cartao mt-6 p-6">
            <TrocaDeSenha login={usuario.username} aoTrocar={senhaTrocada} rotuloAtual="Senha temporária" />
          </div>
          <button type="button" onClick={() => void sair()} className="mt-4 text-sm text-paper-500 hover:text-paper-50">
            Sair sem trocar
          </button>
        </div>
      </main>
    );
  if (usuario.ligarDuasEtapas)
    return (
      <main className="grid min-h-[calc(100dvh-var(--faixa))] place-items-center px-5 py-10">
        <div className="w-full max-w-xl">
          <Logo className="h-8 w-auto" />
          <h1 className="mt-8 text-[28px] leading-tight">Ligue a confirmação em duas etapas</h1>
          <p className="mt-2 text-paper-300">Olá, {usuario.nome}. O painel passou a exigir essa confirmação de todos. Leva cerca de dois minutos.</p>
          <div className="cartao mt-6 p-6">
            <DuasEtapas aoConcluir={duasEtapasLigada} />
          </div>
          <button type="button" onClick={() => void sair()} className="mt-4 text-sm text-paper-500 hover:text-paper-50">
            Sair sem ligar
          </button>
        </div>
      </main>
    );
  return <Shell />;
}
