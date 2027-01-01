-- Desfaz a 040. Perde a marcacao das paginas e o detalhe por rota e por tipo de registro (a proxima busca os traria de novo).
DROP VIEW communications;
DROP INDEX email_outbox_created_idx;
ALTER TABLE office_usage DROP COLUMN record_counts;
DROP TABLE office_usage_routes;
DROP TABLE usage_ignored_screens;
