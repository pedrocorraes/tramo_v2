-- Senha trocada pelo proprio usuario no painel ("Trocar senha").
-- Os usuarios continuam vindo de AUDIT_USERS (.env); aqui fica so a senha nova (hash bcrypt) de quem trocou.
-- base_hash = o hash do .env no momento da troca: se o administrador gerar senhas novas pelo TramoDeploy ("Usuarios da
-- auditoria"), o hash do .env muda e esta linha deixa de valer (a redefinicao do administrador sempre vence).
CREATE TABLE password_overrides (
  username TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  base_hash TEXT NOT NULL,
  changed_at BIGINT NOT NULL,
  changed_ip TEXT
);
