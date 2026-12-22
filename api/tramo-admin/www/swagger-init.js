// Abre a documentacao da API administrativa. Fica num arquivo a parte porque a pagina nao aceita script no meio do HTML
// (a politica de seguranca so libera scripts do proprio endereco).
window.onload = function () {
  window.ui = SwaggerUIBundle({
    url: '/admin-api/swagger.json',
    dom_id: '#swagger-ui',
    deepLinking: true,
    presets: [
      SwaggerUIBundle.presets.apis,
      SwaggerUIStandalonePreset.slice(1) // sem a barra do topo
    ],
    plugins: [SwaggerUIBundle.plugins.DownloadUrl],
    layout: 'StandaloneLayout',
    validatorUrl: null,
    filter: true,
    // o token digitado em Authorize nao fica guardado no navegador: ao recarregar a pagina, entra-se de novo
    persistAuthorization: false
  });
};
