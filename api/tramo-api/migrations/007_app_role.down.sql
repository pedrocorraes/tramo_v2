-- Desfaz a 007: devolve a anon/authenticated o que o baseline concedia e retira os privilegios do tramo_app.
-- O papel em si fica (pode haver conexoes abertas com ele); a API volta a conectar como superusuario quando
-- database.app_password estiver vazio.
GRANT TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON ALL TABLES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM tramo_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE ALL ON TABLES FROM tramo_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM tramo_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM tramo_app;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM tramo_app;
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM tramo_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM tramo_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA auth FROM tramo_app;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM tramo_app;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA auth FROM tramo_app;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions FROM tramo_app;
REVOKE USAGE ON SCHEMA public, auth, extensions FROM tramo_app;
REVOKE anon, authenticated FROM tramo_app;
