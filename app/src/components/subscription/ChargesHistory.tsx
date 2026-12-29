import React from 'react';
import type { Invoice, TaxInvoice } from '../../services/subscriptionApi.ts';
import { INVOICE_STATUS, day, localDay, money } from '../../utils/subscriptionFormat.ts';

// Historico de cobrancas e notas fiscais do escritorio.

interface Props {
  invoices: Invoice[];
  taxInvoices: TaxInvoice[];
}

const amountOf = (i: Invoice) => i.paid_cents ?? i.principal_cents + (i.fee_cents ?? 0) + (i.interest_cents ?? 0);

const ChargesHistory: React.FC<Props> = ({ invoices, taxInvoices }) => {
  if (invoices.length === 0) return null;
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5" aria-label="Cobranças">
      <h2 className="text-sm font-semibold text-gray-900 mb-2">Cobranças</h2>
      <ul className="divide-y divide-gray-100">
        {invoices.map((i) => {
          const note = taxInvoices.find((t) => t.invoice_id === i.id && t.status === 'issued' && t.pdf_url);
          return (
            <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
              <span className="w-24 text-gray-600">{day(i.due_date)}</span>
              <span className="w-28 font-semibold text-gray-900">{money(amountOf(i))}</span>
              <span className="text-gray-600">{i.principal_cents === 0 ? 'Sem cobrança (cupom)' : <>{INVOICE_STATUS[i.status] ?? i.status}{i.status === 'paid' && i.paid_at ? ` em ${localDay(i.paid_at)}` : ''}</>}</span>
              <span className="ml-auto flex gap-3">
                {i.receipt_url && <a href={i.receipt_url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-600 hover:underline">Recibo</a>}
                {note?.pdf_url && <a href={note.pdf_url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-600 hover:underline">Nota fiscal</a>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default ChargesHistory;
