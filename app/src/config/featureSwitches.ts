/**
 * featureSwitches.ts — chaves das funções de tela que dependem de uma mudança no BANCO ainda não aplicada.
 *
 * Cada chave fica DESLIGADA (`false`) até a mudança do banco ser gravada no servidor; quem aplica o SQL liga a chave
 * (`true`) no mesmo deploy. Com a chave desligada a tela se comporta exatamente como antes da função existir.
 * O mesmo padrão do `GANTT_EDIT_ENABLED` (Item 301), aqui num lugar só, para o Ralph achar.
 *
 * Hoje não há nenhuma chave aqui. A `ADMIN_CONFIGURES_ADMIN_ENABLED` (Item 292) saiu em 09/11/2026 com o V1-31
 * (Bloco 33): a chave do Sócio-administrador passou a ser por pessoa, ligada pelo Sócio Titular e lida do banco
 * (`services/adminKeyService.ts`, tabela `office_admin_keys`); e a tela detecta sozinha se a tabela já existe
 * (`services/featureTables.ts`) — sem a tabela, fica exatamente como antes. O mesmo vale para o histórico do
 * valor/hora (Bloco 34, `services/hourlyRateService.ts`).
 */
export {};
