"""Leitura do Diário da Indústria FFO pela conexão existente."""
import logging
from fastapi import APIRouter,HTTPException,Request,Query
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
from comercial_acesso import identity
log=logging.getLogger(__name__)

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo


def consultar_plano_diario(conn, ano, mes):
    """Contrato de dados de origem. As fórmulas pertencem ao frontend."""
    result={'contrato':'ffo-plano-diario-v1','status':'sem_dados',
            'empresa_codigo':'12','unidade_codigo':'1','linhas':[]}
    if not ano or not mes:
        return result
    inicio=date(int(ano),int(mes),1)
    fim=date(inicio.year+(inicio.month==12),inicio.month%12+1,1)
    limite=datetime.now(ZoneInfo('America/Sao_Paulo')).date()-timedelta(days=1)
    rows=conn.execute("""
        SELECT empresa_codigo, unidade_codigo, data_referencia, carga_id,
               linha_origem, tipo, grupo, produto_codigo, descricao,
               plano_mestre, plano_ajustado, ajuste, participacao,
               plano_ate, producao_ate, percentual_producao,
               percentual_real, diferenca_origem, media_atual
        FROM ffo.plano_diario_linhas_atuais
        WHERE empresa_codigo='12' AND unidade_codigo='1'
          AND data_referencia >= %s AND data_referencia < %s
          AND data_referencia <= %s
        ORDER BY data_referencia, linha_origem
    """,(inicio,fim,limite)).fetchall()
    numericos=('plano_mestre','plano_ajustado','ajuste','participacao',
               'plano_ate','producao_ate','percentual_producao',
               'percentual_real','diferenca_origem','media_atual')
    for row in rows:
        line=dict(row)
        line['data_referencia']=line['data_referencia'].isoformat()
        line['carga_id']=str(line['carga_id'])
        for name in numericos:
            line[name]=format(line[name],'f') if line[name] is not None else None
        result['linhas'].append(line)
    result['status']='disponivel' if rows else 'sem_dados'
    result['data_limite']=limite.isoformat()
    return result



def consultar_estoque(conn, ano, mes):
    """Fechamento diário: último saldo atual pela ordem DESC validada na origem."""
    result={'contrato':'ffo-estoque-v1','status':'sem_dados','unidade':'KG',
            'empresa_codigo':'12','unidade_codigo':'01','armazem_codigo':'1103','linhas':[]}
    if not ano or not mes:
        return result
    inicio=date(int(ano),int(mes),1)
    proximo=date(inicio.year+(inicio.month==12),inicio.month%12+1,1)
    limite=datetime.now(ZoneInfo('America/Sao_Paulo')).date()-timedelta(days=1)
    fim=min(proximo-timedelta(days=1),limite)
    result['data_limite']=limite.isoformat()
    if fim<inicio:
        return result
    rows=conn.execute("""
        WITH calendario AS (
          SELECT d::date dia FROM generate_series(%s::date,%s::date,interval '1 day') d
        ), versoes AS MATERIALIZED (
          SELECT cal.dia,c.id carga_id FROM calendario cal
          CROSS JOIN LATERAL (
            SELECT id FROM ffo.estoque_cargas
            WHERE empresa_codigo='12' AND unidade_codigo='01' AND armazem_codigo='1103'
              AND cal.dia BETWEEN periodo_inicio AND periodo_fim
            ORDER BY extraido_em DESC,importado_em DESC,id DESC LIMIT 1
          ) c
        ), produtos AS (
          SELECT DISTINCT m.produto_codigo
          FROM ffo.estoque_movimentos m WHERE m.produto_codigo<>'500'
            AND m.carga_id IN (SELECT DISTINCT carga_id FROM versoes)
        )
        SELECT v.dia,p.produto_codigo,m.produto_descricao,m.saldo_atual,m.data_movimento,v.carga_id
        FROM versoes v CROSS JOIN produtos p
        LEFT JOIN LATERAL (
          SELECT produto_descricao,saldo_atual,data_movimento
          FROM ffo.estoque_movimentos
          WHERE carga_id=v.carga_id AND produto_codigo=p.produto_codigo AND data_movimento<=v.dia
          ORDER BY data_movimento DESC,linha_origem ASC LIMIT 1
        ) m ON true
        ORDER BY p.produto_codigo,v.dia
    """,(inicio,fim)).fetchall()
    lines={}
    for row in rows:
        code=row['produto_codigo']
        line=lines.setdefault(code,{'codigo':code,'descricao':code,'unidade':'KG','valores':{}})
        if row['produto_descricao']:
            line['descricao']=row['produto_descricao']
        line['valores'][row['dia'].isoformat()]={
            'final':float(row['saldo_atual']) if row['saldo_atual'] is not None else None,
            'data_movimento':row['data_movimento'].isoformat() if row['data_movimento'] else None,
            'carga_id':str(row['carga_id'])}
    result['linhas']=list(lines.values())
    result['status']='disponivel' if lines else 'sem_dados'
    return result


