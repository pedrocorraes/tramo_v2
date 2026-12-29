import {
  billingStatus,
  getAmbienteDoServidor,
  getBackup,
  getCompany,
  getInstallmentRules,
  getIntegration,
  getPedidoDeTeste,
  listPlans,
  type Integracao,
} from './api';

export type PassoId = 'empresa' | 'mercadopago' | 'bling' | 'email' | 'planos' | 'parcelamento' | 'backup' | 'revisao';
/** pronto: nada a fazer; teste: funciona só no simulado (basta para a homologação); falta: precisa de alguém. */
export type Situacao = 'pronto' | 'teste' | 'falta';
export interface Conferencia {
  situacao: Situacao;
  frase: string;
}

export const PASSOS_DO_ASSISTENTE: { id: PassoId; nome: string }[] = [
  { id: 'empresa', nome: 'Dados da empresa' },
  { id: 'mercadopago', nome: 'Mercado Pago' },
  { id: 'bling', nome: 'Bling' },
  { id: 'email', nome: 'E-mail' },
  { id: 'planos', nome: 'Planos à venda' },
  { id: 'parcelamento', nome: 'Parcelamento' },
  { id: 'backup', nome: 'Backup' },
  { id: 'revisao', nome: 'Revisão' },
];

/** Tudo o que o assistente confere, de uma vez. Nada fica guardado sobre "passos feitos": a situação é sempre a do servidor. */
export async function carregarAssistente(signal: AbortSignal) {
  const [ambiente, empresa, mercadopago, bling, email, nfse, pedido, planos, parcelamento, backup, cobranca] = await Promise.all([
    getAmbienteDoServidor(signal),
    getCompany(signal),
    getIntegration('mercadopago', signal),
    getIntegration('bling', signal),
    getIntegration('email', signal),
    getIntegration('nfse', signal),
    getPedidoDeTeste(signal),
    listPlans(signal),
    getInstallmentRules(signal),
    getBackup(signal),
    billingStatus(signal),
  ]);
  return { ambiente, empresa, mercadopago, bling, email, nfse, pedido, planos, parcelamento, backup, cobranca };
}
export type DadosDoAssistente = Awaited<ReturnType<typeof carregarAssistente>>;

/** As credenciais que se cadastram neste servidor. */
export const ambienteDasCredenciais = (d: DadosDoAssistente) => (d.ambiente === 'prd' ? 'producao' : 'homologacao') as 'producao' | 'homologacao';

function integracao(d: DadosDoAssistente, i: Integracao): Conferencia {
  const certo = ambienteDasCredenciais(d);
  const nome = certo === 'producao' ? 'Produção' : 'Homologação';
  if (i.environment === 'simulado') return { situacao: 'teste', frase: `No simulado. Para usar de verdade, preencha as credenciais e escolha ${nome}.` };
  if (i.environment !== certo) return { situacao: 'falta', frase: `Está em Homologação; neste servidor o certo é ${nome}.` };
  const faltam = i.missing[certo].length;
  if (faltam > 0) return { situacao: 'falta', frase: faltam === 1 ? 'Falta um campo obrigatório.' : `Faltam ${faltam} campos obrigatórios.` };
  return { situacao: 'pronto', frase: `Em ${nome}, com as credenciais preenchidas.` };
}

function email(d: DadosDoAssistente): Conferencia {
  const i = d.email;
  if (i.email_mode === 'mailpit') return { situacao: 'pronto', frase: 'Os e-mails vão para a caixa de testes. Nada a cadastrar.' };
  if (i.email_mode === 'simulado') return { situacao: 'teste', frase: 'Simulado: nenhum e-mail sai. Nada a cadastrar aqui.' };
  return i.email_ready ? { situacao: 'pronto', frase: 'Conta de envio configurada.' } : { situacao: 'falta', frase: 'Falta o e-mail que envia e a senha dele.' };
}

export function conferir(d: DadosDoAssistente): Record<Exclude<PassoId, 'revisao'>, Conferencia> {
  const faltamDaEmpresa = d.empresa.missing.length;
  let bling = integracao(d, d.bling);
  if (bling.situacao === 'pronto' && !d.pedido.connected) bling = { situacao: 'falta', frase: 'Credenciais preenchidas, mas falta conectar ao Bling.' };
  else if (bling.situacao === 'pronto') bling = { situacao: 'pronto', frase: d.pedido.order?.status === 'created' ? 'Conectado. Há um pedido de teste para apagar.' : 'Conectado.' };

  const vendaveis = d.planos.filter((p) => p.kind === 'plan' && p.sellable);
  const semSku = vendaveis.filter((p) => !p.bling_skus.monthly && !p.bling_skus.annual);
  const banco = d.backup.items.find((i) => i.item === 'database');
  const regra = d.parcelamento.current;

  return {
    empresa: faltamDaEmpresa === 0 ? { situacao: 'pronto', frase: 'Completos.' } : { situacao: 'falta', frase: faltamDaEmpresa === 1 ? 'Falta um campo.' : `Faltam ${faltamDaEmpresa} campos.` },
    mercadopago: integracao(d, d.mercadopago),
    bling,
    email: email(d),
    planos:
      vendaveis.length === 0
        ? { situacao: 'falta', frase: 'Nenhum plano à venda com preço publicado.' }
        : semSku.length > 0
          ? { situacao: 'falta', frase: `Sem SKU do Bling: ${semSku.map((p) => p.name).join(', ')}.` }
          : { situacao: 'pronto', frase: vendaveis.length === 1 ? `Um plano à venda: ${vendaveis[0].name}.` : `${vendaveis.length} planos à venda: ${vendaveis.map((p) => p.name).join(', ')}.` },
    parcelamento: regra ? { situacao: 'pronto', frase: `Anual em até ${regra.max_installments}x.` } : { situacao: 'falta', frase: 'Sem regra: o anual só é vendido à vista.' },
    backup: !banco?.enabled
      ? { situacao: 'falta', frase: 'O backup do banco de dados está desligado.' }
      : banco.destination_id === null
        ? { situacao: 'falta', frase: 'O backup do banco fica só neste servidor: escolha um destino fora dele.' }
        : d.backup.password_on_server === false
          ? { situacao: 'falta', frase: 'Falta a senha do backup no servidor.' }
          : banco.last_run?.status === 'failed'
            ? { situacao: 'falta', frase: 'A última execução falhou.' }
            : { situacao: 'pronto', frase: banco.last_ok_at ? 'Ligado, com cópia fora do servidor.' : 'Ligado. Ainda não rodou nenhuma vez.' },
  };
}
