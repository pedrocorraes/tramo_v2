'use strict';
// Bloco K: inconsistencias nos dados do banco INTEIRO do alvo (nao so do cenario).
//   K1 dado no escritorio errado · K2 arquivos orfaos · K3 protecao do banco · K4 acessos esquecidos
// K1 e K3 com achado = FALHA. K2 e K4 = ATENCAO (podem ser legitimos; o relatorio lista os ids).

const EX = 5;   // exemplos por achado

module.exports = async function blocoK(ctx) {
  const { db, R } = ctx;
  R.secao('K. Inconsistencias nos dados');
  const registrar = (id, titulo, gravidade, total, exemplos) => {
    if (total > 0) {
      R.add(id, titulo, gravidade, `${total} linha(s): ${exemplos.slice(0, EX).join(', ')}`);
      R.achado({ id, titulo, gravidade, total, exemplos: exemplos.slice(0, EX) });
    } else R.add(id, titulo, 'OK');
  };
  const seguro = (id, titulo, fn) => {
    try { fn(); } catch (e) {
      const txt = String(e.stderr || e.message);
      R.pulado(id, titulo, 'a consulta falhou: ' + (txt.split('\n').find((l) => /ERROR/.test(l)) || txt.slice(0, 200)));
    }
  };

  // ---------------- K1: dado no escritorio errado ----------------
  seguro('K1', 'Dado no escritorio errado', () => {
    // as ligacoes (FK de uma coluna) do public, com o "escritorio" de cada lado
    const fks = db.linhas(`
      select c.conrelid::regclass::text, a.attname, c.confrelid::regclass::text, af.attname,
        exists (select 1 from pg_attribute x where x.attrelid = c.conrelid and x.attname = 'office_id' and not x.attisdropped),
        exists (select 1 from pg_attribute x where x.attrelid = c.confrelid and x.attname = 'office_id' and not x.attisdropped),
        exists (select 1 from pg_attribute x where x.attrelid = c.conrelid and x.attname = 'id' and not x.attisdropped)
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute af on af.attrelid = c.confrelid and af.attnum = c.confkey[1]
      where c.contype = 'f' and array_length(c.conkey, 1) = 1 and c.connamespace = 'public'::regnamespace
        and c.confrelid <> 'public.offices'::regclass
      order by 1, 2`).map(([filho, col, pai, pk, fOf, pOf, fId]) => ({ filho, col, pai, pk, fOf: fOf === 't', pOf: pOf === 't', fId: fId === 't' }));
    const nomeTab = (t) => (t.includes('.') ? t : 'public.' + t);
    // o escritorio da linha apontada: a coluna office_id do pai, ou o perfil quando o pai e uma pessoa
    const ehPessoa = (t) => t === 'auth.users' || t === 'profiles' || t === 'public.profiles';
    const escritorioPai = (fk, alias) => {
      if (fk.pOf) return { join: `join ${nomeTab(fk.pai)} ${alias} on ${alias}.${fk.pk} = t.${fk.col}`, expr: `${alias}.office_id` };
      if (ehPessoa(fk.pai)) return { join: `join public.profiles ${alias} on ${alias}.id = t.${fk.col}`, expr: `${alias}.office_id` };
      return null;
    };
    const consultas = [];
    // 1) tabela com office_id: o escritorio da linha tem de ser o mesmo da linha apontada
    for (const fk of fks.filter((f) => f.fOf)) {
      const p = escritorioPai(fk, 'p');
      if (!p) continue;
      consultas.push({ rotulo: `${fk.filho}.${fk.col} -> ${fk.pai}`, sql:
        `select count(*), string_agg(x, ',') from (select ${fk.fId ? 't.id::text' : 't.ctid::text'} as x from ${nomeTab(fk.filho)} t ${p.join}
         where t.office_id is not null and ${p.expr} is not null and t.office_id <> ${p.expr} limit 1000) s` });
    }
    // 2) tabela sem office_id: as linhas apontadas por ela tem de ser do mesmo escritorio entre si
    const semOffice = {};
    for (const fk of fks.filter((f) => !f.fOf)) (semOffice[fk.filho] = semOffice[fk.filho] || []).push(fk);
    for (const [tab, lista] of Object.entries(semOffice)) {
      const lados = lista.map((fk, i) => ({ fk, p: escritorioPai(fk, 'p' + i) })).filter((x) => x.p);
      if (lados.length < 2) continue;
      const ref = lados[0];
      for (const outro of lados.slice(1)) {
        consultas.push({ rotulo: `${tab}: ${ref.fk.col} x ${outro.fk.col}`, sql:
          `select count(*), string_agg(x, ',') from (select ${ref.fk.fId || lista[0].fId ? 't.id::text' : 't.ctid::text'} as x from ${nomeTab(tab)} t ${ref.p.join} ${outro.p.join}
           where ${ref.p.expr} is not null and ${outro.p.expr} is not null and ${ref.p.expr} <> ${outro.p.expr} limit 1000) s` });
      }
    }
    let ligacoes = 0;
    for (const c of consultas) {
      let linha;
      try { linha = db.linhas(c.sql)[0]; } catch (e) { continue; }
      ligacoes++;
      const n = Number(linha[0]);
      if (n > 0) {
        R.add('K1', `Escritorio diferente na ligacao ${c.rotulo}`, 'FALHA', `${n} linha(s): ${(linha[1] || '').split(',').slice(0, EX).join(', ')}`);
        R.achado({ id: 'K1', titulo: `Escritorio diferente: ${c.rotulo}`, gravidade: 'FALHA', total: n, exemplos: (linha[1] || '').split(',').slice(0, EX) });
      }
    }
    if (!R.achados.some((a) => a.id === 'K1')) R.add('K1', `Nenhum dado no escritorio errado (${ligacoes} ligacoes conferidas pelo catalogo)`, 'OK');
  });

  // ---------------- K2: arquivos orfaos ----------------
  seguro('K2', 'Arquivos orfaos', () => {
    const disco = new Set(db.noContainerApi('cd /data/files && find . -type f ! -name "*.tmp" | sed "s|^./||"').split('\n').filter(Boolean));
    // so as tabelas que existem neste banco (a simulacao pode estar sem a 011, por exemplo)
    const fontes = [
      ['project_files', `select 'project-files', file_path from public.project_files where file_path is not null`],
      ['project_references', `select 'project-files', url from public.project_references where url is not null`],
      ['project_quotes', `select 'project-files', file_path from public.project_quotes where file_path is not null`],
      ['project_items', `select 'project-files', image_url from public.project_items where image_url is not null`],
      ['project_construction_notes', `select 'construction_media', u from public.project_construction_notes, unnest(image_urls) u`],
      ['lancamento_anexos', `select 'lancamento-anexos', arquivo_path from public.lancamento_anexos where arquivo_path is not null`],
      ['profiles', `select 'avatars', avatar_url from public.profiles where avatar_url is not null and avatar_url <> ''`],
      ['offices', `select 'logos', logo_url from public.offices where logo_url is not null and logo_url <> ''`],
      ['profiles', `select 'logos', office_logo_url from public.profiles where office_logo_url is not null and office_logo_url <> ''`],
    ];
    const existem = new Set(db.linhas(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`).map((x) => x[0]));
    const refs = db.linhas(fontes.filter(([t]) => existem.has(t)).map(([, s]) => s).join('\nunion all '));
    const itens = new Set(db.linhas('select id from public.project_items').map((x) => x[0]));
    // o caminho guardado pode ser so o caminho, a URL publica da API (?b=&p=) ou a URL antiga do Supabase
    const normalizar = (bucket, v) => {
      if (!v) return null;
      const m = /[?&]p=([^&]+)/.exec(v);
      if (m) return decodeURIComponent(m[1]);
      const sup = new RegExp('/(?:object/(?:public|sign)/)?' + bucket.replace('-', '\\-') + '/([^?]+)').exec(v);
      if (sup) return decodeURIComponent(sup[1]);
      if (/^https?:/i.test(v)) return null;   // URL de fora: nao e arquivo nosso
      return v.replace(/^\/+/, '');
    };
    const conhecidos = new Set();
    const semArquivo = [];
    for (const [bucket, v] of refs) {
      const p = normalizar(bucket, v);
      if (!p) continue;
      const k = `${bucket}/${p}`;
      conhecidos.add(k);
      if (!disco.has(k)) semArquivo.push(k);
    }
    const semRegistro = [];
    for (const k of disco) {
      if (conhecidos.has(k)) continue;
      // fotos dos eletros (Item 302): <projeto>/itens/<item>/..., valem enquanto o item existe
      const it = /^project-files\/[^/]+\/itens\/([0-9a-f-]{36})\//.exec(k);
      if (it && itens.has(it[1])) continue;
      semRegistro.push(k);
    }
    registrar('K2a', `Arquivo no disco sem registro no banco (${disco.size} arquivos no volume)`, 'ATENCAO', semRegistro.length, semRegistro);
    registrar('K2b', 'Registro no banco apontando para arquivo que nao existe', 'ATENCAO', semArquivo.length, semArquivo);
  });

  // ---------------- K3: protecao do banco ----------------
  seguro('K3', 'Protecao do banco', () => {
    // sem RLS so e problema se anon ou authenticated tem algum privilegio na tabela (sem grant, ninguem le de qualquer jeito)
    const acesso = `(has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))`;
    const semRls = db.linhas(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity and ${acesso} order by 1`).map((x) => x[0]);
    registrar('K3a', 'Tabela do public sem RLS e com acesso para anon ou authenticated', 'FALHA', semRls.length, semRls);
    const semPolicy = db.linhas(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relrowsecurity
      and has_table_privilege('authenticated', c.oid, 'SELECT') and not exists (select 1 from pg_policy p where p.polrelid = c.oid) order by 1`).map((x) => x[0]);
    registrar('K3b', 'Tabela liberada para authenticated, com RLS e nenhuma policy (ninguem le; confira se e de proposito)', 'ATENCAO', semPolicy.length, semPolicy);
    const definer = db.linhas(`select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%') order by 1`).map((x) => x[0]);
    registrar('K3c', 'Funcao SECURITY DEFINER sem search_path fixo', 'FALHA', definer.length, definer);
    const grants = db.linhas(`select g.grantee || ' ' || g.privilege_type || ' ' || g.table_name from information_schema.role_table_grants g
      where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated', 'PUBLIC') and g.privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES') order by 1`).map((x) => x[0]);
    registrar('K3d', 'Privilegio perigoso (TRUNCATE, TRIGGER, REFERENCES) para anon ou authenticated', 'FALHA', grants.length, grants);
    const papel = db.linhas(`select rolname from pg_roles where rolname in ('tramo_app', 'anon', 'authenticated') and (rolsuper or rolcreaterole or rolcreatedb)`).map((x) => x[0]);
    registrar('K3e', 'Papel da aplicacao com poder de superusuario, de criar papel ou banco', 'FALHA', papel.length, papel);
    const mig = db.linhas(`select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relname = '_schema_migrations' and (has_table_privilege('authenticated', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'SELECT'))`).map((x) => x[0]);
    registrar('K3f', 'Tabela de controle das migrations legivel por anon ou authenticated', 'FALHA', mig.length, mig);
    // o grant do anon vem do padrao do Supabase e muitas policies antigas valem para "public"; quem protege e a condicao.
    // Aqui: policy que vale para quem nao entrou (anon ou public) SEM condicao nenhuma (true), ou seja, aberta a qualquer um.
    const aberta = (col) => `coalesce(regexp_replace(${col}, '[()\\s]', '', 'g'), 'true') = 'true'`;
    const anonPolicy = db.linhas(`select tablename || ' (' || policyname || ', ' || cmd || ')' from pg_policies
      where schemaname = 'public' and (roles && array['public', 'anon']::name[]) and ${aberta('qual')} and ${aberta('with_check')} order by 1`).map((x) => x[0]);
    registrar('K3g', 'Policy sem condicao que vale para quem nao entrou (anon ou public)', 'FALHA', anonPolicy.length, anonPolicy);
    // K3h: o schema app (013) tem funcoes DEFINER que leem o public sem identidade; so o tramo_app pode chega-las.
    // Funcao de app sem DEFINER ou sem search_path tambem e achado (rodaria como quem chama, ou sequestravel).
    // (um GRANT para PUBLIC aparece como USAGE do anon)
    const appAberto = db.linhas(`select 'schema app: USAGE para ' || r from unnest(array['anon', 'authenticated']) r
        where case when to_regnamespace('app') is null then false else has_schema_privilege(r, 'app', 'USAGE') end
      union all
      select 'app.' || p.proname || ': ' || x.motivo from pg_proc p
        cross join lateral (values
          (case when has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE')
                then 'executavel por anon/authenticated' end),
          (case when not p.prosecdef then 'nao e SECURITY DEFINER' end),
          (case when not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') then 'sem search_path' end)) x(motivo)
       where p.pronamespace = to_regnamespace('app') and x.motivo is not null order by 1`).map((x) => x[0]);
    registrar('K3h', 'Schema app aberto alem do tramo_app (ou funcao dele sem DEFINER/search_path)', 'FALHA', appAberto.length, appAberto);
  });

  // ---------------- K4: acessos esquecidos ----------------
  seguro('K4', 'Acessos esquecidos', () => {
    const socios = db.linhas(`select o.id::text || ' (' || count(p.id) filter (where p.role = 'owner' and p.is_active) || ' socios)' from public.offices o
      left join public.profiles p on p.office_id = o.id group by o.id having count(p.id) filter (where p.role = 'owner' and p.is_active) <> 1 order by 1`).map((x) => x[0]);
    registrar('K4a', 'Escritorio sem Socio ativo, ou com mais de um', 'ATENCAO', socios.length, socios);
    const semEsc = db.linhas(`select id::text from public.profiles where is_active and office_id is null`).map((x) => x[0]);
    registrar('K4b', 'Perfil ativo sem escritorio', 'ATENCAO', semEsc.length, semEsc);
    // pessoa arquivada nao pode ter papel (Bloco 9): confere como a propria pessoa, pela funcao do banco
    const arquivadas = db.linhas(`select id from public.profiles where (not is_active or archived_at is not null) and coalesce(is_pending, false) = false limit 100`).map((x) => x[0]);
    const comPapel = [];
    for (const id of arquivadas) {
      const r = db.comoUsuario(id, `select public.has_role(array['owner','admin','manager','team','member'])`);
      if (r.ok && /(^|\n)t\s*$/.test(r.out)) comPapel.push(id);
    }
    registrar('K4c', `Pessoa arquivada que ainda tem papel no banco (${arquivadas.length} conferidas)`, 'FALHA', comPapel.length, comPapel);
    const naoConf = db.linhas(`select id::text from auth.users where email_confirmed_at is null and created_at < now() - interval '30 days'`).map((x) => x[0]);
    registrar('K4d', 'Conta nao confirmada ha mais de 30 dias', 'ATENCAO', naoConf.length, naoConf);
    const vencidos = db.linhas(`select id::text from public.project_guests where status = 'pending' and expires_at < now()`).map((x) => x[0]);
    registrar('K4e', 'Convite do portal pendente e ja vencido (cancelar)', 'ATENCAO', vencidos.length, vencidos);
    const encerrados = db.linhas(`select g.id::text from public.project_guests g join public.projects p on p.id = g.project_id
      where g.status = 'active' and (p.archived or p.lost)`).map((x) => x[0]);
    registrar('K4f', 'Convidado ativo em projeto arquivado ou perdido', 'ATENCAO', encerrados.length, encerrados);
    const pendentes = db.linhas(`select p.id::text from public.profiles p where coalesce(p.is_pending, false) and p.created_at < now() - interval '14 days'`).map((x) => x[0]);
    registrar('K4g', 'Convite de equipe pendente ha mais de 14 dias', 'ATENCAO', pendentes.length, pendentes);
  });
};
