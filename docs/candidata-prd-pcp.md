# Candidata Kanban PRD e Programação PCP

## Diagnóstico

A referência remota antes da candidata era `2173e7e224a97b1f489598873eaf8aea1ad2163f` em `main`. A última publicação confirmada nessa referência foi o run 46666227481. O projeto Supabase `xgluvmuehpiqummwjeao` foi consultado em modo de leitura. O espelho continha 495 linhas em 12 fontes, com 393 sofás, 8 controles, 14 sessões e 25 eventos de terminal. Todos os 393 sofás tinham a propriedade PRD no JSON. A contagem inclui valores explícitos nulos. O usuário identificou os apontamentos como testes.

A implementação anterior agrupava registros por série, aceitava controles sem operação como posições e voltava a posicionar um sofá na última operação concluída. A carteira e parte dos indicadores ignoravam filtros. O Dashboard transferia todas as sessões. A atualização legada de SOFAS podia remover o PRD. O advisor apontou uma view pública executada como proprietário, ausência de política no espelho privado e proteção contra senhas vazadas desativada.

A candidata mantém o espelho bloqueado ao navegador e a projeção autorizada por usuário ativo em schema privado. A view pública passa a usar as permissões do chamador. A projeção TV usa campos explicitamente permitidos e inclui PRD operacional. A RPC de análise usa a mesma projeção, filtra séries no banco e só entrega agregados. Apps Script e Edge mantêm HMAC, paginação, manifesto e reconciliação existentes. A migration mantém o hash de origem mesmo quando preserva PRD de payload legado.

## Regras

- PRD é texto exibido e segue no registro SOFAS. Campo ausente preserva valor conhecido, enquanto nulo explícito limpa. A origem do PRD continua sendo a guia SOFAS. O sincronizador PCP que copia BD!Q para SOFAS!J é independente.
- Uma posição por série/operação. Controles ficam disponíveis no histórico. O último timestamp válido ordena versões. Empate conflitante exclui apenas a posição incerta e gera diagnóstico. Sem posição aberta, o cartão fica na fila genérica.
- Paralelo aberto e execução simultânea usam a série completa. Os indicadores de pares usam posições filtradas. Carteira, pausados, retrabalho e atraso contam séries distintas. Indicadores podem se sobrepor.
- Programação PCP começa em todas as carteiras. Cancelados aparecem no total bruto e saem do elegível. Sem roteiro aprovado, conclusão e percentual ficam indetermináveis. Um sofá entregue mantém sua situação logística oficial.
- Exportação por operação inclui posições abertas do recorte. A de resumo inclui também sofás sem posição. Excel mantém identificadores como texto. Ao abrir CSV em planilhas, importe as colunas de identificadores como texto para preservar zeros.
- Histórico diário anterior permanece global. Sessões não são carregadas em massa no navegador. Apps Script produtivo, AppSheet, automação EVOLUCAO e NRS ficam fora da implantação desta candidata.

## Implantação e rollback

1. Rever a matriz, o PR e os bloqueios antes da liberação. Registrar schema, contagens, hash publicado, configuração dos acionadores e versão da Edge. Confirmar que BD!Q já é copiada para SOFAS!J pelo sincronizador oficial. Validar com acessos de cada perfil em ambiente autorizado.
2. Aplicar a migration da candidata, confirmar acessos diretos, TV e advisor. O contrato HTTP da Edge permanece compatível. Atualizar o código do Apps Script independente e manter propriedades e gatilho atuais. Reconciliar e comparar contagens, PRD categórico, zeros, nulos e lote incremental.
3. Publicar o artefato aprovado pelo workflow existente. Registrar versão e hash, verificar perfis, PRD, operação paralela, PCP e rede lenta. Concluir teste contínuo de oito horas antes do aceite.
4. Para reverter, restaurar o artefato anterior e, se necessário, restaurar a versão anterior do script independente com o acionador suspenso durante a troca. Se houver erro na migration, usar uma migration corretiva após verificar dependências. A view conserva o contrato anterior. A restauração de frontend independe de descartar PRD. Reconcilie depois de corrigir a origem ou a integração.

## Limpeza de apontamentos de teste

Use [o inventário SQL de simulação](inventario-limpeza.sql) no projeto correto como leitura. Compare com inventário das guias de origem. Identifique os registros de teste em CONTROLE_OPERACOES, APONTAMENTOS e TERMINAL_APONTAMENTO e os snapshots derivados. Registre contagem, escopo de linhas e responsáveis. Preserve SOFAS, OPERACOES, OPERADORES, SETORES, MOTIVOS, TURNOS, CAD_TURNOS, TURNOS_INTERVALOS, CALENDARIO_EXCECOES, Auth, fórmulas e histórico _EVOLUCAO_BASE_NRS.

Após autorização explícita das linhas e tabelas pelo responsável, pause os apontamentos e gatilhos envolvidos, exporte uma cópia restrita para contingência, limpe somente as linhas aprovadas na origem e os correspondentes derivados no espelho. Reconstrua EVOLUCAO pela lógica aprovada sobre a base NRS, reconcilie o espelho e confira contagens e chaves antes de reativar. A reconciliação atual registra ausências e conserva linhas antigas. A remoção aprovada no espelho deve ser tratada em transação controlada, com atualização das revisões afetadas. Nenhuma limpeza foi executada nesta candidata.

## Verificação e limites

Comandos executados localmente: `node --test src/*.test.ts` no baseline, `pnpm test`, `pnpm build`, `node --test scripts/browser.test.mjs` no Edge e `node scripts/benchmark-domain.mjs`. A [matriz](matriz-candidata.md) distingue cenários executados de cenários sem evidência. Capturas locais vieram de execução Playwright com fixture sintética.

| Sofás / controles | Agrupar p50 / p95 (ms) | Filtrar e medir p50 / p95 (ms) | RSS (MiB) |
| --- | --- | --- | --- |
| 500 / 3.000 | 1,20 / 3,01 | 0,40 / 0,71 | 74 |
| 2.500 / 25.000 | 7,73 / 12,72 | 1,84 / 2,76 | 248 |
| 10.000 / 110.000 | 38,63 / 67,32 | 8,85 / 13,90 | 429 |

Windows x64, Intel i5-1135G7, Node 24.22.3, 30 repetições após 3 aquecimentos. Medição em memória, sem rede, DOM ou sessões. RSS é do processo ao final de cada cenário e inclui retenção da máquina virtual JavaScript entre repetições. Não equivale a memória do navegador. O bundle inicial medido foi de cerca de 79 kB em gzip.

A comparação em memória, reproduzível com `node scripts/benchmark-comparison.mjs`, obteve p95 V1/V2 de 0,75/2,56 ms, 2,98/10,64 ms e 24,03/82,44 ms. A V2 consolida e valida posições, trabalho que a V1 não executava. Embora os tempos absolutos estejam abaixo das metas locais propostas, a comparação deu regressão superior a 10%. O gate pede medição no ambiente de referência e aceite explícito caso a diferença persista.

A candidata ainda precisa de testes reais de perfis e API hospedada, latência e egress, execução prolongada, verificação do Apps Script implantado via versão reproduzível, conferência do sincronizador PCP e captura de homologação. A política Auth de senhas vazadas continua como pendência de operação. O advisor consultado corresponde ao schema implantado antes da candidata.

Referências técnicas [changelog Supabase](https://supabase.com/changelog) e [RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
