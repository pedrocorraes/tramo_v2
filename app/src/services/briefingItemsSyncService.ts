import { projectItemService, type ProjectItem } from './projectItemService';
import { briefingService } from './briefingService';
import { listBriefingItems, normalizeItemName, type BriefingItemRef } from '../utils/briefingItems.ts';
import { KIT_BANHEIRO_KEY, kitFromBriefing, type KitItem } from '../utils/kitBanheiro.ts';
import {
  ITENS_PROJETO_KEY,
  planItemsSync,
  readItensProjeto,
  syncSummaryText,
  type ItensProjetoEntry,
  type ItensProjetoMap,
  type SyncPlan,
  type SyncSummary,
} from '../utils/itensProjeto.ts';

// ============================================================================
// briefingItemsSyncService — Item 302 (Parte 6): a sincronia briefing → card "Eletros e mobiliário", ao SAIR da edição
// do briefing (Salvar e Fechar, Salvar final e as duas saídas "Voltar"). Compara o que o briefing manda
// (utils/briefingItems.ts) com o que está em project_items e com o mapa data.itensProjeto (utils/itensProjeto.ts),
// cria/apaga/acerta e devolve o mapa novo — quem grava o mapa no briefing é o formulário (com o JSON inteiro).
// Permissão: o item nasce em nome de quem saiu da edição (created_by = auth.uid() no banco); apagar o item de outra
// pessoa falha sem erro (0 linhas) — vira aviso e a entrada fica "mantida".
// ============================================================================

export interface RunSyncParams {
  projectId: string;
  /** o briefing como está (com `itensProjeto` já RELIDO do servidor pelo formulário) */
  data: any;
  /** snapshot `briefings.visibility` (nulo = tudo visível) */
  visibility: unknown;
  /** pergunta "Remover também de Eletros e mobiliário?" — true = remover; false = manter (mostra "fora do briefing") */
  confirmRemoval: (ask: SyncPlan['ask']) => Promise<boolean>;
  /** ajuste 5: chaves desmarcadas e marcadas de novo nesta edição — o item apagado no card volta */
  reativar?: Set<string>;
}

export interface RunSyncResult {
  map: ItensProjetoMap;
  summary: SyncSummary;
  summaryText: string;
  warnings: string[];
  plan: SyncPlan;
}

