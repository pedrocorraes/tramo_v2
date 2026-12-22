// src/types/briefingVisibility.ts

// Define quais cards estão visíveis em cada setor
export interface BriefingVisibility {
    geral: {
        terreno: boolean;
        projetoInfo: boolean;
        niveis: boolean;
        instalacoes: boolean; // BUG-2.5 (chave ausente nos modelos antigos = visível, Q-FA3.2)
        aquecimento: boolean;
        climatizacao: boolean;
        elementosTecnicos: boolean;
        automacao: boolean;
        observacoes: boolean;
        elementosExtras: boolean; // <--- ADICIONADO (Necessidades Específicas)
    };
    servico: {
        garagem: boolean;
        deposito: boolean;
        lavanderia: boolean;
        cozinha: boolean;
        despensa: boolean;
        patioServico: boolean;
        dependenciaServico: boolean;
        ambientesCustomizados: boolean;
    };
    social: {
        hallEntrada: boolean;
        salaEstar: boolean;
        salaJantar: boolean;
        homeTheater: boolean;
        escritorio: boolean;
        banheiroSocial: boolean;
        escada: boolean;
        gourmet: boolean;
        areaLazer: boolean;
        ambientesCustomizados: boolean;
    };
    privativo: {
        mezanino: boolean;
        estarIntimo: boolean;
        rouparia: boolean;
        banheiro: boolean;
        suitePrincipal: boolean;
        dormitoriosAdicionais: boolean;
        ambientesCustomizados: boolean;
    };
    fachada: {
        estilo: boolean;
        coresMateriais: boolean;
        esquadrias: boolean;
        portaEntrada: boolean;
        elementosFachada: boolean;
        iluminacao: boolean;
        elementosExtras: boolean; // <--- ADICIONADO (Elementos Personalizados)
    };
    identidadeEstetica: {
        elementosEsteticos: boolean;
        elementosAdicionais: boolean;
        observacoes: boolean;
    };
    questionario: {
        perguntas: boolean;
    };
}

// Configuração Padrão (Tudo visível)
// Usaremos isso quando criarmos um modelo novo do zero
export const DEFAULT_VISIBILITY: BriefingVisibility = {
    geral: {
        terreno: true,
        projetoInfo: true,
        niveis: true,
        instalacoes: true,
        aquecimento: true,
        climatizacao: true,
        elementosTecnicos: true,
        automacao: true,
        observacoes: true,
        elementosExtras: true, // <--- PADRÃO TRUE
    },
    servico: {
        garagem: true,
        deposito: true,
        lavanderia: true,
        cozinha: true,
        despensa: true,
        patioServico: true,
        dependenciaServico: true,
        ambientesCustomizados: true,
    },
    social: {
        hallEntrada: true,
        salaEstar: true,
        salaJantar: true,
        homeTheater: true,
        escritorio: true,
        banheiroSocial: true,
        escada: true,
        gourmet: true,
        areaLazer: true,
        ambientesCustomizados: true,
    },
    privativo: {
        mezanino: true,
        estarIntimo: true,
        rouparia: true,
        banheiro: true,
        suitePrincipal: true,
        dormitoriosAdicionais: true,
        ambientesCustomizados: true,
    },
    fachada: {
        estilo: true,
        coresMateriais: true,
        esquadrias: true,
        portaEntrada: true,
        elementosFachada: true,
        iluminacao: true,
        elementosExtras: true, // <--- PADRÃO TRUE
    },
    identidadeEstetica: {
        elementosEsteticos: true,
        elementosAdicionais: true,
        observacoes: true,
    },
    questionario: {
        perguntas: true,
    }
};