def consultar_faturamento(conn, ano, mes):
    """Peso das vendas dos produtos 377, 378 e 379; sem devoluções ou outras saídas."""
    result={'contrato':'ffo-faturamento-v1','status':'sem_dados','unidade':'KG',
            'campo':'Peso Faturado','empresa_codigo':'12','unidade_codigo':'1','valores':{},'produtos':[]}
    if not ano or not mes:
        return result
    inicio=date(int(ano),int(mes),1)
    proximo=date(inicio.year+(inicio.month==12),inicio.month%12+1,1)
    limite=datetime.now(ZoneInfo('America/Sao_Paulo')).date()-timedelta(days=1)
    fim=min(proximo-timedelta(days=1),limite)
    result['data_limite']=limite.isoformat()
    if fim<inicio:
        return result
    rows=conn.execute("""
        WITH calendario AS (
          SELECT d::date dia FROM generate_series(%s::date,%s::date,interval '1 day') d
        ), versoes AS (
          SELECT cal.dia,c.id carga_id FROM calendario cal
          CROSS JOIN LATERAL (
            SELECT id FROM ffo.faturamento_cfop_cargas
            WHERE empresa_codigo='12' AND unidade_codigo='1'
              AND cal.dia BETWEEN periodo_inicio AND periodo_fim
            ORDER BY extraido_em DESC,importado_em DESC,id DESC LIMIT 1
          ) c
        )
        SELECT v.dia,p.codigo AS produto,coalesce(sum(i.peso),0) AS fatur
        FROM versoes v CROSS JOIN (VALUES ('377'),('378'),('379')) p(codigo) LEFT JOIN ffo.faturamento_cfop_itens i
          ON i.carga_id=v.carga_id AND i.data_emissao=v.dia
          AND i.produto_codigo=p.codigo
          AND i.cfop IN ('5101-15','5101-16','6101-15','6101-16')
        GROUP BY v.dia,p.codigo ORDER BY v.dia,p.codigo
    """,(inicio,fim)).fetchall()
    totals={};products={code:{'codigo':code,'valores':{}} for code in ('377','378','379')}
    for row in rows:
        day=row['dia'].isoformat();code=row['produto']
        products[code]['valores'][day]=float(row['fatur'])
        totals[day]=totals.get(day,0)+row['fatur']
    result['valores']={day:float(value) for day,value in totals.items()}
    result['produtos']=list(products.values())
    result['status']='disponivel' if rows else 'sem_dados'
    return result


