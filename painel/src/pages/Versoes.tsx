import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Aba, Abas, useAbas } from '../components/Abas';
import { BotaoCopiar } from '../components/BotaoCopiar';
import { Chip } from '../components/Chip';
import { useTitulo } from '../lib/titulo';
import { dataDaVersao, LUGARES, marcarVersaoVista, TIPOS, VERSOES, versaoEmTexto, type Mudanca } from '../lib/versoes';

function Item({ m }: { m: Mudanca }) {
  const tipo = TIPOS[m.tipo];
  return (
    <li className="border-t border-ink-700 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-medium text-paper-50">{m.titulo}</h3>
        <Chip tom={tipo.tom}>{tipo.nome}</Chip>
        {m.para && (
          <Link to={m.para} aria-label={`Abrir a tela: ${m.titulo}`} className="ml-auto text-sm text-tramo-300 underline-offset-4 hover:underline">
            Abrir
          </Link>
        )}
      </div>
      <p className="mt-0.5 text-sm text-paper-300">{m.texto}</p>
    </li>
  );
}

export default function Versoes() {
  useTitulo('O que mudou');
  const [atual, setAtual] = useAbas(VERSOES.map((v) => v.id));
  useEffect(marcarVersaoVista, []);

  return (
    <>
      <header>
        <p className="rotulo">Sistema</p>
        <h1 className="mt-1 text-[26px] leading-tight">O que mudou</h1>
      </header>
      <Abas rotulo="Versões" itens={VERSOES.map((v) => ({ id: v.id, nome: v.id }))} atual={atual} aoEscolher={setAtual} className="mt-2" />
      {VERSOES.map((v) => (
        <Aba key={v.id} ativa={v.id === atual} className="mt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <p className="text-paper-100">
              <span className="num mr-3 text-paper-500">{dataDaVersao(v.id)}</span>
              {v.resumo}
            </p>
            <BotaoCopiar texto={versaoEmTexto(v)} rotulo={`o texto da versão ${v.id}`} />
          </div>
          {LUGARES.map((l) => {
            const itens = v.mudancas.filter((m) => m.lugar === l.id);
            return (
              itens.length > 0 && (
                <section key={l.id} className="mt-4">
                  <h2 className="rotulo mb-1.5">{l.nome}</h2>
                  <ul className="grid gap-x-10 lg:grid-cols-2">
                    {itens.map((m) => (
                      <Item key={m.titulo} m={m} />
                    ))}
                  </ul>
                </section>
              )
            );
          })}
        </Aba>
      ))}
    </>
  );
}
