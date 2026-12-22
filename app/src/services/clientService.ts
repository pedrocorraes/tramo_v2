import { api } from '../lib/apiClient.ts';
import { clientPrivateService } from './clientPrivateService.ts';
import { toServiceResult, asPostgrest, type ErrorMap } from '../lib/serviceResult.ts';

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  projects: number;
  status: string;
  fullData?: any;
  [key: string]: any;
}

/** Item 266 (R7): de cada projeto do escritório, o que a tela Clientes usa para separar Ativos, Leads e Antigos. */
export interface ClientProjectSummary {
  client_id: string;
  status: string | null;
  archived: boolean;
  lost: boolean;
  /** proposta ainda não fechada (project_proposals sem closed_at) */
  proposta_aberta: boolean;
  /** Item 271 rev2 (271.6): etapa do funil, para a regra única de proposta aberta (Item 269) */
  stage: string | null;
}

export interface ClientFormData {
  [key: string]: any;
}

const removeMask = (value: string | undefined | null) => {
  if (!value) return null;
  return value.replace(/\D/g, '');
};

const formatDateToDB = (dateStr: string | undefined) => {
  if (!dateStr || dateStr.length !== 10) return null;
  const parts = dateStr.split('/');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return null;
};

// ----------------------------------------------------------------------------------------------------------------------
// Formato da tela x colunas do banco (a API devolve as colunas do banco)
// ----------------------------------------------------------------------------------------------------------------------

/** A linha da tabela `clients` no formato que a tela usa: as colunas mais os campos em camelCase e o endereço aninhado. */
const mapClientRow = (c: any, projectCount: number): Client => {
  const finalName = c.name || c.nome || 'Cliente sem Nome';

  const mappedClient: Client = {
    ...c,
    id: c.id,
    name: finalName,
    email: c.email || '',
    phone: c.phone || '',
    projects: projectCount,
    status: c.status || 'Ativo',
    nomeCompleto: finalName,
    tipoPessoa: c.tipo_pessoa || (c.cnpj ? 'juridica' : 'fisica'),
    telefone: c.phone,
    cpf: c.cpf,
    cnpj: c.cnpj,
    document: c.document,
    rg: c.rg,
    inscricaoEstadual: c.inscricao_estadual,
    ocupacao: c.ocupacao,
    dataNascimento: c.data_nascimento ? c.data_nascimento.split('-').reverse().join('/') : '',
    endereco: {
      cep: c.cep,
      logradouro: c.rua,
      numero: c.numero,
      complemento: c.complemento,
      bairro: c.bairro,
      cidade: c.cidade,
      estado: c.estado
    }
  };
  mappedClient.fullData = mappedClient;
  return mappedClient;
};

/** O que a tela manda ao editar -> colunas do banco. */
const buildUpdatePayload = (clientData: ClientFormData | any): Record<string, any> => {
  const nameToSave = clientData.nomeCompleto || clientData.name;
  const cleanCPF = removeMask(clientData.cpf);
  const cleanCNPJ = removeMask(clientData.cnpj);
  const cleanPhone = removeMask(clientData.telefone || clientData.phone);

  const updatePayload: any = {};

  if (nameToSave) updatePayload.name = nameToSave;
  if (clientData.email !== undefined) updatePayload.email = clientData.email;
  if (cleanPhone) updatePayload.phone = cleanPhone;

  updatePayload.tipo_pessoa = clientData.tipoPessoa;

  if (clientData.tipoPessoa === 'fisica') {
    updatePayload.cpf = cleanCPF;
    updatePayload.document = cleanCPF;
    updatePayload.cnpj = null;
  } else {
    updatePayload.cnpj = cleanCNPJ;
    updatePayload.document = cleanCNPJ;
    updatePayload.cpf = null;
  }

  if (clientData.rg) updatePayload.rg = clientData.rg;
  if (clientData.inscricaoEstadual) updatePayload.inscricao_estadual = clientData.inscricaoEstadual;
  if (clientData.ocupacao) updatePayload.ocupacao = clientData.ocupacao;

  const dbDate = formatDateToDB(clientData.dataNascimento);
  if (dbDate) updatePayload.data_nascimento = dbDate;

  if (clientData.endereco) {
    updatePayload.rua = clientData.endereco.logradouro;
    updatePayload.numero = clientData.endereco.numero;
    updatePayload.bairro = clientData.endereco.bairro;
    updatePayload.cidade = clientData.endereco.cidade;
    updatePayload.estado = clientData.endereco.estado;
    updatePayload.cep = removeMask(clientData.endereco.cep);
    updatePayload.complemento = clientData.endereco.complemento;
  }

  if (clientData.observacoes) updatePayload.observacoes = clientData.observacoes;
  return updatePayload;
};