def criar_router_ffo_diario(banco):
    router=APIRouter(tags=['FFO Diário da indústria'])
    from ffo_custo import create_router as cost_router
    router.include_router(cost_router(banco))
    @router.get('/api/portal/fabrica_racao/plano-manual')
    def consultar(request:Request,ano:int|None=Query(None,ge=2020,le=2100),mes:int|None=Query(None,ge=1,le=12),alcance:bool=False,inicio:date|None=Query(None),fim:date|None=Query(None)):
        user=identity(request)
        if user.get('userManagementOnly') or 'diario-fabrica' not in (user.get('factoryAccess') or {}).get('pageIds',[]):
            raise HTTPException(403,'Acesso ao Diário da Fábrica necessário.')
        try:
            with banco() as conn:
                if alcance:
                    hoje=datetime.now(ZoneInfo('America/Sao_Paulo')).date()
                    if inicio is None or fim is None or fim<inicio or fim>hoje or (fim-inicio).days>365:
                        raise HTTPException(422,'Informe início e fim válidos, até hoje, com no máximo 366 dias.')
                    rows=conn.execute('SELECT * FROM ffo.alcance_estoque_bi(%s::date,%s::date)',(inicio,fim)).fetchall()
                    updated=conn.execute("SELECT greatest((SELECT max(importado_em) FROM ffo.estoque_cargas WHERE empresa_codigo='12' AND unidade_codigo='01' AND armazem_codigo='1103'),(SELECT max(importado_em) FROM ffo.faturamento_cfop_cargas WHERE empresa_codigo='12' AND unidade_codigo='1')) AS atualizado").fetchone()
                    return JSONResponse(jsonable_encoder({'ok':True,'contrato':'ffo-alcance-v1','dados':rows,'ultima_atualizacao':updated['atualizado'] if updated else None}),headers={'Cache-Control':'no-store'})
                periods=conn.execute('SELECT DISTINCT ano,mes FROM ffo.diario_industria_cargas ORDER BY ano DESC,mes DESC').fetchall()
                row=conn.execute('SELECT dados,importado_em FROM ffo.diario_industria_painel WHERE (%s::integer IS NULL OR ano=%s) AND (%s::integer IS NULL OR mes=%s) ORDER BY referencia DESC,importado_em DESC,id DESC LIMIT 1',(ano,ano,mes,mes)).fetchone()
                result=dict(row['dados']) if row else {'ok':True,'contrato':'ffo-diario-v2','industry':[],'raw':[],'days':[]}
                result['ultima_importacao']=row['importado_em'].isoformat() if row and row.get('importado_em') else None
                result['periodos']=periods
                # Savepoint: uma falha no Plano não invalida a leitura do Diário.
                try:
                    with conn.transaction():
                        result['plano_diario']=consultar_plano_diario(conn,result.get('year'),result.get('month'))
                except Exception:
                    log.exception('Plano diário FFO indisponível')
                    result['plano_diario']={'contrato':'ffo-plano-diario-v1','status':'indisponivel',
                                            'empresa_codigo':'12','unidade_codigo':'1','linhas':[]}
                # Estoque opcional: falhas não anulam Diário, matéria-prima ou plano.
                try:
                    with conn.transaction():
                        result['estoque']=consultar_estoque(conn,ano or result.get('year'),mes or result.get('month'))
                except Exception:
                    log.exception('Estoque FFO indisponível')
                    result['estoque']={'contrato':'ffo-estoque-v1','status':'indisponivel','linhas':[]}
                try:
                    with conn.transaction():
                        result['faturamento']=consultar_faturamento(conn,ano or result.get('year'),mes or result.get('month'))
                except Exception:
                    log.exception('Faturamento FFO indisponível')
                    result['faturamento']={'contrato':'ffo-faturamento-v1','status':'indisponivel','campo':'Peso Faturado','valores':{}}
        except HTTPException:
            raise
        except Exception:
            log.exception('Falha na consulta do Diário FFO')
            raise HTTPException(503,'Instale alcance_estoque.sql e confira as permissões de leitura FFO.' if alcance else 'Confira a carga do Diário FFO e os privilégios de leitura.') from None
        return JSONResponse(result,headers={'Cache-Control':'no-store'})
    return router
