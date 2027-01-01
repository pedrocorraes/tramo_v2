# Medidor de desempenho

Programa à parte (Node 24, sem dependências) que mede o servidor, cada programa e o Redis a cada 10 segundos e responde às abas **Desempenho** e **Redis** do painel (Monitor e alertas).

**Por que separado da `tramo-admin`:** quem mede não pode cair junto com quem é medido. Ele não usa o banco nem a API do painel, não depende de nenhum outro container para subir e tem teto de 128 MB e meio processador. Consultar não mede: a resposta sai da memória.

## Rotas

| Rota | O que devolve |
|---|---|
| `GET /medidor/health` | sem senha: no ar e medindo (503 se parou de medir há 6 leituras) |
| `GET /medidor/v1/desempenho?periodo=1h&de=servidor` | tudo de agora e o histórico de um item (`servidor` ou um programa) |
| `GET /medidor/v1/redis?periodo=1h` | o Redis de agora e o histórico dele |

`periodo`: `1h` (pontos de 10 s), `6h` (1 min), `24h` (5 min) ou `7d` (30 min). Cada ponto tem a média e o pico.

**Acesso:** `Authorization: Bearer <validade>.<HMAC-SHA256 de "medidor."+validade>`. Quem entrega o passe é a `tramo-admin` (`GET /admin-api/v1/monitor/pass`, 12 horas); os dois dividem o `MEDIDOR_SECRET` do `.env`. Depois disso a consulta não passa mais por ela.

## De onde vêm os números

- **Servidor:** `/proc`.
- **Processador e memória de cada programa:** cgroup v2 do Linux, montado só para leitura. O `deploy/servidor/medidor.sh` (cron, a cada minuto) diz qual container é de qual programa. Ele **não tem acesso ao Docker**, que daria o controle do servidor.
- **No ar e tempo de resposta:** a rota de saúde de cada um, pela rede interna. Duas falhas seguidas = fora do ar.
- **Movimento da API:** o log de acesso que ela já grava. Só rota, tempo e situação; nada de usuário ou endereço.
- **Redis:** `INFO`, `SLOWLOG` e `SCAN` (a cada 5 minutos, só para contar). Nenhuma chave nem valor sai dele.

O que não dá para ler aparece como "não medido". O histórico fica na memória e vai para `/data/historico.json` a cada 5 minutos e ao desligar.

Variáveis: ver o começo de `src/server.js`. Bateria: `node api/baterias/medidor.cjs` (sem Docker e sem banco).
