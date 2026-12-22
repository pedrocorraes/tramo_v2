import { Chip } from './Chip';
import { porMes, reais } from '../lib/format';
import type { Plan } from '../lib/api';

/** Selos de situação do plano, do mais importante ao menos. */
export function SelosDoPlano({ plano }: { plano: Plan }) {
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {plano.is_trial_plan && <Chip tom="marca">Teste grátis</Chip>}
      {plano.sellable ? (
        <Chip tom="ok">À venda</Chip>
      ) : plano.on_sale ? (
        <Chip tom="aviso">Falta publicar</Chip>
      ) : (
        <Chip>Fora de venda</Chip>
      )}
    </div>
  );
}

/** O preço em destaque: mensal; o anual logo abaixo, com o valor por mês e quanto economiza. */
export function Preco({ mensal, anual }: { mensal: number | null; anual: number | null }) {
  if (mensal === null && anual === null) {
    return <p className="mt-5 text-paper-500">Sem preço definido</p>;
  }
  const economia = mensal && anual ? Math.round((1 - anual / (mensal * 12)) * 100) : 0;
  return (
    <div className="mt-5">
      {mensal !== null ? (
        <p className="flex items-baseline gap-1.5">
          <span className="num text-[32px] font-medium leading-none text-paper-50">{reais(mensal)}</span>
          <span className="text-paper-500">por mês</span>
        </p>
      ) : null}
      {anual !== null && (
        <p className={mensal !== null ? 'mt-2 text-sm text-paper-300' : 'flex items-baseline gap-1.5'}>
          {mensal !== null ? (
            <>
              ou <span className="num text-paper-100">{reais(anual)}</span> por ano
              <span className="text-paper-500">
                {' '}
                ({reais(porMes(anual))} por mês{economia > 0 ? `, ${economia}% a menos` : ''})
              </span>
            </>
          ) : (
            <>
              <span className="num text-[32px] font-medium leading-none text-paper-50">{reais(anual)}</span>
              <span className="text-paper-500">por ano</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}
