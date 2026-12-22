// "Meu Kanban" — o quadro pessoal de cada pessoa (pedido do Pedro, 12/11/2026; entra na versão nova). Só a própria pessoa vê, nem a
// gestão. Não é tarefa: sem cronômetro, sem horas, sem responsável, sem projeto nem setor; fora das Métricas e do
// valor/hora. As colunas são da pessoa (cria, ordena, renomeia); os cartões têm título, nota, data (com o horário opcional,
// 12/11, à noite — Bloco 47), etiqueta, checklist, o "concluído" e a repetição (ajustes do Pedro, 12/11/2026, 19h53). No
// banco: os Blocos 45 e 47 (os nomes iguais às colunas).

/** As etiquetas (uma cor com nome) de um cartão; null = sem etiqueta. */
export type PersonalCardColor = 'cinza' | 'azul' | 'verde' | 'amarelo' | 'vermelho' | 'roxo';

export interface PersonalColumn {
    id: string;
    title: string;
    position: number;
}

/** Um item do checklist do cartão. */
export interface PersonalChecklistItem {
    id: string;
    text: string;
    done: boolean;
}

export type PersonalRepeatFrequency = 'daily' | 'weekly' | 'monthly';
export type PersonalRepeatEnd = 'never' | 'until_date' | 'after_count';

/** A repetição como se escolhe na janela do cartão (a mesma das tarefas avulsas). */
export interface PersonalRepeat {
    frequency: PersonalRepeatFrequency;
    end_type: PersonalRepeatEnd;
    /** 'YYYY-MM-DD' — a última data em que ainda nasce um cartão (end_type 'until_date') */
    end_date: string | null;
    /** quantos cartões nascem ao todo, contando o primeiro (end_type 'after_count') */
    end_count: number | null;
}

/**
 * A série de um cartão que se repete (personal_board_series, Bloco 45). Um cartão de cada vez: a próxima repetição nasce
 * quando a pessoa conclui a atual (a bolinha — no banco, personal_card_set_done), na PRIMEIRA coluna do quadro (decisão do
 * Pedro de 12/11/2026); no Calendário, as datas seguintes aparecem como prévia.
 */
export interface PersonalSeries extends PersonalRepeat {
    id: string;
    /** o dia do mês da série (mensal): 31 em fevereiro vira 28/29 e em março volta a 31 */
    anchor_day: number;
    /** quantos cartões já nasceram, contando o primeiro */
    created_count: number;
    /** false = parou (terminou, a pessoa tirou a repetição ou excluiu o cartão atual) */
    active: boolean;
}

export interface PersonalCard {
    id: string;
    column_id: string;
    title: string;
    note: string;
    /** o dia ('YYYY-MM-DD'); com data, o cartão aparece no Calendário — só para a própria pessoa */
    due_date: string | null;
    /** o horário, opcional ('HH:MM', a hora do relógio no dia due_date; Bloco 47): os dois ou nenhum (nenhum = o dia
     *  inteiro); o fim depois do início, no mesmo dia. A repetição mantém o horário no próximo cartão. */
    start_time: string | null;
    end_time: string | null;
    color: PersonalCardColor | null;
    position: number;
    /** quando foi concluído (a bolinha); null = aberto. O concluído fica na mesma coluna, riscado e esmaecido */
    done_at: string | null;
    checklist: PersonalChecklistItem[];
    /** a série, se o cartão é uma repetição; o número dele na série (1 = o primeiro) */
    series_id: string | null;
    occurrence: number | null;
}

export interface PersonalBoard {
    columns: PersonalColumn[];
    cards: PersonalCard[];
    series: PersonalSeries[];
}

/** O que se edita na janela do cartão e vai com o "Salvar" (o checklist e o concluído gravam na hora). */
export interface PersonalCardFields {
    title: string;
    note: string;
    due_date: string | null;
    /** 'HH:MM' ou null — os dois ou nenhum (nenhum = o dia inteiro) */
    start_time: string | null;
    end_time: string | null;
    color: PersonalCardColor | null;
    /** null = não repete */
    repeat: PersonalRepeat | null;
}
