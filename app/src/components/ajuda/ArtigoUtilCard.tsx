import React, { useEffect, useState } from 'react';
import { Loader2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { ajudaRespostaService, AJUDA_OBSERVACAO_MAX, type MinhaRespostaAjuda } from '../../services/ajudaRespostaService.ts';

// Bloco 61 (decisões do Pedro, 13/12/2026): "Este artigo foi útil?" no fim de cada artigo da Central e na gaveta "Ajuda sobre
// esta tela". O Sim ou o Não grava na hora; depois, a observação: no Não, a caixa já aberta ("O que faltou neste artigo?"); no
// Sim, opcional ("Quer comentar algo?"). Quem volta ao artigo vê "Você respondeu…" e "Mudar". Sem o Bloco 61 no banco, ou se
// a leitura falhar, o cartão não aparece (nada quebra e nenhum erro aparece).

interface Props {
  artigo: string;
  /** o atualizado_em do cabeçalho do artigo: separa as respostas de antes e de depois de uma revisão */
  versao: string;
  compact?: boolean;
}

type Etapa = 'carregando' | 'oculto' | 'perguntar' | 'observar' | 'respondido';

const dataBr = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
};

const ArtigoUtilCard: React.FC<Props> = ({ artigo, versao, compact = false }) => {
  const { user, isLoading } = useAuth();
  const [etapa, setEtapa] = useState<Etapa>('carregando');
  const [resposta, setResposta] = useState<MinhaRespostaAjuda | null>(null);
  const [util, setUtil] = useState<boolean | null>(null);
  const [texto, setTexto] = useState('');
  const [caixaAberta, setCaixaAberta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [agradecer, setAgradecer] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    // só a equipe de um escritório responde (o convidado do portal não chega à Central)
    if (!user || user.role === 'guest') { setEtapa('oculto'); return; }
    let cancelado = false;
    setEtapa('carregando');
    ajudaRespostaService.minha(artigo).then((res) => {
      if (cancelado) return;
      if (!res.disponivel) { setEtapa('oculto'); return; }
      setResposta(res.data);
      setEtapa(res.data ? 'respondido' : 'perguntar');
    });
    return () => { cancelado = true; };
  }, [artigo, user, isLoading]);

  const votar = async (valor: boolean) => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    // a observação de antes fica (null = não mexe); a caixa abre com ela, para mudar se quiser
    const res = await ajudaRespostaService.responder(artigo, valor, null, versao || null);
    setEnviando(false);
    if (!res.success) { setErro(res.error || 'Não foi possível gravar a resposta. Tente de novo.'); return; }
    setUtil(valor);
    setTexto(resposta?.observacao ?? '');
    setCaixaAberta(!valor || !!resposta?.observacao);
    setResposta({ util: valor, observacao: resposta?.observacao ?? null, versao_artigo: versao || null, atualizado_em: new Date().toISOString() });
    setAgradecer(null);
    setEtapa('observar');
  };

  const enviarObservacao = async () => {
    if (enviando || util === null) return;
    if (texto.trim().length > AJUDA_OBSERVACAO_MAX) return;
    setEnviando(true);
    setErro(null);
    const res = await ajudaRespostaService.responder(artigo, util, texto.trim(), versao || null);
    setEnviando(false);
    if (!res.success) { setErro(res.error || 'Não foi possível gravar a observação. Tente de novo.'); return; }
    const obs = texto.trim() || null;
    setResposta({ util, observacao: obs, versao_artigo: versao || null, atualizado_em: new Date().toISOString() });
    setAgradecer(obs ? 'Recebemos a sua observação. Obrigado!' : 'Obrigado pela resposta.');
    setEtapa('respondido');
  };

  const mudar = () => {
    setErro(null);
    setAgradecer(null);
    setUtil(resposta?.util ?? null);
    setEtapa('perguntar');
  };

  if (etapa === 'oculto' || etapa === 'carregando') return null;

  const restante = AJUDA_OBSERVACAO_MAX - texto.trim().length;
  const botao = (valor: boolean) => {
    const marcado = etapa === 'perguntar' && resposta?.util === valor;
    return (
      <button
        type="button"
        onClick={() => votar(valor)}
        disabled={enviando}
        aria-pressed={marcado}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
          marcado ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-700 hover:border-primary-300 hover:text-primary-700'
        }`}
        data-ajuda-util={valor ? 'sim' : 'nao'}
      >
        {valor ? <ThumbsUp size={14} /> : <ThumbsDown size={14} />} {valor ? 'Sim' : 'Não'}
      </button>
    );
  };

  return (
    <section aria-label="Este artigo foi útil?" className={`rounded-xl border border-gray-200 p-4 ${compact ? 'mt-6' : 'mt-10'}`} data-ajuda-util-card={etapa}>
      {etapa === 'respondido' && resposta ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-700">
          {agradecer && <span className="font-semibold text-gray-900">{agradecer}</span>}
          <span>
            Você respondeu <strong>{resposta.util ? 'Sim' : 'Não'}</strong>
            {dataBr(resposta.atualizado_em) ? ` em ${dataBr(resposta.atualizado_em)}` : ''}
            {resposta.observacao ? ', com uma observação' : ''}.
          </span>
          <button type="button" onClick={mudar} className="font-semibold text-primary-600 hover:text-primary-700" data-ajuda-util-mudar>
            Mudar a resposta
          </button>
        </div>
      ) : etapa === 'perguntar' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-bold text-gray-900">Este artigo foi útil?</p>
          <div className="flex gap-2">{botao(true)}{botao(false)}</div>
          {enviando && <Loader2 size={14} className="animate-spin text-gray-400" />}
          {resposta && !enviando && (
            <button type="button" onClick={() => setEtapa('respondido')} className="text-sm font-medium text-gray-500 hover:text-gray-700">Cancelar</button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-gray-700">
            <span className="font-semibold text-gray-900">Obrigado pela resposta.</span>{' '}
            Você respondeu <strong>{util ? 'Sim' : 'Não'}</strong>.{' '}
            <button type="button" onClick={mudar} className="font-semibold text-primary-600 hover:text-primary-700">Mudar</button>
          </p>
          {caixaAberta ? (
            <>
              <label className="block text-sm font-semibold text-gray-700" htmlFor={`ajuda-obs-${artigo}`}>
                {util ? 'Quer comentar algo?' : 'O que faltou neste artigo?'}
                <span className="font-normal text-gray-500"> (opcional)</span>
              </label>
              <textarea
                id={`ajuda-obs-${artigo}`}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={3}
                maxLength={AJUDA_OBSERVACAO_MAX + 50}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                data-ajuda-util-texto
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs ${restante < 0 ? 'font-semibold text-red-600' : 'text-gray-500'}`}>
                  {texto.trim().length.toLocaleString('pt-BR')} / {AJUDA_OBSERVACAO_MAX.toLocaleString('pt-BR')}
                  {restante < 0 ? ' — passou do limite' : ''}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setAgradecer('Obrigado pela resposta.'); setEtapa('respondido'); }} disabled={enviando} className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50">
                    Agora não
                  </button>
                  <button type="button" onClick={enviarObservacao} disabled={enviando || restante < 0} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50" data-ajuda-util-enviar>
                    {enviando && <Loader2 size={14} className="animate-spin" />} Enviar
                  </button>
                </div>
              </div>
            </>
          ) : (
            <button type="button" onClick={() => setCaixaAberta(true)} className="text-sm font-semibold text-primary-600 hover:text-primary-700" data-ajuda-util-comentar>
              Quer comentar algo?
            </button>
          )}
        </div>
      )}
      {erro && <p className="mt-2 text-sm text-red-600" data-ajuda-util-erro>{erro}</p>}
      <p className="mt-2 text-xs text-gray-400">A resposta vai para a equipe do Tramo; ninguém do seu escritório vê.</p>
    </section>
  );
};

export default ArtigoUtilCard;
