# security-sweep

Testes de segurança do Tramo v2, contra a pilha local. Há duas ferramentas aqui:

- **`seguranca.cjs`** (desde 21/11/2026): o app que roda os testes de segurança que dá para automatizar (os ids A.1 a K vêm do antigo checklist 05, que saiu em 28/11/2026; hoje o próprio app os define) e procura inconsistências nos dados. Gera um relatório em HTML. **Use este.**
- **`cross-tenant-check.cjs` e `role-check.cjs`**: as duas varreduras antigas, só para a simulação. O `seguranca.cjs --alvo sim` roda as duas e põe o resultado como B.1 e C.1.

Nunca rode contra o banco real. O `seguranca.cjs` tem uma trava: só aceita API em `127.0.0.1` ou `localhost` e os containers `tramo-api-postgres` ou `tramo-sim-postgres`.

## seguranca.cjs

### Rodar no desenvolvimento

O cenário de teste faz mais pedidos de autenticação por minuto do que o limite por IP deixa. Por isso são **duas rodadas**, como nas baterias de [../baterias/](../baterias/README.md).

```powershell
# 1) com o limite desligado: blocos A a F e K (uns 5 minutos; 3 com --rapido)
cd C:\GitdigitallTI\tramo_v2\api\tramo-api
$env:AUTH_IP_LIMIT='0'; docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d api; Remove-Item Env:AUTH_IP_LIMIT
cd ..\security-sweep
node seguranca.cjs

# 2) com o limite normal de volta: só o A.5
cd ..\tramo-api
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d api
cd ..\security-sweep
node seguranca.cjs --rate
```

O banco de desenvolvimento precisa ter o `seed/v1-system-content.sql`. Sem ele, as Cotações ficam fora de todos os planos e o cenário para na cotação.

| Opção | O que faz |
|---|---|
| `--alvo dev` (padrão) ou `sim` | Escolhe a pilha |
| `--blocos A,C,K` | Roda só esses blocos |
| `--rapido` | Pula o A.9 e o E.1b, que esperam cerca de 1 minuto cada |
| `--rate` | Só o A.5, com o limite por IP ligado |
| `--so-consistencia` | Só o bloco K, sem criar cenário. Serve para a simulação depois de cada ensaio de migração |
| `--manter` | Não apaga o cenário, para olhar na tela. As contas são `seg.<execução>.<papel>@exemplo.com` e a senha está em `lib/fixture.cjs` |
| `--limpar` | Apaga todas as sobras `seg.*@exemplo.com` (banco e arquivos) e sai |

**Saída:** 0 sem falha, 1 com falha, 2 se a preparação não deu certo. O relatório fica em `relatorios/seguranca-<alvo>-<data>.html`, com um `.json` ao lado. Ele não tem token, senha nem hash, só ids.

### O que ele faz

1. **Monta um cenário pela API**, em cerca de 40 s:
   - **Escritório A:** Sócio, Admin, Gerente, Coordenador e Colaborador, os projetos P1 (com equipe) e P2 (sem equipe), uma tarefa, arquivos, uma referência, um item, uma ata, uma cotação com arquivo, um lançamento com comprovante, uma etapa de obra e um convidado do portal.
   - **Escritório B:** o Sócio e três contas para os testes de sessão.
   - As contas são confirmadas pelo Mailpit, como uma pessoa faria.
2. **Roda os blocos de testes (A a K):**
   - A: sessão e senha.
   - B: um escritório não vê o outro.
   - C: papéis.
   - D: portal.
   - E: arquivos.
   - F: banco e API.
   - Cada teste leva o id do checklist.
