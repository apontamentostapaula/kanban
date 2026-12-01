# Santa Paula Móveis | Central de Produção

O Google Sheets é a fonte de dados produtivos. O AppSheet continua sendo a interface de apontamento. O fluxo da aplicação é unidirecional:

```text
Google Sheets → Apps Script independente → Edge Function (HMAC)
              → PostgreSQL (espelho, permissões e revisão) → React
```

## Execução local

Use Node.js 24 e pnpm 11.25.0. Execute `pnpm install --frozen-lockfile`, `pnpm test` e `pnpm build`. Para verificar a interface sem conexão produtiva, execute `pnpm dev` sem as variáveis Supabase. Gere o arquivo local com `python scripts/import_fixture.py CAMINHO_DO_ARQUIVO.xlsx` (requer openpyxl) e selecione `private/snapshot.json` em **Abrir snapshot local**. O snapshot contém dados reais. A pasta é ignorada pelo Git e bloqueada no servidor de desenvolvimento. Mantenha o arquivo na estação autorizada.

O frontend de produção exige `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Configure somente a chave publicável. A aplicação usa login por e-mail e senha para contas provisionadas pelo administrador no Supabase Auth. Associe cada conta a uma linha ativa de `sp_usuarios` com o perfil aprovado. ADMIN, GESTOR e LEITOR têm leitura produtiva. TV usa projeção específica no banco e fica sem dados comerciais e de funcionários.

## Mapeamento da planilha

| Aba | Chave observada | Uso |
| --- | --- | --- |
| SOFAS | N_SERIE | Carteira, cadastro e prazo previsto |
| CONTROLE_OPERACOES | ID_CONTROLE | Posição, situação, tempos e retrabalho |
| APONTAMENTOS | ID_APONTAMENTO | Sessões, motivos e tempo líquido |
| TERMINAL_APONTAMENTO | ID_TERMINAL | Eventos de terminal |
| OPERACOES | ID_OPERACAO | Colunas dinâmicas por sequência |
| OPERADORES | ID_OPERADOR | Operador vinculado |
| SETORES | ID_SETOR | Cadastro de setores |
| MOTIVOS | ID_MOTIVO | Cadastro de motivos |
| TURNOS | ID_TURNO_DIA | Jornada por dia |
| CAD_TURNOS | ID_TURNO | Cadastro de turnos |
| TURNOS_INTERVALOS | ID_INTERVALO | Intervalos previstos |
| CALENDARIO_EXCECOES | DATA | Datas de exceção, sujeitas a revisão se houver mais de uma regra por dia |

Validação local do XLSX entregue: 393 sofás (174 ativos), 7 controles, 13 sessões e 24 eventos de terminal. As chaves acima estavam preenchidas e únicas no arquivo. Em Google Sheets, a chave de calendário requer nova validação. Série, PV e vínculos devem ser comparados com os valores exibidos na exportação oficial, especialmente quando houver zeros à esquerda.

O quadro coloca um sofá em todas as operações não concluídas registradas. Sem operação aberta, mostra a última concluída pela data de ação. Sofás sem controle ficam em Aguardando. Atraso significa sofá ativo com prazo anterior à data local de São Paulo. Sem prazo, não entra na contagem de atraso. WIP por operação conta sofás distintos em controles não concluídos. Os filtros não aplicam limite padrão de antiguidade. Encerramento de sessão nunca altera a situação do controle.

## Instalação do sincronizador em homologação

1. Use um projeto Supabase isolado e uma cópia autorizada do Google Sheets. Inspecione a conexão, a lista de migrations, as tabelas e os privilégios antes de aplicar o SQL.
2. Use Supabase CLI 3.4.0. Execute primeiro os testes isolados deste repositório. Aplique a migration versionada no alvo de homologação pelo fluxo de deployment da CLI. Confira o projeto selecionado antes de confirmar alterações hospedadas.
3. Configure `KANBAN_SYNC_HMAC` nos segredos da Edge Function. Use um segredo aleatório forte e exclusivo por ambiente. Faça deploy de `sync-kanban` com o arquivo de configuração do projeto. A função verifica assinatura e idade do timestamp. A chave interna do Supabase permanece no runtime.
4. Crie um projeto Apps Script **independente** com `apps-script/Code.gs`. Defina nas Propriedades do script `SPREADSHEET_ID`, `EDGE_URL` com o endereço HTTPS direto da função e `KANBAN_SYNC_HMAC`. Use a menor permissão disponível para a conta de execução na fonte.
5. Execute `reconciliarKanban` manualmente e compare contagens, amostras de durações, séries com zeros, pausas e vínculos com a fonte. Execute novamente e confirme zero alterações quando a planilha não mudar. Só depois execute `instalarKanban` para criar o acionador.
6. Valide o acesso com uma conta de cada perfil, compare a revisão consolidada e teste perda de conexão, atraso de sincronização e retorno ao serviço. Homologue quotas e tempos antes de publicar o frontend no GitHub Pages.

## Contingência e rollback

Suspenda o acionador do Apps Script independente se houver falha. A última leitura permanece no espelho. Preserve o Apps Script anterior, os logs agregados e o estado da migration para diagnóstico. Reverta o frontend ao artefato previamente homologado e a Edge Function à última versão compatível. Para recuperar divergências, corrija a configuração e execute `reconciliarKanban` novamente. A reconciliação sinaliza registros ausentes e preserva seu conteúdo. Em produção, restaure dados somente a partir de um backup conferido, com procedimento aprovado e janela planejada.

## Verificação e limites

- CI instala com lockfile, executa auditoria, testes de domínio, PostgreSQL isolado e teste de navegador, e prepara um artefato estático.
- Testes locais verificam séries antigas e simultâneas, CSV e exportação Excel, leitura com RLS, isolamento de perfis, inativação, processamento idempotente e autenticação HMAC.
- A migration foi executada em PostgreSQL isolado via PGlite. E2E local usa a aplicação com fixture sintética. O XLSX real foi lido e convertido localmente.
- A sincronização usa hashes SHA-256, manifesto por partição nos ciclos rotineiros e comparação por tabela na reconciliação. Cada lote é atômico. Em ciclos sem mudança, as linhas não são reenviadas. O cronograma usa janelas fixas iniciais e ainda precisa incorporar calendários e exceções.
- A leitura produtiva é paginada. Histórico e análises de sessões são requisitados sob demanda. Usa uma assinatura de revisão com polling de contingência. As revisões de apontamentos atualizam detalhes e análises de sessões. As revisões de sofás, controles e cadastros atualizam o quadro.
- Ainda requer homologação da integração hospedada, do p95, Lighthouse, volume de logs, egress e cotas da conta. As metas da especificação são critérios de aceite.
- Os snapshots diários começam no primeiro dia de captura bem-sucedida. Faltam lead time e aging completos, diagnóstico persistente de divergências, staging de ciclo completo, reconciliação automática de remoções confirmadas, filtros avançados completos e ordenação visual independente. O modo Reunião cobre entregas de hoje, atrasos, pausas e retrabalhos. O PNG HD foi preservado e as variantes são rasterizadas.


Referências técnicas: [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e [quotas do Apps Script](https://developers.google.com/apps-script/guides/services/quotas).