/** O que a tela manda ao criar -> colunas do banco (sem user_id nem office_id: quem põe é o servidor). */
const buildInsertPayload = (clientData: any): Record<string, any> => {
  const cleanCPF = removeMask(clientData.cpf);
  const cleanCNPJ = removeMask(clientData.cnpj);
  const dbDate = formatDateToDB(clientData.dataNascimento);

  const mainDoc = clientData.tipoPessoa === 'fisica' ? cleanCPF : cleanCNPJ;

  return {
    name: clientData.nomeCompleto || clientData.name,
    email: clientData.email,
    phone: removeMask(clientData.telefone),
    tipo_pessoa: clientData.tipoPessoa || 'fisica',
    document: mainDoc,
    cpf: clientData.tipoPessoa === 'fisica' ? cleanCPF : null,
    cnpj: clientData.tipoPessoa === 'juridica' ? cleanCNPJ : null,
    rg: clientData.rg || null,
    inscricao_estadual: clientData.inscricaoEstadual || null,
    ocupacao: clientData.ocupacao || null,
    data_nascimento: dbDate,
    status: 'Ativo',
    rua: clientData.endereco?.logradouro,
    numero: clientData.endereco?.numero,
    bairro: clientData.endereco?.bairro,
    cidade: clientData.endereco?.cidade,
    estado: clientData.endereco?.estado,
    cep: removeMask(clientData.endereco?.cep),
    complemento: clientData.endereco?.complemento,
    observacoes: clientData.observacoes,
    archived: false
  };
};

// Mensagens que o service já mostrava, agora pelo `code` da API (a API tem um DUP-CPF só; o front tinha dois textos)
const CREATE_ERRORS: ErrorMap = {
  'DUP-CPF': 'Este CPF já está cadastrado.',
  'DUP-CNPJ': 'Este CNPJ já está cadastrado.',
  CONFLICT: 'Cliente com documento duplicado.',
};
const UPDATE_ERRORS: ErrorMap = {
  'DUP-CPF': 'Já existe um cliente com este CPF.',
  'DUP-CNPJ': 'Já existe um cliente com este CNPJ.',
};
const NO_PERMISSION = 'Sem permissão para alterar este cliente.';

