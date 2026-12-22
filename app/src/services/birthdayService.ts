import { api } from '../lib/apiClient.ts';
import { activeProjectMembers } from '../utils/projectMembers.ts';
import type { BirthdayPerson } from '../utils/birthdays.ts';

// Item 280 (Fase 3) — as pessoas com data de nascimento cadastrada no escritório: clientes não arquivados e integrantes dos
// projetos não arquivados (projects.team_members). Item 281 — mais a equipe (profiles.data_nascimento, ativos e não
// arquivados), para todos os papéis; clientes e integrantes só para quem vê esses cadastros (manager+). Só leitura.
export interface BirthdayScope {
  /** clientes e integrantes dos projetos (manager+) */
  clientsAndMembers: boolean;
  /** atalho para a Equipe no cartão (manager+); sem ele a pessoa da equipe aparece sem link */
  teamLink: boolean;
}

export const birthdayService = {
  async getPeople(_officeId: string, scope: BirthdayScope = { clientsAndMembers: true, teamLink: true }): Promise<{ success: boolean; data: BirthdayPerson[]; error?: string }> {
    {
      // uma chamada: a API devolve a equipe e, so para owner/admin/manager, os clientes e os projetos (o resto vem vazio)
      const res = await api.get<{ team: any[]; clients: any[]; projects: any[] }>('/api/v1/team/birthdays');
      if (!res.success || !res.data) return { success: false, data: [], error: res.error };
      const people: BirthdayPerson[] = [];
      (res.data.team || []).forEach((p: any) => {
        if (!p.data_nascimento) return;
        people.push({ key: `team:${p.id}`, name: (p.full_name || '').trim() || 'Pessoa da equipe', birthDate: p.data_nascimento, kind: 'team', link: scope.teamLink ? '/team' : '', context: 'Equipe' });
      });
      if (!scope.clientsAndMembers) return { success: true, data: people };
      (res.data.clients || []).forEach((c: any) => {
        if (!c.data_nascimento) return;
        people.push({ key: `client:${c.id}`, name: c.name || c.nome || 'Cliente', birthDate: c.data_nascimento, kind: 'client', link: `/clients/${c.id}` });
      });
      (res.data.projects || []).forEach((p: any) => {
        activeProjectMembers(p).forEach((m, i) => {
          if (!m.dataNascimento) return;
          people.push({
            key: `member:${p.id}:${i}`,
            name: (m.nome || '').trim(),
            birthDate: m.dataNascimento,
            kind: 'member',
            link: `/projects/${p.id}?tab=documentos`,
            context: [p.nome_project, m.relacao].filter(Boolean).join(' · '),
          });
        });
      });
      return { success: true, data: people };
    }
  },
};
