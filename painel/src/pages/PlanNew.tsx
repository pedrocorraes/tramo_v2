import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ApiError, createPlan, type NovoPlano } from '../lib/api';
import { PASSOS } from '../lib/passos';
import { useSku } from '../lib/useSku';
import { useTitulo } from '../lib/titulo';
import { CampoSku } from '../components/editor/CampoSku';
import { Passos } from '../components/editor/Passos';

const CODIGO = /^[a-z][a-z0-9_-]{1,39}$/;

/** "Plano Pro Plus" vira "plano-pro-plus": sem acento, minúsculas, só letras, números e hífen. */
function sugerirCodigo(nome: string): string {
  const base = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return /^[a-z]/.test(base) ? base : base ? `p-${base}`.slice(0, 40) : '';
}

/** Passo 1 do cadastro: quem é o plano e qual serviço dele no Bling. O Bling é consultado antes de deixar avançar. */
export default function PlanNew() {
  useTitulo('Novo plano');
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<'plan' | 'pack'>('plan');
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigoMexido, setCodigoMexido] = useState(false);
  const [mensal, setMensal] = useState(true);
  const [anual, setAnual] = useState(true);
  const [skuM, setSkuM] = useState('');
  const [skuA, setSkuA] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroCodigo, setErroCodigo] = useState<string | null>(null);

  const [estM, tentarM] = useSku(mensal ? skuM : '', undefined, null);
  const [estA, tentarA] = useSku(anual ? skuA : '', undefined, null);

  const rotulo = tipo === 'pack' ? 'pacote' : 'plano';
  const erroNome = nome.trim() === '' ? 'Dê um nome.' : nome.trim().length > 80 ? 'O nome pode ter até 80 caracteres.' : null;
  const erroDoCodigo = !CODIGO.test(codigo) ? 'Use letras minúsculas, números, - e _, começando por letra (de 2 a 40 caracteres).' : erroCodigo;
  const iguais = mensal && anual && skuM.trim() !== '' && skuM.trim().toLowerCase() === skuA.trim().toLowerCase();
  const pronto =
    !erroNome &&
    !erroDoCodigo &&
    (mensal || anual) &&
    (!mensal || estM.tipo === 'ok') &&
    (!anual || estA.tipo === 'ok') &&
    !iguais;

  const dicaAvancar = useMemo(() => {
    if (!mensal && !anual) return 'Escolha ao menos um ciclo de venda.';
    if ((mensal && estM.tipo !== 'ok') || (anual && estA.tipo !== 'ok')) return 'Falta o SKU de cada ciclo, conferido no Bling.';
    return null;
  }, [mensal, anual, estM.tipo, estA.tipo]);

  async function avancar() {
    if (!pronto || enviando) return;
    const corpo: NovoPlano = {
      code: codigo,
      name: nome.trim(),
      kind: tipo,
      bling_skus: { monthly: mensal ? skuM.trim() : null, annual: anual ? skuA.trim() : null },
    };
    setEnviando(true);
    setErro(null);
    try {
      await createPlan(corpo);
      navigate(`/planos/${encodeURIComponent(codigo)}/cadastro?passo=2`, { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DUP-PLAN') {
        setErroCodigo('Já existe um plano ou pacote com este código.');
        setCodigoMexido(true);
      } else {
        setErro(e instanceof Error ? e.message : 'Não consegui criar.');
      }
      setEnviando(false);
    }
  }

  return (
    <>
      <Link to="/planos" className="mb-3 inline-flex items-center gap-2 text-paper-300 transition-colors hover:text-paper-50">
        <ArrowLeft aria-hidden className="h-4 w-4" /> Planos e pacotes
      </Link>

      <header>
        <p className="rotulo">Cadastro, passo 1 de 4</p>
        <h1 className="mt-2 text-[26px] leading-tight">Novo {rotulo}</h1>
        <div className="mt-6">
          <Passos passos={PASSOS} atual={1} />
        </div>
      </header>

      <form
        className="mt-4 grid items-start gap-4 xl:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void avancar();
        }}
        noValidate
      >
        <section className="cartao p-5">
          <fieldset>
            <legend className="rotulo">O que é</legend>
            <div className="mt-4 flex flex-wrap gap-3">
              {(
                [
                  ['plan', 'Plano', 'O que o cliente assina: preço, limites e funções.'],
                  ['pack', 'Pacote extra', 'Comprado por cima de um plano: só soma limites.'],
                ] as const
              ).map(([valor, titulo, ajuda]) => (
                <label
                  key={valor}
                  className="flex min-w-[15rem] flex-1 cursor-pointer items-start gap-3 rounded-lg border border-ink-600 px-4 py-3 transition-colors hover:border-paper-500 has-[:checked]:border-tramo-400/70 has-[:checked]:bg-tramo-400/10"
                >
                  <input type="radio" name="tipo" className="mt-1 h-4 w-4 accent-tramo-400" checked={tipo === valor} onChange={() => setTipo(valor)} />
                  <span>
                    <span className="block text-paper-50">{titulo}</span>
                    <span className="block text-sm text-paper-500">{ajuda}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-4 grid gap-5 border-t border-ink-700 pt-4 sm:grid-cols-2">
            <div>
              <label htmlFor="novo-nome" className="rotulo block">
                Nome que o cliente vê
              </label>
              <input
                id="novo-nome"
                type="text"
                maxLength={80}
                autoComplete="off"
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  if (!codigoMexido) setCodigo(sugerirCodigo(e.target.value));
                }}
                className="campo mt-3"
              />
            </div>
            <div>
              <label htmlFor="novo-codigo" className="rotulo block">
                Código
              </label>
              <input
                id="novo-codigo"
                type="text"
                maxLength={40}
                autoComplete="off"
                spellCheck={false}
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value.toLowerCase());
                  setCodigoMexido(true);
                  setErroCodigo(null);
                }}
                aria-invalid={codigo !== '' && erroDoCodigo ? true : undefined}
                aria-describedby="novo-codigo-nota"
                className={`campo num mt-3 ${codigo !== '' && erroDoCodigo ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
              />
              <p id="novo-codigo-nota" className={`mt-2 text-sm ${codigo !== '' && erroDoCodigo ? 'text-bad' : 'text-paper-500'}`}>
                {codigo !== '' && erroDoCodigo ? erroDoCodigo : 'Não muda depois de criado.'}
              </p>
            </div>
          </div>
        </section>

        <section className="cartao p-5">
          <h2 className="text-xl">Serviço no Bling</h2>
          <p className="mt-1.5 max-w-2xl text-paper-300">
            A nota fiscal sai pelo serviço cadastrado no Bling, um por ciclo de venda. Cadastre o serviço lá primeiro e informe o código (SKU) aqui: a Tramo confere que ele existe, que é um serviço e que nenhum outro item usa. Sem isso o cadastro não avança.
          </p>

          <fieldset className="mt-4">
            <legend className="rotulo">Ciclos que este {rotulo} vende</legend>
            <div className="mt-4 flex flex-wrap gap-3">
              {(
                [
                  ['mensal', mensal, setMensal],
                  ['anual', anual, setAnual],
                ] as const
              ).map(([titulo, marcado, mudar]) => (
                <label
                  key={titulo}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-ink-600 px-3.5 py-2.5 text-paper-100 transition-colors hover:border-paper-500 has-[:checked]:border-tramo-400/70 has-[:checked]:bg-tramo-400/10 has-[:checked]:text-tramo-300"
                >
                  <input type="checkbox" className="h-4 w-4 accent-tramo-400" checked={marcado} onChange={(e) => mudar(e.target.checked)} />
                  {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-4 grid gap-4 border-t border-ink-700 pt-4 lg:grid-cols-2">
            {mensal && <CampoSku id="novo-sku-mensal" rotulo="SKU mensal" valor={skuM} aoMudar={setSkuM} estado={estM} aoTentar={tentarM} apoio="O serviço usado nas notas das cobranças mensais." />}
            {anual && (
              <CampoSku
                id="novo-sku-anual"
                rotulo="SKU anual"
                valor={skuA}
                aoMudar={setSkuA}
                estado={estA}
                aoTentar={tentarA}
                erro={iguais ? 'É o mesmo SKU do ciclo mensal. Cada ciclo tem o seu serviço no Bling.' : undefined}
                apoio="Serve a qualquer número de parcelas: a nota sai pelo valor que o cliente pagou."
              />
            )}
            {!mensal && !anual && <p className="text-paper-500">Escolha ao menos um ciclo de venda.</p>}
          </div>
        </section>

        {erro && (
          <p role="alert" className="xl:col-span-2 rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-[14px] text-bad">
            {erro}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4 xl:col-span-2">
          <button type="submit" disabled={!pronto || enviando} className="botao-primario">
            {enviando ? 'Criando…' : 'Criar e seguir para o preço'}
            {!enviando && <ArrowRight aria-hidden className="h-4 w-4" />}
          </button>
          {!pronto && dicaAvancar && <span className="text-sm text-paper-500">{dicaAvancar}</span>}
        </div>
      </form>
    </>
  );
}
