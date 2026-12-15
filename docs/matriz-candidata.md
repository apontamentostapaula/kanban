# Matriz da candidata

PASS indica o cenário descrito na coluna observada no ambiente informado. BLOCKED indica cobertura ausente ou parcial para o critério integral. Os testes locais usam PGlite, mocks, dados sintéticos ou Edge. Resultados hospedados e o teste de oito horas são gates separados.

| ID | Esperado | Observado | Evidência | Estado |
| --- | --- | --- | --- | --- |
| KPI-01 | 3 sofás, 5 operações → Carteira 3, operações 5 | Fixture retornou três sofás e cinco operações executando | src/domain.test.ts | PASS |
| KPI-02 | Fixture seção 12 → Todos os valores esperados | Fixture retornou 4/3/5/6/3/2/1 e zero conclusões comprovadas | src/domain.test.ts | PASS |
| KPI-03 | Filtros PRD e demais dimensões → Escopo consistente | Pendente de evidência integral | — | BLOCKED |
| KPI-04 | Categorias sobrepostas → Sem soma indevida | Pendente de evidência integral | — | BLOCKED |
| KPI-05 | Sem prazo, prazo ontem/hoje, fuso SP → Atraso correto | Pendente de evidência integral | — | BLOCKED |
| KPI-06 | Cancelado/entregue/não localizado → Classificação e carteira corretas | Pendente de evidência integral | — | BLOCKED |
| KPI-07 | Denominador zero → Não aplicável | Pendente de evidência integral | — | BLOCKED |
| KPI-08 | Roteiro incompleto/desconhecido → Sem falsa conclusão | Roteiro ausente não comprovou conclusão | src/domain.test.ts | PASS |
| KPI-09 | Roteiro aprovado completo + QA → Conclusão comprovada | Roteiro informado com QA e demais operações concluídas comprovou conclusão | src/domain.test.ts | PASS |
| KPI-10 | QA concluída + retrabalho aberto → Não concluído integralmente | Retrabalho aberto impediu conclusão | src/domain.test.ts | PASS |
| KPI-11 | Legado sem controle → Evidência insuficiente | Pendente de evidência integral | — | BLOCKED |
| KPI-12 | PRD alfanumérico → Sem atraso PRD inventado | Pendente de evidência integral | — | BLOCKED |
| KPI-13 | Snapshot antigo sem PRD → Histórico global rotulado | Pendente de evidência integral | — | BLOCKED |
| KPI-14 | Sessão ligada a sofá com dois cartões → Sessão contada uma vez | Pendente de evidência integral | — | BLOCKED |
| PERF-01 | primeira carga V1/V2 | Pendente de evidência integral | — | BLOCKED |
| PERF-02 | filtro PRD p50/p95 | p95 de 0,71 ms no cálculo combinado em memória, sem DOM ou rede | scripts/benchmark-domain.mjs | PASS |
| PERF-03 | digitação | Pendente de evidência integral | — | BLOCKED |
| PERF-04 | filtros combinados | Pendente de evidência integral | — | BLOCKED |
| PERF-05 | memória com múltiplas posições | Pendente de evidência integral | — | BLOCKED |
| PERF-06 | revisões sucessivas sem acúmulo de listeners | Pendente de evidência integral | — | BLOCKED |
| PERF-07 | TV 8 h | Pendente de evidência integral | — | BLOCKED |
| PERF-08 | sincronização incremental | Pendente de evidência integral | — | BLOCKED |
| PERF-09 | histórico sob demanda | Pendente de evidência integral | — | BLOCKED |
| PERF-10 | estresse | Pendente de evidência integral | — | BLOCKED |
| PERF-11 | rede lenta/offline e recuperação | Pendente de evidência integral | — | BLOCKED |
| PERF-12 | consultas paginadas e índices | Pendente de evidência integral | — | BLOCKED |
| PRD-01 | 18.12, códigos mistos, zeros, datas exibidas → Texto fiel | Formatação exibida preservada no Apps Script com entrada Date | src/apps-script.test.ts | PASS |
| PRD-02 | Vazio e literal Sem PRD → Estados distintos | Literal e ausência selecionados separadamente no domínio | src/domain.test.ts | PASS |
| PRD-03 | Seleção única/múltipla → OU correto | Filtro OU comprovado no domínio | src/domain.test.ts | PASS |
| PRD-04 | PRD + operação + situação + prazo → E correto | Pendente de evidência integral | — | BLOCKED |
| PRD-05 | Busca parcial e limpar → Opções dinâmicas, todos após limpar | Pendente de evidência integral | — | BLOCKED |
| PRD-06 | Reprogramação e limpeza explícita → Mesmo cadastro, novo valor | Pendente de evidência integral | — | BLOCKED |
| PRD-07 | Payload legado sem campo → Preserva valor conhecido | Payload legado preservou PRD e atualizou o hash de origem | src/database.test.ts | PASS |
| PRD-08 | Favorito antigo/novo → Compatível, seleção persistida | Pendente de evidência integral | — | BLOCKED |
| PRD-09 | Clique KPI, modo, atualização e reconexão → PRD mantido | Pendente de evidência integral | — | BLOCKED |
| PRD-10 | PRD desaparece das opções → Seleção mantida, zero resultados | Pendente de evidência integral | — | BLOCKED |
| PRD-11 | Exportação e TV → Texto fiel, autorização respeitada | Pendente de evidência integral | — | BLOCKED |
| REG-01 | login/logout | Pendente de evidência integral | — | BLOCKED |
| REG-02 | recuperação de sessão | Pendente de evidência integral | — | BLOCKED |
| REG-03 | perfis ADMIN/GESTOR/LEITOR/TV | Pendente de evidência integral | — | BLOCKED |
| REG-04 | busca série/PV/cliente/modelo | Pendente de evidência integral | — | BLOCKED |
| REG-05 | filtros operação/setor/operador/prazo/situação/retrabalho | Pendente de evidência integral | — | BLOCKED |
| REG-06 | carteiras ativa/inativa/entregue/cancelado/não localizado | Pendente de evidência integral | — | BLOCKED |
| REG-07 | ordenação | Pendente de evidência integral | — | BLOCKED |
| REG-08 | histórico/sessões/eventos | Pendente de evidência integral | — | BLOCKED |
| REG-09 | tempos líquidos e motivos | Pendente de evidência integral | — | BLOCKED |
| REG-10 | favoritos | Pendente de evidência integral | — | BLOCKED |
| REG-11 | temas | Pendente de evidência integral | — | BLOCKED |
| REG-12 | CSV/Excel | Pendente de evidência integral | — | BLOCKED |
| REG-13 | Reunião | Pendente de evidência integral | — | BLOCKED |
| REG-14 | TV | Pendente de evidência integral | — | BLOCKED |
| REG-15 | Dashboard | Pendente de evidência integral | — | BLOCKED |
| REG-16 | atualização automática | Pendente de evidência integral | — | BLOCKED |
| REG-17 | carregamento progressivo e recolhimento | Pendente de evidência integral | — | BLOCKED |
| REG-18 | reconexão | Pendente de evidência integral | — | BLOCKED |
| REG-19 | identificadores e zeros à esquerda | Série/PV com zeros e PRD exibido preservados no parser | src/apps-script.test.ts | PASS |
| REG-20 | AppSheet e EVOLUCAO independentes | Pendente de evidência integral | — | BLOCKED |
| REG-21 | navegação responsiva e acessibilidade | Pendente de evidência integral | — | BLOCKED |
| SEC-01 | anônimo sem acesso | Pendente de evidência integral | — | BLOCKED |
| SEC-02 | usuário inativo/não cadastrado bloqueado | Pendente de evidência integral | — | BLOCKED |
| SEC-03 | LEITOR/TV sem escrita | Pendente de evidência integral | — | BLOCKED |
| SEC-04 | TV sem dados comerciais | Pendente de evidência integral | — | BLOCKED |
| SEC-05 | TV sem dados de funcionários | Pendente de evidência integral | — | BLOCKED |
| SEC-06 | manipular perfil no cliente não eleva privilégios | Pendente de evidência integral | — | BLOCKED |
| SEC-07 | API direta e RPC respeitam autorização | Pendente de evidência integral | — | BLOCKED |
| SEC-08 | exportação respeita perfil | Pendente de evidência integral | — | BLOCKED |
| SEC-09 | fórmula maliciosa protegida | CSV protegeu fórmula iniciada com espaços | src/domain.test.ts | PASS |
| SEC-10 | bundle sem segredos | Pendente de evidência integral | — | BLOCKED |
| SEC-11 | PRD HTML/JS renderizado como texto | Pendente de evidência integral | — | BLOCKED |
| SEC-12 | Edge sem HMAC rejeita | Handler rejeitou assinatura inválida no teste local | src/sync.test.ts | PASS |
| SEC-13 | RLS/grants/views e advisors | Pendente de evidência integral | — | BLOCKED |
| SEC-14 | logs sem segredos | Pendente de evidência integral | — | BLOCKED |
| SIM-01 | Sem controle → Aguardando ou indeterminado conforme evidência | Pendente de evidência integral | — | BLOCKED |
| SIM-02 | Uma execução → Um cartão | Pendente de evidência integral | — | BLOCKED |
| SIM-03 | Duas/três execuções → Dois/três cartões, um sofá | Pendente de evidência integral | — | BLOCKED |
| SIM-04 | Execução + pausa → Dois abertos, uma execução | Pendente de evidência integral | — | BLOCKED |
| SIM-05 | Duas pausas → Dois abertos, zero execução | Pendente de evidência integral | — | BLOCKED |
| SIM-06 | Execução + retrabalho ativo → Duas execuções | Pendente de evidência integral | — | BLOCKED |
| SIM-07 | Execução + retrabalho pausado → Uma execução | Pendente de evidência integral | — | BLOCKED |
| SIM-08 | Finalizar uma paralela → Só sua posição aberta removida | Conclusão removeu só a operação concluída | src/domain.test.ts | PASS |
| SIM-09 | Finalizar todas registradas → Sem falsa conclusão | Conclusões registradas não geraram conclusão integral | src/domain.test.ts | PASS |
| SIM-10 | Reabrir para retrabalho → Posição restaurada | Retrabalho em execução restaurou posição | src/domain.test.ts | PASS |
| SIM-11 | Dois operadores/sessões mesma operação → Um cartão, uma operação | Pendente de evidência integral | — | BLOCKED |
| SIM-12 | Controles duplicados/conflitantes → Uma posição, diagnóstico | Empate ambíguo gerou diagnóstico e suprimiu a posição incerta | src/domain.test.ts | PASS |
| SIM-13 | Filtrar execução com outra posição pausada → Só posição executando | No Edge, só a posição em execução ficou no quadro após clicar KPI | scripts/browser.test.mjs | PASS |
| SIM-14 | Filtros operação e operador em controles diferentes → Não combinar indevidamente | Pendente de evidência integral | — | BLOCKED |
| SIM-15 | Clique em cartões paralelos → Mesma série e histórico | Pendente de evidência integral | — | BLOCKED |
| SIM-16 | Reprogramar série paralela → Todos os cartões atualizados | Pendente de evidência integral | — | BLOCKED |
| SIM-17 | Cancelamento/entrega com controle aberto → Respeitar carteira, alertar conflito | Pendente de evidência integral | — | BLOCKED |
| SIM-18 | Atualização antiga após nova → Não regredir estado | Atualização fora de ordem não substituiu o valor atual | src/database.test.ts | PASS |
| SIM-19 | Encerramento de sessão por pausa/fim turno → Não concluir operação | Pendente de evidência integral | — | BLOCKED |
| SYN-01 | Inicial/reconciliação → Espelho consistente | Pendente de evidência integral | — | BLOCKED |
| SYN-02 | Repetição sem mudança → Zero linhas reenviadas | Pendente de evidência integral | — | BLOCKED |
| SYN-03 | Apenas PRD ou situação muda → Apenas registros necessários | Pendente de evidência integral | — | BLOCKED |
| SYN-04 | Repetição/replay → Idempotência e política vigente | Mesmo lote não gerou alteração; versão antiga foi rejeitada | src/database.test.ts | PASS |
| SYN-05 | Falha no meio de lote → Atomicidade do lote e recuperação | PRD inválido em um registro rejeitou o lote sem limpar o valor anterior | src/database.test.ts | PASS |
| SYN-06 | Edge indisponível → Última leitura válida | Pendente de evidência integral | — | BLOCKED |
| SYN-07 | HMAC/timestamp inválidos → Rejeição | Pendente de evidência integral | — | BLOCKED |
| SYN-08 | Cabeçalho/chave inválida ou duplicada → Diagnóstico, sem corrupção | Chave duplicada rejeitada no parser | src/apps-script.test.ts | PASS |
| SYN-09 | Origem vazia/registro ausente → Sem exclusão em massa | Pendente de evidência integral | — | BLOCKED |
| SYN-10 | Concorrência e eventos fora de ordem → Estado consistente | Pendente de evidência integral | — | BLOCKED |
| SYN-11 | Payload antigo/novo e PRD nulo → Compatibilidade sem loop de hash | Preservação legada, valor novo, nulo explícito e idempotência verificados | src/database.test.ts | PASS |
| SYN-12 | Banco vazio e banco existente → Migrations executáveis | Pendente de evidência integral | — | BLOCKED |
| SYN-13 | Revisão após alteração PRD → Interface atualiza sem perder filtro | Pendente de evidência integral | — | BLOCKED |
