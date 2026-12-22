'use strict';
// Bloco E: arquivos (link assinado, tipo pelo conteudo, tamanho, apagar do disco, publicos).
const { data, sleep } = require('../lib/http.cjs');
const { PNG, PDF, FALSOS, pngGrande } = require('../lib/arquivos.cjs');
const negado = (s) => s === 403 || s === 404;
const recusado = (s) => s >= 400 && s < 500;

module.exports = async function blocoE(ctx) {
  const { http, db, fx, R, opts } = ctx;
  const { A } = fx;
  const ger = A.gerente.token;
  R.secao('E. Arquivos');
  const existe = (bucket, p) => { try { db.noContainerApi(`test -f '/data/files/${bucket}/${p.replace(/'/g, '')}'`); return true; } catch (e) { return false; } };
  const assinar = async (bucket, path, tok, extra) => http.call('POST', '/api/v1/files/sign', { bucket, path, ...(extra || {}) }, tok);
  const baixar = (url) => fetch(url, { redirect: 'manual' }).then((r) => r.status);

  // E.1: link assinado nao se forja
  {
    const s = data(await assinar('project-files', A.arquivoGerente.file_path, ger)) || {};
    const url = s.url;
    if (!url) { R.falha('E.1', 'Link assinado nao se forja', 'a assinatura do arquivo de controle falhou'); }
    else {
      const ok = await baixar(url);
      const u = new URL(url);
      const sig = u.searchParams.get('s') || '';
      const troca = new URL(url); troca.searchParams.set('s', (sig[0] === 'a' ? 'b' : 'a') + sig.slice(1));
      const outro = new URL(url); outro.searchParams.set('p', A.arquivoColab.file_path);
      const prazo = new URL(url); prazo.searchParams.set('e', String(Number(u.searchParams.get('e') || 0) + 86400 * 30));
      const st = [await baixar(troca.toString()), await baixar(outro.toString()), await baixar(prazo.toString())];
      const trav = await assinar('project-files', `${A.p1}/../../lancamento-anexos/${A.anexo.arquivo_path}`, ger);
      const trav2 = await assinar('project-files', '../../etc/passwd', ger);
      R.ok('E.1', 'Link assinado: abre; com assinatura trocada, outro arquivo ou prazo esticado da 403; ../ e recusado', ok === 200 && st.every((x) => x === 403) && recusado(trav.status) && recusado(trav2.status),
        `controle ${ok}; trocado/outro/prazo ${st.join('/')}; ../ ${trav.status} e ${trav2.status}`);
    }
    if (opts.rapido) R.pulado('E.1b', 'Link assinado vence', 'rodada --rapido (o teste espera 65 s)');
    else {
      const curto = data(await assinar('project-files', A.arquivoGerente.file_path, ger, { expires_in: 60 })) || {};
      const antes = curto.url ? await baixar(curto.url) : 0;
      await sleep(65000);
      const depois = curto.url ? await baixar(curto.url) : 0;
      R.ok('E.1b', 'Link assinado de 1 minuto deixa de abrir depois do prazo', antes === 200 && depois === 403, `antes ${antes}, depois ${depois}`);
    }
  }

  // E.2: tipo conferido pelo conteudo
  {
    const passou = [];
    for (const f of FALSOS) {
      const r = await http.upload(`/api/v1/project-files/upload?project_id=${A.p1}&folder_id=${A.pasta}&name=${encodeURIComponent(f.arquivo)}`, f.bytes, f.mime, ger);
      if (!recusado(r.status)) passou.push(`${f.nome}: ${r.status}`);
    }
    const anexoFalso = await http.upload(`/api/v1/finance/attachments/upload?lancamento_id=${A.lancamento}&name=boleto.pdf`, FALSOS[4].bytes, 'application/pdf', A.socio.token);
    if (!recusado(anexoFalso.status)) passou.push(`HTML como comprovante PDF: ${anexoFalso.status}`);
    const avatarFalso = await http.upload('/api/v1/files/avatars', Buffer.from('<svg onload="alert(1)"/>'), 'image/png', A.colab.token);
    if (!recusado(avatarFalso.status)) passou.push(`SVG como avatar PNG: ${avatarFalso.status}`);
    R.ok('E.2', `${FALSOS.length + 2} arquivos disfarcados recusados (executavel, texto, Word com macro, .doc, HTML como PDF, SVG como PNG)`, passou.length === 0, passou.join('; '));
  }

  // E.3: limite de tamanho
  {
    const obra = await http.upload(`/api/v1/construction/images/upload?project_id=${A.p1}&name=grande.png`, pngGrande(11), 'image/png', A.socio.token);
    const anexo = await http.upload(`/api/v1/finance/attachments/upload?lancamento_id=${A.lancamento}&name=grande.pdf`, Buffer.concat([PDF, Buffer.alloc(6 * 1024 * 1024)]), 'application/pdf', A.socio.token);
    const avatar = await http.upload('/api/v1/files/avatars', pngGrande(3), 'image/png', A.colab.token);
    R.ok('E.3', 'Acima do limite e recusado (foto de obra 11 MB, comprovante 6 MB, avatar 3 MB)', recusado(obra.status) && recusado(anexo.status) && recusado(avatar.status),
      `obra ${obra.status}, comprovante ${anexo.status}, avatar ${avatar.status}`);
  }

  // E.4: apagou, sumiu do disco
  {
    const caminho = A.anexo.arquivo_path;
    const url = (data(await assinar('lancamento-anexos', caminho, A.socio.token)) || {}).url;
    const antes = existe('lancamento-anexos', caminho);
    const del = await http.call('DELETE', `/api/v1/finance/attachments/${A.anexo.id}`, undefined, A.socio.token);
    const depois = existe('lancamento-anexos', caminho);
    const link = url ? await baixar(url) : 0;
    const pf = A.arquivoColab.file_path;
    const antesPf = existe('project-files', pf);
    const delPf = await http.call('DELETE', `/api/v1/project-files/${A.arquivoColab.id}`, undefined, ger);
    const depoisPf = existe('project-files', pf);
    R.ok('E.4', 'Comprovante e arquivo de projeto apagados saem do disco e o link antigo para de abrir',
      antes && del.status === 200 && !depois && negado(link) && antesPf && delPf.status === 200 && !depoisPf,
      `comprovante: antes ${antes}, apagar ${del.status}, depois ${depois}, link ${link}; projeto: antes ${antesPf}, apagar ${delPf.status}, depois ${depoisPf}`);
  }

  // E.5: so avatar e logo sao publicos
  {
    const av = data(await http.upload('/api/v1/files/avatars', PNG, 'image/png', A.colab.token)) || {};
    const pub = av.url ? await baixar(av.url) : 0;
    const semAss = await baixar(`${http.base}/api/v1/files/object?b=project-files&p=${encodeURIComponent(A.arquivoGerente.file_path)}`);
    const comoPub = await baixar(`${http.base}/api/v1/files/public?b=project-files&p=${encodeURIComponent(A.arquivoGerente.file_path)}`);
    const anexoPub = await baixar(`${http.base}/api/v1/files/public?b=lancamento-anexos&p=x`);
    R.ok('E.5', 'Avatar abre sem login; arquivo de projeto e comprovante nao', pub === 200 && negado(semAss) && negado(comoPub) && negado(anexoPub),
      `avatar ${pub}, arquivo sem assinatura ${semAss}, arquivo como publico ${comoPub}, comprovante como publico ${anexoPub}`);
  }
};