3. **Procura inconsistências no banco inteiro (bloco K)**, não só no cenário:
   - **K1, dado no escritório errado:** em toda ligação do catálogo, a linha e a linha apontada têm de ser do mesmo escritório. As tabelas novas entram sozinhas.
   - **K2, arquivos órfãos:** arquivo no volume sem registro no banco, e registro sem arquivo.
   - **K3, proteção do banco:** procura:
     - tabela sem RLS e aberta para os papéis do app;
     - função `SECURITY DEFINER` sem `search_path`;
     - privilégios perigosos;
     - policy aberta para quem não entrou;
     - papel do app com poder de superusuário.
   - **K4, acessos esquecidos:**
     - escritório sem Sócio, ou com mais de um;
     - pessoa arquivada com papel;
     - convites vencidos ou parados;
     - convidado ativo em projeto encerrado.
4. **Apaga o cenário** do banco e do volume, mesmo se algo falhar no meio.

| Situação | O que significa |
|---|---|
| **OK** | Passou |
| **Falha** | Defeito, ou regra que não vale |
| **Atenção** | Pode ser legítimo. O item diz por quê, e a tabela do relatório traz os ids |
| **Manual** | Precisa de tela, de conta migrada ou de outra ferramenta. A descrição do teste no relatório diz o que falta |
| **Pulado** | Não se aplica a esta rodada. O motivo está no item |

### O que fica manual

| Item | Motivo |
|---|---|
| A.12 | Precisa de conta migrada do Supabase |
| B.2 e C.2 | Conferência na tela; a API já é conferida |
| C.5b | O próprio ponto |
| F.8 e F.9 | Baterias e build, com comando próprio |
| G, H e I | Dados reais, VPS e rotina: por decisão, o app só roda no desenvolvimento e na simulação |

### Simulação
`--alvo sim` usa a API na 9101 e o `tramo-sim-postgres`. A rodada completa precisa de três coisas na API da simulação:
- a migration 011;
- o seed;
- `AUTH_IP_LIMIT=0`.

Em 21/11/2026 ela ainda não tinha a 011, e só o `--so-consistencia` rodava. Em 25/11/2026 recebeu as migrations 008 a 013 e o seed. Para a 011 passar, foram corrigidos dois dados de teste do projeto "Casa Moderna 2" (Estudio Ana): os 2 briefings em andamento foram apagados (ficou o finalizado), e foi criado o perfil arquivado "Autor removido (ensaio)" (`00000000-0000-4000-8000-0000000000aa`), autor de 1 registro do histórico que não tinha perfil. Falta só o `AUTH_IP_LIMIT=0` para a rodada completa.

## As varreduras antigas

Precisam da simulação de pé e populada pela bateria antiga da API (contas de teste com a senha fixa da bateria).

```powershell
cd C:\GitdigitallTI\tramo_v2\api\migrate-data\rehearsal
node sim-stack.cjs up
node populate-source.cjs C:\GitdigitallTI\tramo\backend\tramo-api\tests      # ~15 min

cd C:\GitdigitallTI\tramo_v2\api\security-sweep
node cross-tenant-check.cjs      # dono de B contra projeto, tarefa, cliente, lançamento e perfil de A; listas sem ids de A
node role-check.cjs              # member: no banco (RLS e guardas) e pela API
```

Cada script termina com "N de N verificações passaram" e sai com código 0 só se todas passaram. Para apagar a simulação: `node ..\migrate-data\rehearsal\sim-stack.cjs down`.

| Variável | Padrão |
|---|---|
| `API_URL` | `http://127.0.0.1:9101` (a API da simulação) |
| `PG_CONTAINER` | `tramo-sim-postgres` |

**Como funcionam:**
- Os escritórios e as pessoas são **reais da simulação**:
  - os dois escritórios com mais dados e os donos deles;
  - o `member` ativo de um escritório com projeto.

  Nada é forjado.
- As tentativas pelo banco rodam como a pessoa (`SET LOCAL ROLE authenticated` + a identidade dela), sem a API, e terminam em `ROLLBACK`.
- As escritas pela API, quando a regra funciona, são recusadas. O script confere no banco que nada mudou.

Só cobrem o papel `member` e os recursos listados nos scripts. O relatório está em [../tramo-api/docs/SEGURANCA.md](../tramo-api/docs/SEGURANCA.md).
