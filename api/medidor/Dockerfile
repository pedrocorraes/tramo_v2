# Medidor de desempenho do Tramo (Node.js, sem dependencias): le numeros do servidor, dos programas e do Redis.
# Usuario 10001, o mesmo da API do Tramo: e ele que pode ler o log de acesso (volume tramo_api_logs, so leitura).
FROM node:24-alpine
ENV NODE_ENV=production
RUN addgroup -g 10001 -S tramo && adduser -u 10001 -S -G tramo -H tramo \
 && mkdir -p /data /var/log/tramo && chown tramo:tramo /data /var/log/tramo
WORKDIR /app
COPY package.json ./
COPY src ./src
USER tramo
EXPOSE 9500
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:9500/medidor/health || exit 1
CMD ["node", "--max-old-space-size=64", "src/server.js"]
