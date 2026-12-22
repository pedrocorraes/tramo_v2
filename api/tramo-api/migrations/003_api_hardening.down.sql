-- Desfaz a 003: devolve a tabela de controle do Migrate ao estado em que o baseline a deixava (aberta a anon e
-- authenticated). Existe so para o Migrate poder reverter; nao e um estado desejavel.
GRANT ALL ON TABLE public._schema_migrations TO anon, authenticated;
