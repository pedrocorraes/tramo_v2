import React, { useEffect, useRef } from 'react';
import { Bar, XAxis, YAxis, CartesianGrid, Legend, Line, ComposedChart } from 'recharts';
import { Printer, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { useFluxoDeCaixa } from '../../hooks/useFluxoDeCaixa.ts';
import TramoLogo from '../../components/ui/TramoLogo.tsx';
import { COR_RECEITA, COR_DESPESA } from '../../utils/financeChartColors.ts';
import { formatStoredDay } from '../../utils/dateOnly.ts';

// ============================================================================
// "Exportar PDF" do Fluxo de Caixa (pedido do Pedro, 13/11/2026; ramo de revisão exportar-pdf). Uma folha A4 no padrão da
// impressão do briefing: o cabeçalho com a marca do escritório (a logo só com white_label no plano, como no briefing; sem ela,
// a do Tramo) e o nome do escritório, o título, o período e a data de emissão; os cartões, o gráfico e a tabela mês a mês com
// letra legível; o rodapé. Abre numa aba nova (/print/fluxo-de-caixa?ano=AAAA) e chama a impressão do navegador quando os
// dados chegam — a pessoa escolhe "Salvar como PDF". O texto sai como texto (não é uma foto da tela, como o botão antigo, que
// usava html2canvas). A conta é a mesma do relatório (useFluxoDeCaixa). Só o Sócio Titular e o Sócio-administrador (a página
// do Financeiro é deles; o banco também só lhes entrega os lançamentos).
// ============================================================================

const brl = (v: number | null | undefined) => (typeof v === 'number' ? `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '');
const cor = (v: number) => (v >= 0 ? 'text-green-700' : 'text-red-700');

const Cartao: React.FC<{ rotulo: string; valor: number; destaque?: boolean }> = ({ rotulo, valor, destaque }) => (
    <div className="rounded-md border border-gray-300 px-3 py-2">
        <p className="text-[9px] uppercase tracking-wide text-gray-500">{rotulo}</p>
        <p className={`mt-0.5 text-[13px] font-bold tabular-nums ${destaque ? cor(valor) : 'text-gray-900'}`}>{brl(valor)}</p>
    </div>
);

const FluxoDeCaixaPrint: React.FC = () => {
    const ano = Number(new URLSearchParams(window.location.search).get('ano')) || new Date().getFullYear();
    const { user } = useAuth();
    const { officeName, officeLogo } = useTheme();
    const { label: roleLabelOf } = useRoleLabels(); // 12/2026: os nomes dos papéis pela fonte única (utils/roleLabels), não fixos
    const podeVer = ['owner', 'admin'].includes(user?.role || '');
    const { fluxoData, totais, temForaDre, temAntesDoInicio, chartData, dataInicio, error, cfgError, retry, pronto } = useFluxoDeCaixa(ano);
    const imprimiu = useRef(false);

    useEffect(() => {
        document.title = `Fluxo de Caixa ${ano}${officeName ? ` — ${officeName}` : ''}`;
    }, [ano, officeName]);

    // imprime uma vez, quando os dados chegam (e as imagens — a logo — carregam)
    useEffect(() => {
        if (!podeVer || !pronto || imprimiu.current) return;
        imprimiu.current = true;
        const imgs = Array.from(document.images).filter((i) => !i.complete);
        Promise.all(imgs.map((i) => new Promise((r) => { i.onload = r; i.onerror = r; })))
            .then(() => setTimeout(() => window.print(), 300));
    }, [podeVer, pronto]);

    if (!podeVer) {
        return <div className="p-10 text-center text-sm text-gray-600">O Fluxo de Caixa é do {roleLabelOf('owner')} e do {roleLabelOf('admin')}.</div>;
    }

    const inicioDoAno = `${ano}-01-01`;
    const comeco = dataInicio && dataInicio > inicioDoAno && dataInicio <= `${ano}-12-31` ? dataInicio : inicioDoAno;
    const emitido = new Date().toLocaleDateString('pt-BR');

    return (
        <div className="min-h-screen bg-gray-100 print:bg-white">
            <style>{`@page { size: A4 portrait; margin: 12mm; } @media print { .fluxo-folha { box-shadow: none !important; margin: 0 !important; width: auto !important; padding: 0 !important; } }`}</style>
            {/* a barra da tela (não sai no papel) */}
            <div className="no-print sticky top-0 z-10 flex items-center justify-center gap-3 border-b border-gray-200 bg-white px-4 py-2 print:hidden">
                <span className="text-sm text-gray-600">Na janela de impressão, escolha <strong>Salvar como PDF</strong>.</span>
                <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700">
                    <Printer size={15} /> Imprimir / Salvar como PDF
                </button>
                <button type="button" onClick={() => window.close()} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100">
                    <X size={15} /> Fechar
                </button>
            </div>

            {/* print-content: a área que a impressão do sistema mostra (index.css, @media print — a mesma do briefing) */}
            <div className="fluxo-folha print-content mx-auto my-6 w-[210mm] bg-white p-[12mm] shadow-lg text-gray-900">
                {/* cabeçalho: a marca e o escritório; o título, o período e a emissão */}
                <div className="flex items-start justify-between border-b-2 border-gray-800 pb-3">
                    <div className="flex items-center gap-3">
                        {officeLogo ? <img src={officeLogo} alt={officeName || 'Escritório'} className="h-12 max-w-[42mm] object-contain" /> : <TramoLogo className="h-10 w-auto" />}
                        {officeName && <p className="text-[13px] font-semibold text-gray-800">{officeName}</p>}
                    </div>
                    <div className="text-right">
                        <h1 className="text-[18px] font-bold leading-tight">Fluxo de Caixa — {ano}</h1>
                        <p className="text-[10px] text-gray-600">Período: {formatStoredDay(comeco)} a {formatStoredDay(`${ano}-12-31`)}</p>
                        <p className="text-[10px] text-gray-500">Emitido em {emitido}</p>
                    </div>
                </div>

                {(error || cfgError) ? (
                    <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                        Não foi possível carregar {[error, cfgError].filter(Boolean).join(' e ')}.{' '}
                        <button type="button" onClick={() => void retry()} className="font-semibold underline no-print">Tentar de novo</button>
                    </div>
                ) : !pronto ? (
                    <p className="mt-10 text-center text-sm text-gray-500">Carregando…</p>
                ) : (
                    <>
                        <p className="mt-3 text-[9.5px] leading-snug text-gray-600">
                            Por caixa: só o que foi pago, no mês do pagamento{dataInicio ? `, a partir de ${formatStoredDay(dataInicio)} (data de início do controle)` : ''}.
                            {temForaDre ? ' Aportes, retiradas, empréstimos e transferências (Fora da DRE) ficam à parte: não entram em Receita nem em Despesas, só no Caixa.' : ''}
                        </p>

                        <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>{/* a grade pelo estilo: a impressão do briefing força a grid-cols-3 */}
                            <Cartao rotulo="Dinheiro em caixa inicial" valor={totais.caixaInicial} />
                            <Cartao rotulo="Receita total" valor={totais.totalReceitas} />
                            <Cartao rotulo="Total de despesas" valor={totais.totalDespesas} />
                            <Cartao rotulo="Resultado" valor={totais.resultado} destaque />
                            {temForaDre ? <Cartao rotulo="Fora da DRE" valor={totais.totalForaDre} /> : <div />}
                            <Cartao rotulo="Dinheiro em caixa final" valor={totais.caixaFinal} destaque />
                        </div>

                        <div className="mt-4 break-inside-avoid">
                            <p className="mb-1 text-[11px] font-semibold text-gray-800">Receitas, despesas e o dinheiro em caixa ({ano})</p>
                            <ComposedChart data={chartData} width={700} height={230} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                <XAxis dataKey="mesAbrev" stroke="#6B7280" style={{ fontSize: '10px' }} />
                                <YAxis stroke="#6B7280" style={{ fontSize: '10px' }} width={60} tickFormatter={(v: number) => v.toLocaleString('pt-BR')} />
                                <Legend wrapperStyle={{ fontSize: '10px' }} />
                                <Bar dataKey="receitas" fill={COR_RECEITA} name="Receita" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                                <Bar dataKey="despesas" fill={COR_DESPESA} name="Despesas" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                                <Line type="monotone" dataKey="saldoAcumulado" stroke="#111827" strokeWidth={2} name="Dinheiro em caixa" dot={{ r: 2.5 }} connectNulls={false} isAnimationActive={false} />
                            </ComposedChart>
                        </div>

                        <table className="mt-4 w-full border-collapse text-[10px] tabular-nums">
                            <thead>
                                <tr className="border-b-2 border-gray-700 text-left">
                                    <th className="py-1.5 pr-2 font-semibold">Mês</th>
                                    <th className="py-1.5 px-2 text-right font-semibold">Receita</th>
                                    <th className="py-1.5 px-2 text-right font-semibold">Despesas</th>
                                    <th className="py-1.5 px-2 text-right font-semibold">Resultado</th>
                                    {temForaDre && <th className="py-1.5 px-2 text-right font-semibold">Fora da DRE</th>}
                                    {temForaDre && <th className="py-1.5 px-2 text-right font-semibold">Caixa no mês</th>}
                                    <th className="py-1.5 pl-2 text-right font-semibold">Caixa</th>
                                </tr>
                            </thead>
                            <tbody>
                                {fluxoData.map((m) => m.antesDoInicio ? (
                                    <tr key={m.mesNum} className="border-b border-gray-200 italic text-gray-400">
                                        <td className="py-1 pr-2">{m.mes}</td>
                                        <td className="py-1 px-2 text-right" colSpan={temForaDre ? 5 : 3}>antes do início do controle</td>
                                        <td className="py-1 pl-2 text-right">—</td>
                                    </tr>
                                ) : (
                                    <tr key={m.mesNum} className="border-b border-gray-200">
                                        <td className="py-1 pr-2 font-medium">{m.mes}</td>
                                        <td className="py-1 px-2 text-right">{brl(m.receitas)}</td>
                                        <td className="py-1 px-2 text-right">{brl(m.despesas)}</td>
                                        <td className={`py-1 px-2 text-right font-medium ${cor(m.saldo)}`}>{brl(m.saldo)}</td>
                                        {temForaDre && <td className="py-1 px-2 text-right text-gray-700">{m.foraDre === 0 ? '—' : brl(m.foraDre)}</td>}
                                        {temForaDre && <td className={`py-1 px-2 text-right font-medium ${cor(m.caixaMes)}`}>{brl(m.caixaMes)}</td>}
                                        <td className={`py-1 pl-2 text-right font-semibold ${cor(m.saldoAcumulado ?? 0)}`}>{brl(m.saldoAcumulado)}</td>
                                    </tr>
                                ))}
                                <tr className="border-t-2 border-gray-700 font-semibold">
                                    <td className="py-1.5 pr-2">Total</td>
                                    <td className="py-1.5 px-2 text-right">{brl(totais.totalReceitas)}</td>
                                    <td className="py-1.5 px-2 text-right">{brl(totais.totalDespesas)}</td>
                                    <td className={`py-1.5 px-2 text-right ${cor(totais.resultado)}`}>{brl(totais.resultado)}</td>
                                    {temForaDre && <td className="py-1.5 px-2 text-right">{brl(totais.totalForaDre)}</td>}
                                    {temForaDre && <td className="py-1.5 px-2 text-right">{brl(totais.resultado + totais.totalForaDre)}</td>}
                                    <td className={`py-1.5 pl-2 text-right ${cor(totais.caixaFinal)}`}>{brl(totais.caixaFinal)}</td>
                                </tr>
                            </tbody>
                        </table>

                        {temAntesDoInicio && (
                            <p className="mt-2 text-[9px] text-gray-500">
                                Os meses anteriores à data de início do controle ({dataInicio ? formatStoredDay(dataInicio) : ''}) não entram no caixa: o saldo inicial já é o dinheiro no banco nessa data.
                            </p>
                        )}
                        <p className="mt-4 border-t border-gray-200 pt-2 text-center text-[8.5px] text-gray-400">
                            {officeName ? `${officeName} · ` : ''}Fluxo de Caixa {ano} · emitido em {emitido} pelo Tramo
                        </p>
                    </>
                )}
            </div>
        </div>
    );
};

export default FluxoDeCaixaPrint;
