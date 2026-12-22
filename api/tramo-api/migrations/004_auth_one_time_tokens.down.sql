-- Desfaz a 004. Os links de confirmacao e recuperacao pendentes deixam de valer.
DROP TABLE IF EXISTS auth.one_time_tokens;
