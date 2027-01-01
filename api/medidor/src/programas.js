'use strict';

// Pergunta a cada programa se ele responde, pela rede interna, e quanto demora. So rotas de saude: nada passa pelo painel.

const http = require('node:http');
const net = require('node:net');

const ESPERA = 4000;
const agoraMs = () => performance.now();

/** Qualquer resposta abaixo de 500 quer dizer que o programa esta atendendo. */
function pedir({ host, porta, caminho }) {
  return new Promise((pronto) => {
    const inicio = agoraMs();
    const req = http.get({ host, port: porta, path: caminho, agent: false, timeout: ESPERA }, (res) => {
      res.resume();
      res.on('end', () => pronto(res.statusCode < 500 ? agoraMs() - inicio : null));
      res.on('error', () => pronto(null));
    });
    const limite = setTimeout(() => req.destroy(), ESPERA);
    req.on('timeout', () => req.destroy());
    req.on('error', () => pronto(null));
    req.on('close', () => { clearTimeout(limite); pronto(null); });
  });
}

/** O Postgres responde ao pedido de SSL antes de qualquer senha: prova que ele atende, sem credencial e sem sujar o log dele. */
function perguntarAoPostgres({ host, porta }) {
  return new Promise((pronto) => {
    const inicio = agoraMs();
    const s = net.connect({ host, port: porta });
    s.setTimeout(ESPERA, () => s.destroy());
    s.on('connect', () => s.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])));
    s.once('data', (d) => { pronto(d[0] === 0x53 || d[0] === 0x4e ? agoraMs() - inicio : null); s.end(); });
    s.on('error', () => pronto(null));
    s.on('close', () => pronto(null));
  });
}

module.exports = { medir: (alvo) => (alvo.tipo === 'postgres' ? perguntarAoPostgres(alvo) : pedir(alvo)) };
