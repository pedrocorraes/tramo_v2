import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { dataHora, numero } from '../lib/format';
import { bytes, mega, ms, porcento, quantos, tempoLigado, useMedidor, type Periodo, type RedisMedido as Dados, type RedisNoAr, type TipoDeChave } from '../lib/medidor';
import { BarraDoMedidor } from './BarraDoMedidor';
import { ErroTela, Esqueleto } from './Estados';
import { Barra } from './Grafico';
import { Linhas } from './Linhas';

const TIPO: Record<TipoDeChave, [string, string]> = {
  sessoes: ['Sessões', 'Cada aparelho conectado ocupa uma ou duas'],
  bloqueios: ['Senhas erradas', 'Contagens e bloqueios de quem errou a senha'],
  limites: ['Limites de uso', 'Quantos pedidos cada endereço já fez'],
  contas: ['Dados de acesso', 'Papéis, códigos e recuperação de senha'],
  controle: ['Controle', 'Listas que o próprio sistema usa para achar e encerrar as sessões'],
  outros: ['Outros', 'O que não é de nenhum dos tipos acima'],
};
const COMANDO: Record<string, string> = {
  GET: 'Ler', MGET: 'Ler vários', SET: 'Gravar', SETEX: 'Gravar com prazo', PSETEX: 'Gravar com prazo', DEL: 'Apagar', UNLINK: 'Apagar', EXISTS: 'Conferir se existe', INCR: 'Contar', INCRBY: 'Contar',
  EXPIRE: 'Marcar o prazo', PEXPIRE: 'Marcar o prazo', TTL: 'Ver o prazo', PTTL: 'Ver o prazo', PING: 'Ver se responde', AUTH: 'Entrar com a senha', INFO: 'Ler os números', SLOWLOG: 'Ler os lentos', SCAN: 'Contar as chaves', SELECT: 'Escolher o banco', EVAL: 'Limpar as vencidas', SADD: 'Pôr na lista', SREM: 'Tirar da lista', SMEMBERS: 'Ler a lista',
};

/** O que precisa de atenção, em frases. Vazio = tudo em ordem. */
function avisos(r: RedisNoAr): string[] {
  const a: string[] = [];
  const cheio = r.memoria_limite ? r.memoria / r.memoria_limite : 0;
  if (cheio >= 0.75) a.push(`A memória do Redis está em ${porcento(cheio * 100)} do limite. Se encher, ele recusa gravações e ninguém consegue entrar no Tramo.`);
  if (r.gravacao_ok === false) a.push('O Redis não está conseguindo gravar em disco: se ele reiniciar, todos precisarão entrar de novo. Confira o espaço em disco.');
  if (r.descartadas) a.push(`${numero(r.descartadas)} ${r.descartadas === 1 ? 'chave foi descartada' : 'chaves foram descartadas'} por falta de memória.`);
  if (r.recusadas) a.push(`${numero(r.recusadas)} ${r.recusadas === 1 ? 'conexão foi recusada' : 'conexões foram recusadas'} por excesso.`);
  return a;
}

