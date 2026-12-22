import { useState } from 'react';
import { ApiError, changePassword } from '../lib/api';

/** O que falta na senha nova, na ordem em que a pessoa resolve; vazio = pode enviar (o servidor ainda confere senha comum). */
function faltas(nova: string, login: string): string[] {
  const f: string[] = [];
  if (nova.length < 12) f.push('12 caracteres ou mais');
  if (!/[a-z]/.test(nova)) f.push('uma letra minúscula');
  if (!/[A-Z]/.test(nova)) f.push('uma maiúscula');
  if (!/[0-9]/.test(nova)) f.push('um número');
  if (!/[^A-Za-z0-9]/.test(nova)) f.push('um símbolo');
  if (login && nova.toLowerCase().includes(login.toLowerCase())) f.push('não conter o seu login');
  return f;
}

/** Senha atual, nova e a confirmação. `aoTrocar` roda depois que o servidor aceitou. */
export function TrocaDeSenha({ login, aoTrocar, rotuloAtual = 'Senha atual' }: { login: string; aoTrocar: () => void; rotuloAtual?: string }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirma, setConfirma] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const falta = faltas(nova, login);
  const diferente = confirma !== '' && confirma !== nova;
  const pronto = atual !== '' && falta.length === 0 && confirma === nova && nova !== atual;

  async function trocar() {
    if (!pronto) return;
    setEnviando(true);
    setErro(null);
    try {
      await changePassword(atual, nova);
      aoTrocar();
    } catch (e) {
      setErro(e instanceof ApiError && e.code === 'WRONG-PASSWORD' ? `A ${rotuloAtual.toLowerCase()} não confere.` : e instanceof Error ? e.message : 'Não consegui trocar a senha.');
      setEnviando(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void trocar();
      }}
    >
      <label className="block">
        <span className="rotulo block">{rotuloAtual}</span>
        <input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" className="campo mt-2 w-full" />
      </label>
      <label className="block">
        <span className="rotulo block">Senha nova</span>
        <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} autoComplete="new-password" className="campo mt-2 w-full" />
        <span className={`mt-1.5 block text-sm ${nova && falta.length ? 'text-warn' : 'text-paper-500'}`}>
          {nova && falta.length ? `Falta: ${falta.join(', ')}.` : 'Pelo menos 12 caracteres, com minúscula, maiúscula, número e símbolo.'}
        </span>
      </label>
      <label className="block">
        <span className="rotulo block">Repita a senha nova</span>
        <input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} autoComplete="new-password" className={`campo mt-2 w-full ${diferente ? 'border-bad' : ''}`} />
        {diferente && <span className="mt-1.5 block text-sm text-bad">As duas senhas novas estão diferentes.</span>}
        {!diferente && nova !== '' && nova === atual && <span className="mt-1.5 block text-sm text-warn">A senha nova precisa ser diferente da atual.</span>}
      </label>
      {erro && (
        <p role="alert" className="text-sm text-bad">
          {erro}
        </p>
      )}
      <button type="submit" disabled={enviando || !pronto} className="botao-primario w-full">
        {enviando ? 'Trocando…' : 'Trocar a senha'}
      </button>
    </form>
  );
}
