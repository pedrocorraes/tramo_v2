// Monta api/tramo-api/seed/v1-system-content.sql a partir das caixas BLOCO dos Blocos 43, 52 e 53 do Pedro.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const V1 = process.env.TRAMO_V1 ?? 'C:/GitdigitallTI/tramo_v1';

const CX = V1 + '/docs/caixas';
const bloco = (n) => {
  const t = fs.readFileSync(`${CX}/bloco_${n}.md`, 'utf8').replace(/\r\n/g, '\n');
  return t.slice(t.indexOf('## Passo 4 — BLOCO'), t.indexOf('## Passo 5'));
};
// as linhas de um VALUES: da linha seguinte ao cabeçalho até a que termina em ';'
function valuesAfter(text, header) {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => l.includes(header));
  if (i < 0) throw new Error('não achei: ' + header);
  const out = [];
  for (let k = i + 1; k < lines.length; k++) { out.push(lines[k]); if (/;\s*$/.test(lines[k])) break; }
  return out.join('\n');
}

const b52 = bloco(52), b53 = bloco(53);
const conteudo = valuesAfter(b52, 'INSERT INTO b52_conteudo');
const etapas = valuesAfter(b53, 'INSERT INTO public.construction_template_stages (construction_template_id, name, order_index, concluido_quando, vale_para) VALUES');
if ((conteudo.match(/^\s+\('/gm) || []).length !== 50) throw new Error('esperava 50 tarefas no Bloco 52');
if ((etapas.match(/^\s+\('/gm) || []).length !== 15) throw new Error('esperava 15 etapas no Bloco 53');

const sql = `-- v1-system-content.sql: o conteudo do SISTEMA que o v1 ganhou de 12 a 14/11/2026 e que nao e estrutura.
--
-- Para banco NOVO (desenvolvimento e teste), depois das migrations e do plan-catalog.sql. Em producao estas linhas
-- chegam pela carga (migrate-data copia as linhas sem escritorio); nao rodar la. Pode rodar de novo: o resultado e o mesmo.
--   * plan_features: Cotacoes nos planos Pro e Premium (Bloco 43). Sem elas, lancar cotacao e recusado (fora_do_plano).
--   * os dois modelos de processo do sistema com o conteudo aprovado pelo Pedro (Bloco 52): os mesmos ids e nomes;
--     as fases, as tarefas (com descricao e estimativa) e os checklists sao recriados.
--   * o roteiro de obra do sistema com os 15 marcos (Bloco 53). Sem ele, ensure_office_construction_template()
--     devolve nulo e nenhum escritorio recebe a copia padrao.
-- Gerado por make_seed.mjs a partir de docs/caixas/bloco_43.md, bloco_52.md e bloco_53.md do tramo_v1.
--
-- Uso: Get-Content seed\\v1-system-content.sql -Raw | docker exec -i tramo-api-postgres psql -U tramo -d tramo -v ON_ERROR_STOP=1
BEGIN;

-- ---- Bloco 43: Cotacoes nos planos pagos
INSERT INTO public.plan_features (plan, feature) VALUES ('pro', 'project_quotes'), ('premium', 'project_quotes')
ON CONFLICT DO NOTHING;

-- ---- Bloco 52: os modelos de processo do sistema
INSERT INTO public.project_templates (id, name, is_system, office_id, is_active) VALUES
  ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b', 'Projeto de Arquitetura', true, NULL, true),
  ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d', 'Projeto de Interiores', true, NULL, true)
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE b52_conteudo (modelo uuid, fase_ord int, fase text, tarefa_ord int, tarefa text, descricao text, horas numeric(5,2), checklist text[]) ON COMMIT DROP;
INSERT INTO b52_conteudo (modelo, fase_ord, fase, tarefa_ord, tarefa, descricao, horas, checklist) VALUES
${conteudo}

-- as fases dos dois modelos saem (as tarefas e os checklists delas saem junto, pelas chaves) e entram as do Pedro
DELETE FROM public.project_columns WHERE template_id IN ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b', 'dda1a9f5-cfbf-4a72-b771-c3a402d2763d') AND project_id IS NULL;
INSERT INTO public.project_columns (template_id, title, order_index, color, office_id)
SELECT DISTINCT modelo, fase, fase_ord, '#3B82F6', NULL::uuid FROM b52_conteudo;
INSERT INTO public.project_template_tasks (template_column_id, content, order_index, description, estimated_hours)
SELECT c.id, b.tarefa, b.tarefa_ord, b.descricao, b.horas
  FROM b52_conteudo b JOIN public.project_columns c ON c.template_id = b.modelo AND c.project_id IS NULL AND c.title = b.fase;
INSERT INTO public.project_template_task_checklists (template_task_id, content, order_index)
SELECT t.id, i.item, i.ordem - 1
  FROM b52_conteudo b
  JOIN public.project_columns c ON c.template_id = b.modelo AND c.project_id IS NULL AND c.title = b.fase
  JOIN public.project_template_tasks t ON t.template_column_id = c.id AND t.content = b.tarefa
  CROSS JOIN LATERAL unnest(b.checklist) WITH ORDINALITY AS i(item, ordem);

-- ---- Bloco 53: o roteiro de obra do sistema
INSERT INTO public.construction_templates (id, name, description, office_id, user_id, is_system)
VALUES ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Roteiro padrão de obra', 'Os marcos da obra, do início à entrega.', NULL, NULL, true)
ON CONFLICT (id) DO NOTHING;
DELETE FROM public.construction_template_stages WHERE construction_template_id = '7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53';
INSERT INTO public.construction_template_stages (construction_template_id, name, order_index, concluido_quando, vale_para) VALUES
${etapas}

COMMIT;
`;
fs.writeFileSync(path.resolve(here, '../../../tramo-api/seed/v1-system-content.sql'), sql, 'utf8');
console.log('seed gravado');