export const briefingItemsSyncService = {
  /** Só o plano (para a prévia do "Trazer itens do briefing" — Parte 10 — e para testes). */
  async preview(params: Omit<RunSyncParams, 'confirmRemoval'>): Promise<{ success: boolean; plan?: SyncPlan; existing?: ProjectItem[]; error?: string }> {
    const existingRes = await projectItemService.getItems(params.projectId);
    if (!existingRes.success || !existingRes.data) return { success: false, error: existingRes.error || 'Não foi possível ler os itens do projeto.' };
    const items = listBriefingItems(params.data, params.visibility);
    return { success: true, plan: planItemsSync(items, readItensProjeto(params.data), existingRes.data), existing: existingRes.data };
  },

  /** Executa a sincronia. Lança erro só quando nem a leitura dos itens deu certo (o formulário avisa e sai mesmo assim). */
  async run(params: RunSyncParams): Promise<RunSyncResult> {
    const { projectId, data, visibility, confirmRemoval, reativar } = params;
    const existingRes = await projectItemService.getItems(projectId);
    if (!existingRes.success || !existingRes.data) throw new Error(existingRes.error || 'Não foi possível ler os itens do projeto.');
    const existing = existingRes.data;
    const map = readItensProjeto(data);
    const items = listBriefingItems(data, visibility);
    const plan = planItemsSync(items, map, existing, reativar);
    const wantedQtd = new Map(items.map((i) => [i.chave, i.qtd]));

    const next: ItensProjetoMap = JSON.parse(JSON.stringify(map));
    const summary: SyncSummary = { criados: 0, ligados: 0, acertados: 0, removidos: 0, mantidos: 0 };
    const warnings: string[] = [];

    // as chaves que continuam: a quantidade do briefing fica registrada (o card compara com a soma das partes) e a marca
    // "mantido" cai quando a chave volta ao briefing
    plan.keep.forEach((chave) => {
      const entry = next[chave];
      if (!entry || !wantedQtd.has(chave)) return;
      entry.qtd = wantedQtd.get(chave)!;
      if (entry.mantido) delete entry.mantido;
    });

    // pergunta ANTES de gravar qualquer coisa (a pessoa pode cancelar a remoção; o resto segue)
    let removeAsked = false;
    if (plan.ask.length > 0) removeAsked = await confirmRemoval(plan.ask);

    // cria — uma linha por cômodo + nome, numa só gravação
    if (plan.create.length > 0) {
      const created = await projectItemService.createItems(projectId, plan.create.map((c) => ({ name: c.nome })));
      if (created.success && created.data && created.data.length === plan.create.length) {
        plan.create.forEach((slot, i) => {
          const itemId = created.data![i].id;
          slot.refs.forEach((ref) => {
            next[ref.chave] = { nome: slot.nome, qtd: ref.qtd, itens: [{ itemId, qtd: ref.qtd }] };
          });
          summary.criados += 1;
        });
      } else {
        warnings.push(`Os itens novos não foram criados em Eletros e mobiliário${created.error ? ` (${created.error})` : ''}. Saia da edição de novo para tentar outra vez.`);
      }
    }

    plan.link.forEach((l) => {
      next[l.chave] = { nome: l.nome, qtd: l.qtd, itens: [{ itemId: l.itemId, qtd: l.qtd }] };
      summary.ligados += 1;
    });

    plan.adjust.forEach((a) => {
      const entry = next[a.chave];
      if (!entry) return;
      entry.itens = entry.itens.map((p) => (p.itemId === a.itemId ? { ...p, qtd: a.qtd } : p));
      entry.qtd = a.qtd;
      if (entry.mantido) delete entry.mantido;
      summary.acertados += 1;
    });

    // remove (vazios) + os que a pessoa mandou remover
    const toRemove = [...plan.remove, ...(removeAsked ? plan.ask.map((a) => ({ chave: a.chave, itemId: a.itemId, nome: a.nome })) : [])];
    for (const r of toRemove) {
      const item = existing.find((e) => e.id === r.itemId);
      // Item 306 (Bloco 21, decisão 4): pela função do banco — abaixo da gestão ninguém apaga eletro pela tabela
      const del = await projectItemService.deleteBriefingItem(r.itemId, item?.image_url ?? null, projectId);
      const entry = next[r.chave];
      if (del.success) {
        summary.removidos += 1;
        if (entry) {
          entry.itens = entry.itens.filter((p) => p.itemId !== r.itemId);
          if (entry.itens.length === 0) delete next[r.chave];
        }
      } else {
        warnings.push(`"${r.nome}" ficou em Eletros e mobiliário: ${del.error || 'não foi possível apagar'}`);
        if (entry) {
          entry.mantido = true;
          summary.mantidos += 1;
        }
      }
    }
    // os que a pessoa mandou manter: ficam, marcados (o card mostra "fora do briefing"; não perguntamos de novo)
    if (!removeAsked) {
      plan.ask.forEach((a) => {
        const entry = next[a.chave];
        if (entry && !entry.mantido) {
          entry.mantido = true;
          summary.mantidos += 1;
        }
      });
    }

    plan.drop.forEach((chave) => {
      if (plan.ask.some((a) => a.chave === chave) || plan.remove.some((r) => r.chave === chave)) return;
      delete next[chave];
    });

    return { map: next, summary, summaryText: syncSummaryText(summary), warnings, plan };
  },

  /** o briefing com o mapa novo (para o formulário gravar com o JSON inteiro) */
  withMap(data: any, map: ItensProjetoMap): any {
    return { ...data, [ITENS_PROJETO_KEY]: map };
  },

  /**
   * Ajuste 5 (b) dos testes do Pedro: "Trazer de volta", do card — itens apagados no card cuja chave continua marcada no
   * briefing nascem de novo (uma linha por cômodo + nome; liga-se ao item vivo do mesmo cômodo e nome, se houver) e a
   * entrada do mapa volta a apontar para eles. Grava só o mapa, com trava otimista (patchItensProjeto).
   */
  async restore(params: { projectId: string; briefingId: string; data: any; visibility: unknown; chaves: string[] }): Promise<{ success: boolean; voltaram?: number; error?: string }> {
    const { projectId, briefingId, data, visibility, chaves } = params;
    const set = new Set(chaves);
    if (set.size === 0) return { success: true, voltaram: 0 };
    const existingRes = await projectItemService.getItems(projectId);
    if (!existingRes.success || !existingRes.data) return { success: false, error: existingRes.error || 'Não foi possível ler os itens do projeto.' };
    const plan = planItemsSync(listBriefingItems(data, visibility), readItensProjeto(data), existingRes.data, set);
    const create = plan.create.map((c) => ({ ...c, refs: c.refs.filter((r) => set.has(r.chave)) })).filter((c) => c.refs.length > 0);
    const link = plan.link.filter((l) => set.has(l.chave));
    let createdIds: string[] = [];
    if (create.length > 0) {
      const created = await projectItemService.createItems(projectId, create.map((c) => ({ name: c.nome })));
      if (!created.success || !created.data || created.data.length !== create.length) return { success: false, error: created.error || 'Não foi possível criar os itens.' };
      createdIds = created.data.map((d) => d.id);
    }
    const patched = await briefingService.patchItensProjeto(briefingId, (current) => {
      const next = { ...(current as ItensProjetoMap) };
      create.forEach((slot, i) => slot.refs.forEach((ref) => { next[ref.chave] = { nome: slot.nome, qtd: ref.qtd, itens: [{ itemId: createdIds[i], qtd: ref.qtd }] }; }));
      link.forEach((l) => { next[l.chave] = { nome: l.nome, qtd: l.qtd, itens: [{ itemId: l.itemId, qtd: l.qtd }] }; });
      return next as Record<string, unknown>;
    });
    if (!patched.success) {
      for (const id of createdIds) await projectItemService.deleteItem(id);
      return { success: false, error: patched.error || 'Não foi possível gravar os vínculos no briefing.' };
    }
    return { success: true, voltaram: create.reduce((n, c) => n + c.refs.length, 0) + link.length };
  },

  /**
   * Item 302 (Parte 10): a PRÉVIA do "Trazer itens do briefing" — para um briefing que já existia (sem itensProjeto):
   * o que o briefing criaria, por cômodo; quando já há no card um item criado à mão com o mesmo nome (normalizado), a
   * linha sugere "Usar o existente" (cada item à mão serve a UMA linha); o kit do modelo vem num bloco à parte, por banheiro.
   */
  async importPreview(params: { projectId: string; data: any; visibility: unknown; kit: KitItem[] }): Promise<{ success: boolean; preview?: ImportPreview; error?: string }> {
    const existingRes = await projectItemService.getItems(params.projectId);
    if (!existingRes.success || !existingRes.data) return { success: false, error: existingRes.error || 'Não foi possível ler os itens do projeto.' };
    const existing = existingRes.data;
    const refs = listBriefingItems(params.data, params.visibility, params.kit);
    const map = readItensProjeto(params.data);
    const linked = new Set<string>();
    Object.values(map).forEach((e) => (e?.itens || []).forEach((p) => linked.add(p.itemId)));
    const handMade = existing.filter((i) => !linked.has(i.id));
    const taken = new Set<string>();
    const lines: ImportLine[] = [];
    const kitByBathroom = new Map<string, ImportBathroom>();
    refs.forEach((ref) => {
      if (ref.origem === 'kit') {
        const chaveBase = ref.chave.split('.kit#')[0];
        const b = kitByBathroom.get(chaveBase) || { chaveBase, comodoKey: ref.comodoKey, comodo: ref.comodo, refs: [] };
        b.refs.push(ref);
        kitByBathroom.set(chaveBase, b);
        return;
      }
      const match = handMade.find((i) => !taken.has(i.id) && normalizeItemName(i.name) === normalizeItemName(ref.nome));
      if (match) taken.add(match.id);
      lines.push({ ref, existing: match ? { id: match.id, name: match.name } : null });
    });
    return { success: true, preview: { lines, bathrooms: Array.from(kitByBathroom.values()), existingCount: existing.length } };
  },

  /**
   * Item 302 (Parte 10): o "Trazer itens do briefing" — cria/liga o que foi marcado, registra o que NÃO foi (entrada com
   * `itens: []` = não nasce sozinho depois), copia o kit do modelo para o briefing que ainda não tem a cópia e grava `itensProjeto` (a sincronia
   * passa a ficar ligada). Grava com trava otimista; se o briefing mudou no meio, desfaz os itens criados.
   */
  async importRun(params: { projectId: string; briefingId: string; preview: ImportPreview; kit: KitItem[]; choices: ImportChoices }): Promise<{ success: boolean; criados?: number; ligados?: number; error?: string }> {
    const { projectId, briefingId, preview, kit, choices } = params;
    const map: ItensProjetoMap = {};
    const entry = (ref: BriefingItemRef, itemId: string | null): ItensProjetoEntry => ({ nome: ref.nome, qtd: ref.qtd, itens: itemId ? [{ itemId, qtd: ref.qtd }] : [] });
    // slots a criar: cômodo + nome (regra 8) → as chaves que apontam para a linha nova
    const slots = new Map<string, { nome: string; refs: BriefingItemRef[] }>();
    const slotKey = (ref: BriefingItemRef) => `${ref.comodoKey}|${normalizeItemName(ref.nome)}`;
    let ligados = 0;
    preview.lines.forEach((line) => {
      const choice = choices.lines[line.ref.chave] || (line.existing ? 'usar' : 'criar');
      if (choice === 'nao') {
        map[line.ref.chave] = entry(line.ref, null);
        return;
      }
      if (choice === 'usar' && line.existing) {
        map[line.ref.chave] = entry(line.ref, line.existing.id);
        ligados += 1;
        return;
      }
      const s = slots.get(slotKey(line.ref)) || { nome: line.ref.nome, refs: [] };
      s.refs.push(line.ref);
      slots.set(slotKey(line.ref), s);
    });
    preview.bathrooms.forEach((b) => {
      const incluir = !!choices.bathrooms[b.chaveBase];
      b.refs.forEach((ref) => {
        if (!incluir) {
          map[ref.chave] = entry(ref, null);
          return;
        }
        const s = slots.get(slotKey(ref)) || { nome: ref.nome, refs: [] };
        s.refs.push(ref);
        slots.set(slotKey(ref), s);
      });
    });
    const toCreate = Array.from(slots.values());
    let createdIds: string[] = [];
    if (toCreate.length > 0) {
      const created = await projectItemService.createItems(projectId, toCreate.map((s) => ({ name: s.nome })));
      if (!created.success || !created.data || created.data.length !== toCreate.length) return { success: false, error: created.error || 'Não foi possível criar os itens.' };
      createdIds = created.data.map((d) => d.id);
      toCreate.forEach((s, i) => s.refs.forEach((ref) => { map[ref.chave] = entry(ref, createdIds[i]); }));
    }
    // Item 5 (12/2026): o kit só é gravado no briefing quando ele ainda não tem a cópia (o briefing antigo); a cópia que o
    // briefing novo já tem fica como está
    const patched = await briefingService.patchBriefingData(briefingId, (data) => ({
      ...data,
      [ITENS_PROJETO_KEY]: map,
      ...(kitFromBriefing(data) ? {} : { [KIT_BANHEIRO_KEY]: kit.map((k) => ({ ...k })) }),
    }));
    if (!patched.success) {
      for (const id of createdIds) await projectItemService.deleteItem(id);
      return { success: false, error: patched.error || 'Não foi possível gravar os vínculos no briefing.' };
    }
    return { success: true, criados: toCreate.length, ligados };
  },
};

export interface ImportLine {
  ref: BriefingItemRef;
  /** item criado à mão com o mesmo nome — a linha sugere "Usar o existente" */
  existing: { id: string; name: string } | null;
}
export interface ImportBathroom {
  chaveBase: string;
  comodoKey: string;
  comodo: string;
  refs: BriefingItemRef[];
}
export interface ImportPreview {
  lines: ImportLine[];
  bathrooms: ImportBathroom[];
  existingCount: number;
}
export interface ImportChoices {
  /** por chave: criar | usar (o existente) | nao (não trazer — não nasce sozinho depois) */
  lines: Record<string, 'criar' | 'usar' | 'nao'>;
  /** por banheiro (chaveBase): incluir o kit */
  bathrooms: Record<string, boolean>;
}
