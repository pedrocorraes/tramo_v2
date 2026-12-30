import React from 'react';
import { CalendarCheck, LockKeyhole, RotateCcw, type LucideIcon } from 'lucide-react';

// Os selos ao lado do pagamento. Cada um diz algo que o sistema cumpre: o prazo de devolucao vem da API (0 = nao mostra)
// e a saida sem multa so existe no mensal. O logo e o arquivo oficial do Mercado Pago, sem alteracao, sobre branco.

interface Props {
  refundDays?: number;
  noPenalty?: boolean;
}

const Seal: React.FC<{ icon: LucideIcon; title: string; children: React.ReactNode }> = ({ icon: Icon, title, children }) => (
  <li className="flex min-w-[15rem] flex-1 items-start gap-3">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-700"><Icon size={20} aria-hidden /></span>
    <span className="text-sm">
      <span className="block font-semibold text-gray-900">{title}</span>
      <span className="block text-gray-600">{children}</span>
    </span>
  </li>
);

const TrustSeals: React.FC<Props> = ({ refundDays = 0, noPenalty = false }) => (
  <section aria-label="Segurança e garantia" className="rounded-xl border border-gray-200 bg-white p-5">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 pb-4">
      <span className="flex h-12 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg" style={{ backgroundColor: '#fff' }}>
        <img src="/assets/brand/mercado-pago.svg" alt="Mercado Pago" width={178} height={72} className="h-[72px] w-[178px] max-w-none" />
      </span>
      <p className="min-w-[15rem] flex-1 text-sm text-gray-600">
        <span className="block font-semibold text-gray-900">Pagamento processado pelo Mercado Pago</span>
        Empresa certificada em PCI DSS, o padrão internacional de segurança para dados de cartão.
      </p>
    </div>
    <ul className="flex flex-wrap gap-x-6 gap-y-4 pt-4">
      <Seal icon={LockKeyhole} title="Cartão protegido">O número do cartão é informado só no Mercado Pago. O Tramo não recebe nem guarda.</Seal>
      {refundDays > 0 && (
        <Seal icon={RotateCcw} title={refundDays === 1 ? 'Garantia de 1 dia' : `Garantia de ${refundDays} dias`}>
          Desistiu da primeira contratação nesse prazo, contado do pagamento? Devolvemos o valor inteiro.
        </Seal>
      )}
      {noPenalty && <Seal icon={CalendarCheck} title="Mensal sem multa">Cancele quando quiser, por esta tela. O acesso segue até o fim do mês pago.</Seal>}
    </ul>
  </section>
);

export default TrustSeals;
