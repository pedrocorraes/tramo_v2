-- tramo-admin 039: destino de backup em FTP com TLS cujo servidor usa certificado proprio (01/01/2027). Nenhuma autoridade
-- o reconhece; entao quem cadastra confirma o certificado uma vez, e dali em diante so ele e aceito.
-- cert_pin: SHA-256 da chave publica, em base64 (formato do curl --pinnedpubkey). Vazio = certificado comum.
ALTER TABLE backup_destinations ADD COLUMN cert_pin text NOT NULL DEFAULT '' CHECK (cert_pin = '' OR length(cert_pin) = 44);
ALTER TABLE backup_requests ADD COLUMN cert_pin text NOT NULL DEFAULT '' CHECK (cert_pin = '' OR length(cert_pin) = 44);
-- o certificado que o servidor apresentou e o teste nao aceitou, para a tela mostrar: pin, sha256, name, until
ALTER TABLE backup_requests ADD COLUMN found_cert jsonb;
