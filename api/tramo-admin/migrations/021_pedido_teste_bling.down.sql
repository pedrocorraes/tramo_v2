DROP TABLE bling_test_orders;
DELETE FROM provider_oauth_states WHERE provider = 'bling-producao';
DELETE FROM provider_tokens WHERE provider = 'bling-producao';
ALTER TABLE provider_oauth_states DROP CONSTRAINT provider_oauth_states_provider_chk;
ALTER TABLE provider_oauth_states ADD CONSTRAINT provider_oauth_states_provider_chk CHECK (provider IN ('bling'));
ALTER TABLE provider_tokens DROP CONSTRAINT provider_tokens_provider_chk;
ALTER TABLE provider_tokens ADD CONSTRAINT provider_tokens_provider_chk CHECK (provider IN ('bling'));
