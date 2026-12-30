-- desfaz a 028. Quem usava o codigo volta a entrar so com a senha.
DROP TABLE IF EXISTS admin_security;
DROP TABLE IF EXISTS admin_login_tickets;
DROP TABLE IF EXISTS admin_recovery_codes;
ALTER TABLE admin_users DROP CONSTRAINT admin_users_totp_chk;
ALTER TABLE admin_users DROP COLUMN totp_last_step;
ALTER TABLE admin_users DROP COLUMN totp_pending_at;
ALTER TABLE admin_users DROP COLUMN totp_pending_enc;
ALTER TABLE admin_users DROP COLUMN totp_enabled_at;
ALTER TABLE admin_users DROP COLUMN totp_secret_enc;
