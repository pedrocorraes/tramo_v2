import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Logo } from './Logo';
import { Shell } from './Shell';
import { TrocaDeSenha } from './TrocaDeSenha';

/**
 * Só deixa passar quem entrou. Quem não entrou vai para /entrar e, depois do login, volta para onde estava.
 * Quem entrou com senha temporária (dada por outra pessoa no painel) só vê a troca de senha; depois segue para onde ia.
 */
export function RequireAuth() {
  const { usuario, senhaTrocada, sair } = useAuth();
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
  return <Shell />;
}
