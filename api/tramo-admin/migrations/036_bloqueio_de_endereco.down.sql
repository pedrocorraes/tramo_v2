-- Desfaz a 036.
DROP FUNCTION login_ip_blockable(text);
DROP TABLE login_blocks;
ALTER TABLE monitor_settings DROP COLUMN login_block, DROP COLUMN login_block_after, DROP COLUMN login_block_hours;
