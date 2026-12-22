-- tramo-admin 004: o catalogo de planos tambem vai para o Tramo (Etapa 4, evento catalog.published).
-- A fila license_outbox passa a aceitar um segundo tipo de evento, que nao pertence a escritorio nenhum:
--   catalog.published  -> payload = {event_id, event_type, occurred_at, catalog: {trial_plan, plans: [...]}}
-- Os eventos de licenca continuam exigindo escritorio (a regra vira uma CHECK ligada ao tipo).

ALTER TABLE license_outbox DROP CONSTRAINT license_outbox_event_type_check;
ALTER TABLE license_outbox ADD CONSTRAINT license_outbox_event_type_check
  CHECK (event_type IN ('license.created', 'license.updated', 'license.renewed', 'license.past_due',
                        'license.suspended', 'license.canceled', 'license.reactivated', 'catalog.published'));
ALTER TABLE license_outbox ALTER COLUMN office_id DROP NOT NULL;
ALTER TABLE license_outbox ADD CONSTRAINT license_outbox_office_chk
  CHECK (event_type = 'catalog.published' OR office_id IS NOT NULL);

-- O ultimo catalogo enfileirado (para nao repetir um catalogo igual ao anterior).
CREATE INDEX license_outbox_catalog_idx ON license_outbox (id DESC) WHERE event_type = 'catalog.published';
