# Imagem da API administrativa do Tramo (binario Linux64 ja compilado fora do container, via build.cmd).
# O compilador Delphi nao roda em container, entao o build e feito no Windows e a imagem so executa.
# Contexto de build: a pasta api/ (como a tramo-api e a tramo-audit).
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
COPY --chown=tramo:tramo tramo-admin/bin/Linux64/Release/TramoAdmin /app/TramoAdmin
COPY --chown=tramo:tramo tramo-admin/config /app/config
COPY --chown=tramo:tramo tramo-admin/migrations /app/migrations
# A documentacao (Swagger UI) vai na imagem; so e servida quando admin.swagger_enabled=true (homologacao).
COPY --chown=tramo:tramo tramo-admin/www /app/www
RUN chmod 0755 /app/TramoAdmin \
 && mkdir -p /var/log/tramo \
 && chown -R tramo:tramo /app /var/log/tramo

USER tramo
ENV TRAMO_DAEMON=1 TZ=UTC
EXPOSE 9300

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:9300/admin-api/health || exit 1

ENTRYPOINT ["/app/TramoAdmin"]
