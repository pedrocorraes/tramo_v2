-- Desfaz a 004. Os eventos catalog.published que ainda estao na fila sao apagados (o catalogo se reenvia a qualquer
-- hora: POST /admin-api/v1/catalog/sync na versao que tem a 004); os de licenca ficam como estao.
DROP INDEX IF EXISTS license_outbox_catalog_idx;
DELETE FROM license_outbox WHERE event_type = 'catalog.published';
ALTER TABLE license_outbox DROP CONSTRAINT license_outbox_office_chk;
ALTER TABLE license_outbox ALTER COLUMN office_id SET NOT NULL;
ALTER TABLE license_outbox DROP CONSTRAINT license_outbox_event_type_check;
ALTER TABLE license_outbox ADD CONSTRAINT license_outbox_event_type_check
  CHECK (event_type IN ('license.created', 'license.updated', 'license.renewed', 'license.past_due',
                        'license.suspended', 'license.canceled', 'license.reactivated'));
