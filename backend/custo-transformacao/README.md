# Custo de Transformação — Beira Rio

Fonte: Agrosys wsc281d9 / wsc281r9, menu 20349, módulo 20121, empresa 12, unidade 1, Gerencial, sem consolidação.

API: GET /api/ffo/custo-transformacao. Usa a sessão CENTRAL e a mesma permissão diario-fabrica do Diário da Indústria FFO. Registrada por ffo_diario.py. Dados em ffo.custo_transformacao_mensal.

O parser valida a identificação Beira Rio e o programa da fonte, cabeçalhos e soma dos componentes contra Custo Transfor. O importador valida início/fim do mês. Não inclui matéria-prima nem transporte no custo de transformação. Componentes preservam os nomes oficiais; nenhum código contábil foi inferido.

Dias: datas distintas com produção positiva nos produtos do último Diário mensal disponível; falta de base fica nula. Custo/kg: Custo Transfor dividido pela Produção Mês (KG). Acumulado: soma dos custos / soma dos kg. Sem médias simples dos custos unitários.

Execução local: C:/BI_Granja/Automacao/FFO_Custo_20261230. coletar.py --ano 2026 --mes 11; importar.py 2026 11. historico.py percorre novembro/2026 até janeiro/2024, com checkpoint, validação mensal, importação incremental e lock contra duplicação. Usa somente contas 1–3 com o lock compartilhado Core; conta 4 preservada. Credenciais são lidas da configuração existente e não pertencem ao repositório.

Publicação: instalar o módulo ffo_custo.py junto da API e incluir create_router(banco) no roteador FFO. Conceder SELECT na tabela aos mesmos leitores do Diário. A API permanece somente leitura.
