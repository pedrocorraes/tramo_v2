# Imagem do painel de auditoria do Tramo (binario Linux64 ja compilado fora do container, via build.cmd).
# Contexto de build: a pasta api/ (como a tramo-api).
FROM ubuntu:24.04

# libsqlite3-0 : o FireDAC carrega o SQLite com dlopen("libsqlite3.so"); o pacote traz so libsqlite3.so.0, entao o
#                link libsqlite3.so e criado a mao (o mesmo caso do libpq da API).
# zlib1g       : dependencia dinamica do binario Delphi (-lz).
# curl         : usado apenas pelo HEALTHCHECK.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libsqlite3-0 zlib1g ca-certificates tzdata curl \
 && ln -s /usr/lib/x86_64-linux-gnu/libsqlite3.so.0 /usr/lib/x86_64-linux-gnu/libsqlite3.so \
 && rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 10001 tramo \
 && useradd --system --uid 10001 --gid tramo --home-dir /app --shell /usr/sbin/nologin tramo

WORKDIR /app
COPY --chown=tramo:tramo tramo-audit/bin/Linux64/Release/TramoAudit /app/TramoAudit
COPY --chown=tramo:tramo tramo-audit/config /app/config
COPY --chown=tramo:tramo tramo-audit/migrations /app/migrations
COPY --chown=tramo:tramo tramo-audit/www /app/www
RUN chmod 0755 /app/TramoAudit \
 && mkdir -p /data /var/log/tramo \
 && chown -R tramo:tramo /app /data

USER tramo
ENV TRAMO_DAEMON=1 TZ=UTC
EXPOSE 9200

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:9200/auditoria/api/health || exit 1

ENTRYPOINT ["/app/TramoAudit"]
