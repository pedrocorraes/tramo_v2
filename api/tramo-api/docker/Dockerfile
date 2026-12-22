# Imagem de execucao da API do Tramo (binario Linux64 ja compilado fora do container, via build.cmd).
# O compilador Delphi nao roda em container, entao o build e feito no Windows e a imagem so executa.
# Contexto de build: a pasta backend/  (ver docker-compose.yml).
FROM ubuntu:24.04

# libpq5 : biblioteca cliente do Postgres que o FireDAC carrega com dlopen("libpq.so").
#          O pacote traz so libpq.so.5, entao o link libpq.so precisa ser criado a mao.
# zlib1g : dependencia dinamica do binario Delphi (-lz).
# curl   : usado apenas pelo HEALTHCHECK.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libpq5 zlib1g ca-certificates tzdata curl \
 && ln -s /usr/lib/x86_64-linux-gnu/libpq.so.5 /usr/lib/x86_64-linux-gnu/libpq.so \
 && rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 10001 tramo \
 && useradd --system --uid 10001 --gid tramo --home-dir /app --shell /usr/sbin/nologin tramo

WORKDIR /app
COPY --chown=tramo:tramo tramo-api/bin/Linux64/Release/TramoApi /app/TramoApi
COPY --chown=tramo:tramo tramo-api/config /app/config
# Baseline gerado do Supabase (001 schema, 002 RLS) + migrations proprias da API (003 em diante), na MESMA pasta:
# o Migrate aplica em ordem de numero.
COPY --chown=tramo:tramo db/migrations /app/migrations
COPY --chown=tramo:tramo tramo-api/migrations /app/migrations
RUN chmod 0755 /app/TramoApi \
 && mkdir -p /app/logs /app/storage /data/files /var/log/tramo \
 && chown -R tramo:tramo /app /data/files /var/log/tramo

USER tramo
ENV TRAMO_DAEMON=1 TZ=UTC
EXPOSE 9100

HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD curl -fsS http://127.0.0.1:9100/api/health || exit 1

ENTRYPOINT ["/app/TramoApi"]