export function RedisMedido({ ativo }: { ativo: boolean }) {
  const [periodo, setPeriodo] = useState<Periodo>('1h');
  const [sobre, setSobre] = useState<number | null>(null);
  const { dados, trocando, erro, recarregar } = useMedidor<Dados>(`/redis?periodo=${periodo}`, ativo);

  if (!dados) return erro ? <ErroTela erro={erro} aoTentar={recarregar} /> : <Esqueleto className="h-96" />;

  const r = dados.redis.falha === null ? dados.redis : null;
  const g = { historico: dados.historico, sobre, aoPassar: setSobre };
  const problemas = r
    ? avisos(r)
    : [dados.redis.falha === 'senha' ? 'O Redis recusou a senha do medidor. Publique o sistema de novo para os dois usarem a mesma.' : 'O Redis não está respondendo. Sem ele, ninguém consegue entrar no Tramo. Confira em Desempenho e no servidor.'];
  const tipos = r?.tipos ? (Object.keys(TIPO) as TipoDeChave[]).map((t) => [t, r.tipos![t] ?? 0] as const).filter(([t, n]) => n > 0 || t !== 'outros') : [];
  const maiorTipo = Math.max(1, ...tipos.map(([, n]) => n));

  return (
    <div>
      <BarraDoMedidor periodo={periodo} aoMudar={setPeriodo} em={dados.em} erro={erro} assunto="redis">
        {r && (
          <p className="text-sm text-paper-300">
            Versão {r.versao ?? '—'} · ligado há {tempoLigado(r.ligado_ha)}
          </p>
        )}
      </BarraDoMedidor>
      {problemas.length > 0 && (
        <ul role="alert" className="cartao mb-3 space-y-1 border-warn/40 px-4 py-3 text-sm text-paper-100">
          {problemas.map((t) => (
            <li key={t} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              {t}
            </li>
          ))}
        </ul>
      )}
      <div aria-busy={trocando} className={`grid gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${trocando ? 'opacity-60' : ''}`}>
        <Linhas titulo="Memória" agora={r ? bytes(r.memoria) : '—'} linhas={[{ serie: 'usada', nome: 'Memória' }]} formato={mega} minimo={2} nota={r?.memoria_limite ? `${porcento((100 * r.memoria) / r.memoria_limite)} do limite de ${bytes(r.memoria_limite)}` : 'Sem limite definido'} {...g} />
        <Linhas titulo="Chaves guardadas" agora={r ? numero(r.chaves) : '—'} linhas={[{ serie: 'chaves', nome: 'Chaves' }]} formato={quantos} minimo={10} nota={r ? `${numero(r.vencidas ?? 0)} já venceram e saíram sozinhas` : undefined} {...g} />
        <Linhas titulo="Tempo de resposta" agora={ms(r?.resposta ?? null)} linhas={[{ serie: 'resposta', nome: 'Resposta' }]} formato={ms} minimo={2} nota="Uma pergunta simples, a cada 10 segundos" {...g} />
        <Linhas titulo="Comandos por segundo" agora={quantos(r?.por_segundo ?? null)} linhas={[{ serie: 'por_segundo', nome: 'Comandos' }]} formato={quantos} minimo={5} nota="Tudo o que a API pede a ele" {...g} />
        <Linhas titulo="Aproveitamento" agora={porcento(r?.aproveitamento ?? r?.aproveitamento_total ?? null)} linhas={[{ serie: 'aproveitamento', nome: 'Aproveitamento' }]} formato={porcento} maximo={100} nota="Das buscas, quantas acharam o que queriam" {...g} />
        <Linhas titulo="Conexões" agora={quantos(r?.conexoes ?? null)} linhas={[{ serie: 'conexoes', nome: 'Conexões' }]} formato={quantos} minimo={5} nota={r?.esperando ? `${numero(r.esperando)} esperando` : 'Ligações abertas agora'} {...g} />
      </div>

      {r && (
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <section className="cartao px-4 py-2.5">
            <h2 className="rotulo">O que está guardado</h2>
            {tipos.length === 0 ? (
              <p className="mt-2 text-sm text-paper-500">A contagem sai em alguns segundos.</p>
            ) : (
              <ul className="mt-1.5 space-y-0.5 text-sm">
                {tipos.map(([t, n]) => (
                  <li key={t} title={TIPO[t][1]} className="grid grid-cols-[130px_minmax(0,1fr)_56px] items-center gap-3">
                    <span className="text-paper-100">{TIPO[t][0]}</span>
                    <Barra fracao={n / maiorTipo} />
                    <span className="num text-right">{numero(n)}</span>
                  </li>
                ))}
              </ul>
            )}
            {r.tipos && !r.tipos.completo && <p className="mt-2 text-[12px] text-paper-500">Contagem parcial: há chaves demais para contar todas.</p>}
          </section>
          <section className="cartao px-4 py-2.5">
            <h2 className="rotulo">O que mais pedem a ele</h2>
            <ul className="mt-1.5 space-y-0.5 text-sm">
              {r.comandos.slice(0, 5).map((c) => (
                <li key={c.comando} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-paper-100">
                    {COMANDO[c.comando] ?? c.comando} {COMANDO[c.comando] && <span className="num text-[12px] text-paper-500">{c.comando}</span>}
                  </span>
                  <span className="num whitespace-nowrap text-paper-300">
                    {numero(c.vezes)} vezes
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="cartao px-4 py-2.5">
            <h2 className="rotulo">Segurança dos dados</h2>
            <ul className="mt-1.5 space-y-0.5 text-sm text-paper-300">
              <li>{r.grava_em_disco ? `Grava tudo em disco${r.tamanho_em_disco ? ` (${bytes(r.tamanho_em_disco)})` : ''}: se reiniciar, ninguém sai do sistema.` : 'Não grava em disco: se reiniciar, todos precisam entrar de novo.'}</li>
              <li>Maior uso de memória até hoje: {bytes(r.memoria_maior)}.</li>
              <li>
                {r.lentos.length === 0 ? 'Nenhum pedido lento registrado.' : `Último pedido lento: ${r.lentos[0].comando}, ${ms(r.lentos[0].ms)}, em ${dataHora(new Date(r.lentos[0].em * 1000).toISOString())}.`}
              </li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
