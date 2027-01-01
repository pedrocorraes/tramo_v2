-- tramo-admin 036: bloqueio automatico do endereco (IP) que erra demais a senha do painel (pedido do Ralph, 31/12/2026).
-- A regra fica em AdminLoginBlockU. Vale so para a ENTRADA no painel: quem ja esta dentro continua.

ALTER TABLE monitor_settings
  ADD COLUMN login_block       boolean NOT NULL DEFAULT true,
  -- tentativas recusadas do mesmo endereco em uma hora
  ADD COLUMN login_block_after integer NOT NULL DEFAULT 20 CHECK (login_block_after BETWEEN 5 AND 500),
  ADD COLUMN login_block_hours integer NOT NULL DEFAULT 24 CHECK (login_block_hours BETWEEN 1 AND 720);

-- Uma linha por endereco: o bloqueio vale ate until_at. Liberar adianta o until_at e marca released_at, que tambem zera a conta.
CREATE TABLE login_blocks (
  ip          text PRIMARY KEY,
  attempts    integer NOT NULL,
  -- tentativas durante o bloqueio (nao vao para a auditoria, para nao enche-la)
  hits        integer NOT NULL DEFAULT 0,
  blocked_at  timestamptz NOT NULL DEFAULT now(),
  until_at    timestamptz NOT NULL,
  released_at timestamptz
);

-- Pode bloquear este endereco? Nunca um que nao seja da internet (se o nginx deixasse de informar o visitante, todos chegariam com
-- o mesmo endereco interno) nem um de onde alguem da equipe entrou nos ultimos 30 dias.
CREATE FUNCTION login_ip_blockable(p_ip text) RETURNS boolean
LANGUAGE plpgsql STABLE AS $function$
DECLARE
  v_ip inet;
BEGIN
  BEGIN
    v_ip := CAST(p_ip AS inet);
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;
  IF v_ip <<= ANY (CAST(ARRAY['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16', '::/127', '::ffff:0:0/96', 'fc00::/7', 'fe80::/10'] AS inet[])) THEN
    RETURN false;
  END IF;
  RETURN NOT EXISTS (SELECT 1 FROM admin_audit a WHERE a.action = 'login' AND a.ip = p_ip AND a.at > now() - interval '30 days');
END
$function$;