export const clientService = {
  // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
  // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
  /** A linha do cliente como esta no banco (todas as colunas) — a ficha do projeto le `name`, `email`, `phone`... sem o formato da tela de Clientes. */
  getClientRowRaw(clientId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.get(`/api/v1/clients/${clientId}`).then((res) => (res.status === 404 ? { data: null, error: null } : asPostgrest(res)));
  },
  setArchivedRaw(clientId: string, _officeId: string | null, archived: boolean): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.patch(`/api/v1/clients/${clientId}`, { archived }).then(asPostgrest);
  },

  /** Item 275.12: arquiva ou reativa um cliente e confere que o banco gravou (0 linhas = o banco não deixou). */
  async setArchived(clientId: string, archived: boolean): Promise<{ success: boolean; error?: string }> {
    const res = await api.patch(`/api/v1/clients/${clientId}`, { archived });
    const out = toServiceResult(res, { 403: NO_PERMISSION, 404: NO_PERMISSION }, 'Não foi possível alterar o cliente.');
    return out.success ? { success: true } : { success: false, error: out.error };
  },

  /**
   * Item 275.11: os projetos ativos do cliente — não arquivados e não perdidos (inclui as propostas abertas) —, para o
   * aviso antes de arquivar o cliente. `proposta` = ainda não está em produção (status fora de Em Andamento e Em Obra).
   */
  async getActiveProjectsOfClient(clientId: string): Promise<{ success: boolean; data?: { id: string; name: string; proposta: boolean }[]; error?: string }> {
    const res = await api.get<{ id: string; name: string; proposta: boolean }[]>(`/api/v1/clients/${clientId}/active-projects`);
    return toServiceResult(res, undefined, 'Erro ao ler os projetos do cliente.');
  },

  // Item 266 (R7, BUG-32): status, arquivado, perdido e proposta aberta de cada projeto do escritório — a tela
  // Clientes classifica cada cliente por eles (antes lia só o status e excluía o status antigo 'Arquivado')
  async getClientProjectSummaries(): Promise<{ success: boolean; data?: ClientProjectSummary[]; error?: string }> {
    const res = await api.get<ClientProjectSummary[]>('/api/v1/clients/project-summaries');
    return toServiceResult(res, undefined, 'Erro ao ler os projetos dos clientes.');
  },

  // --- BUSCAR CLIENTES (Já estava ok, mantido seguro) ---
  async getClientsByUser(includeArchived = false): Promise<{ success: boolean; data?: Client[]; error?: string }> {
    // uma chamada só: a API já devolve cada cliente com `projects` (quantos projetos tem)
    const res = await api.get<any[]>('/api/v1/clients', { include_archived: includeArchived ? 'true' : undefined });
    if (!res.success) {
      console.error('Erro ao buscar clientes:', res.error);
      return { success: false, error: 'Erro ao carregar clientes.' };
    }
    return { success: true, data: (res.data || []).map((c) => mapClientRow(c, Number(c.projects) || 0)) };
  },

  // --- ATUALIZAR (Agora Blindado) ---
  async updateClient(id: string, clientData: ClientFormData | any): Promise<{ success: boolean; data?: Client; error?: string }> {
    // o escritório vem do token e o servidor só atualiza cliente dele (outro escritório = 404)
    const res = await api.patch(`/api/v1/clients/${id}`, buildUpdatePayload(clientData));
    return toServiceResult(res, UPDATE_ERRORS, 'Erro ao atualizar cliente.');
  },

  // --- CRIAR (Já estava ok, mantido seguro) ---
  async createClient(clientData: any): Promise<{ success: boolean; data?: Client; error?: string }> {
    // sem user_id nem office_id no corpo: a API os pega do token (e recusa o corpo que os traz)
    const res = await api.post('/api/v1/clients', buildInsertPayload(clientData));
    return toServiceResult(res, CREATE_ERRORS, 'Erro ao criar cliente.');
  },

  // --- DELETE (Agora Blindado) ---
  /**
   * Item 299 (D2, v1): o que a exclusão do cliente alcança. Cliente com projeto não se exclui (o banco recusa, Bloco 4); os
   * lançamentos e os previstos dele ficam, com o nome do cliente.
   */
  async getDeleteImpact(clientId: string): Promise<{ success: true; data: { projetos: { name: string; archived: boolean; lost: boolean }[]; lancamentos: number; previstos: number } } | { success: false; error: string }> {
    const res = await api.get<{ projetos: { name: string; archived: boolean; lost: boolean }[]; lancamentos: number; previstos: number }>(`/api/v1/clients/${clientId}/delete-impact`);
    if (!res.success || !res.data) return { success: false, error: res.error || 'Erro ao conferir o cliente.' };
    return { success: true, data: { projetos: res.data.projetos || [], lancamentos: Number(res.data.lancamentos) || 0, previstos: Number(res.data.previstos) || 0 } };
  },

  /**
   * Item 299 (D2, v1): exclui o cliente sem projeto. Na API é uma chamada só: o banco guarda o nome do cliente em
   * cliente_avulso e solta os lançamentos e os previstos (Bloco 4). Com projeto, o banco recusa (cliente_com_projeto).
   */
  async deleteClientSafely(clientId: string, _clientName: string): Promise<{ success: boolean; error?: string; lancamentosSoltos?: number; previstosSoltos?: number }> {
    const res = await api.del<{ lancamentos_soltos: number; previstos_soltos: number }>(`/api/v1/clients/${clientId}`);
    if (res.success) return { success: true, lancamentosSoltos: Number(res.data?.lancamentos_soltos) || 0, previstosSoltos: Number(res.data?.previstos_soltos) || 0 };
    if (res.code === 'cliente_com_projeto') return { success: false, error: 'O cliente tem projetos e não pode ser excluído — arquive o cliente.' };
    if (res.status === 404) return { success: false, error: 'O cliente não foi excluído (sem permissão ou ele já não existe).' };
    return { success: false, error: res.error || 'Erro ao excluir o cliente.' };
  },

  /** O cliente (sem a data de nascimento para quem não é da gestão; o dia e o mês vêm da função). null = não lê. */
  async getClientById(clientId: string): Promise<{ success: boolean; data?: any | null; error?: string }> {
    const res = await api.get<any>(`/api/v1/clients/${clientId}`);
    if (!res.success) return res.status === 404 ? { success: true, data: null } : { success: false, error: res.error || 'Erro ao ler o cliente.' };
    const merged = await clientPrivateService.merge([res.data as { id: string }]);
    if (!merged.success) return { success: false, error: merged.error };
    return { success: true, data: merged.data[0] };
  },

  async deleteClient(id: string) {
    const res = await api.del(`/api/v1/clients/${id}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  // ----------------------------------------------------------------------------------------------------------------------
  // Leituras que a tela Clientes fazia direto no banco (Fase 3.0: agora passam pelo service)
  // ----------------------------------------------------------------------------------------------------------------------

  /** Categorias de receita de primeiro nível (o seletor do Fast Track), por nome. */
  async getRevenueRootCategories(_officeId: string | null | undefined): Promise<{ id: string; name: string }[]> {
    const res = await api.get<{ id: string; name: string }[]>('/api/v1/finance/categories', { tipo: 'receita', root_only: 'true' });
    const rows = res.success ? (res.data || []) : [];
    return rows.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },

  /** Projetos de um cliente (todas as colunas), do mais novo para o mais antigo; null se a leitura falhou. */
  async getProjectsOfClient(clientId: string, _officeId: string | null | undefined): Promise<any[] | null> {
    const res = await api.get<any[]>('/api/v1/projects', { client_id: clientId, include_lost: 'true' });
    if (!res.success) {
      console.error('Erro ao buscar projetos:', res.error);
      return null;
    }
    return (res.data || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  },
};
