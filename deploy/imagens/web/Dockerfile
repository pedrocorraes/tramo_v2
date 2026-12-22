# Imagem do front do Tramo: o build do Vite (dist/) num nginx sem root. Quem monta o contexto e o
# deploy/local/montar-pacote.ps1: uma pasta com dist/ e o nginx.conf ja com o hash da CSP deste build.
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/nginx.conf
COPY dist /usr/share/nginx/html
# O painel administrativo (build com base /painel/): https://<dominio>/painel/
COPY painel /usr/share/nginx/html/painel

# Sem o hash trocado a CSP bloquearia o app: a imagem nao e montada.
RUN if grep -q '__CSP_HASH__' /etc/nginx/nginx.conf; then echo 'nginx.conf sem o hash da CSP' >&2; exit 1; fi \
 && nginx -t -c /etc/nginx/nginx.conf \
 && chown -R nginx:nginx /usr/share/nginx/html

USER nginx
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/index.html || exit 1

CMD ["nginx", "-g", "daemon off;"]
