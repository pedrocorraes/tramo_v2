// As atas de reunião como o card "Atas de Reunião" (components/meetings/MeetingMinutesCard.tsx) as usa — as do projeto
// (project_meetings) e as dos setores do Escritório (office_sector_meetings, Bloco 44).

/** Uma ata. */
export interface MeetingMinute {
    id: string;
    title: string;
    date: string;
    content: string;
    /** quem criou — atas antigas, sem autor, só a gestão muda */
    created_by: string | null;
}

/** O que se escreve numa ata. */
export interface MeetingFields {
    title: string;
    date: string;
    content: string;
}

/** De onde vêm as atas (um service). */
export interface MeetingMinutesSource {
    list: () => Promise<{ success: boolean; data?: MeetingMinute[]; error?: string }>;
    /** cria (sem id) ou altera (com id); devolve o id da ata gravada */
    save: (meetingId: string | null, fields: MeetingFields) => Promise<{ success: boolean; error?: string; id?: string }>;
    remove: (meetingId: string) => Promise<{ success: boolean; error?: string }>;
}

/** Quem pode o quê. */
export interface MeetingMinutesAccess {
    canCreate: boolean;
    /** precisa ser estável (useCallback): entra nas dependências dos efeitos */
    canEdit: (createdBy?: string | null) => boolean;
    canDelete: boolean;
    isLoading: boolean;
}
