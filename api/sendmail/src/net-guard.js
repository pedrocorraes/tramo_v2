'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');
const { HttpError } = require('./errors');

/**
 * Este servico conecta no host que o chamador manda. Mesmo com a chave de API, ele nao pode virar uma ponte para a rede
 * interna (SSRF): por padrao recusa loopback, redes privadas, link-local (inclui o endereco de metadados de nuvem
 * 169.254.169.254), CGNAT, multicast e reservados. A resolucao de nome e feita AQUI e a conexao vai para o IP escolhido
 * (com o nome original so no SNI/validacao do certificado), entao nao da para trocar o IP depois da checagem.
 */
const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(addr, prefix, 'ipv4');
for (const [addr, prefix] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001:db8::', 32],
  ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) blocked.addSubnet(addr, prefix, 'ipv6');
// Nao ha regra para ::ffff:0:0/96 de proposito: o BlockList do Node trata TODO IPv4 como "mapeado em IPv6", entao essa
// regra bloquearia a internet inteira. Um IPv6 mapeado (::ffff:127.0.0.1) ja cai nas regras de IPv4 acima.

function isBlockedAddress(ip) {
  const family = net.isIPv6(ip) ? 'ipv6' : 'ipv4';
  return blocked.check(ip, family);
}

/**
 * Devolve { ip, servername } para conectar. IPv4 tem preferencia: IPv6 quebrado na VPS e uma das causas mais comuns de
 * envio lento (a conexao espera estourar o tempo antes de cair para IPv4).
 */
async function resolveSmtpHost(host, cfg) {
  if (net.isIP(host)) {
    if (!cfg.allowPrivateSmtp && isBlockedAddress(host)) {
      throw new HttpError(400, 'BLOCKED_HOST', 'Este endereco de SMTP nao e permitido (rede interna ou reservada)');
    }
    return { ip: host, servername: null };
  }
  let addresses;
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch (err) {
    throw new HttpError(502, 'SMTP_DNS', `Nao foi possivel resolver o servidor SMTP "${host}" (${err.code || 'erro de DNS'})`);
  }
  const usable = addresses.filter((a) => cfg.allowPrivateSmtp || !isBlockedAddress(a.address));
  if (usable.length === 0) {
    throw new HttpError(400, 'BLOCKED_HOST', 'Este servidor de SMTP resolve para um endereco nao permitido (rede interna ou reservada)');
  }
  usable.sort((a, b) => a.family - b.family); // 4 antes de 6
  return { ip: usable[0].address, servername: host };
}

module.exports = { isBlockedAddress, resolveSmtpHost };
