-- tramo-admin 016: usuarios do painel cadastrados pelo proprio painel (Sistema > Usuarios). Quem cria recebe uma senha
-- temporaria, mostrada uma vez; no primeiro acesso a pessoa troca a senha (so consegue trocar a senha, ver quem e e sair
-- ate trocar). Desativar derruba as sessoes e impede o login; ninguem desativa a si mesmo. A linha de comando
-- (--create-user) continua para o primeiro usuario de um servidor novo.

ALTER TABLE admin_users ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
ALTER TABLE admin_users ADD COLUMN created_by text NOT NULL DEFAULT '';
ALTER TABLE admin_users ADD COLUMN deactivated_at timestamptz;
ALTER TABLE admin_users ADD COLUMN password_changed_at timestamptz;
