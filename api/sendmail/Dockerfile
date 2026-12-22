# Servico de envio de e-mail do Tramo (Node.js + nodemailer).
# Duas etapas: instala so as dependencias de producao (npm ci, versoes travadas no package-lock.json) e copia para uma
# imagem final minima, sem npm, sem ferramentas de build e rodando como usuario sem privilegios.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
USER node
EXPOSE 8025
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8025/health || exit 1
CMD ["node", "src/server.js"]
