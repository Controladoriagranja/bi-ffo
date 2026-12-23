-- Alcance FFO: leitura das cargas existentes, sem alterar dados de origem.
BEGIN;
CREATE OR REPLACE FUNCTION ffo.alcance_estoque_bi(p_inicio date,p_fim date)
RETURNS TABLE(unidade text,produto text,descricao text,dia date,estoque numeric,
 faturamento numeric,media_diaria numeric,alcance numeric)
LANGUAGE sql STABLE SECURITY INVOKER AS $reach$
WITH limites AS (
 SELECT (p_inicio-interval '3 months')::date inicio_historico,
 (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date hoje
), dias AS (
 SELECT d::date dia FROM generate_series(p_inicio::timestamp,p_fim::timestamp,interval '1 day') d
), calendario_vendas AS (
 SELECT d::date dia FROM limites l CROSS JOIN LATERAL generate_series(l.inicio_historico::timestamp,least(p_fim,l.hoje-1)::timestamp,interval '1 day') d
), versoes_vendas AS MATERIALIZED (
 SELECT d.dia,c.id FROM calendario_vendas d LEFT JOIN LATERAL (
 SELECT id FROM ffo.faturamento_cfop_cargas
 WHERE empresa_codigo='12' AND unidade_codigo='1' AND d.dia BETWEEN periodo_inicio AND periodo_fim
 ORDER BY extraido_em DESC,importado_em DESC,id DESC LIMIT 1) c ON true
), produtos(codigo,descricao) AS (
 VALUES ('377','Farinha de Vísceras'),('378','Farinha Pena/Sangue'),('379','Óleo de Vísceras')
), vendas AS MATERIALIZED (
 SELECT v.dia,p.codigo,v.id IS NOT NULL coberto,
 CASE WHEN v.id IS NOT NULL THEN coalesce(sum(i.peso),0) END peso
 FROM versoes_vendas v CROSS JOIN produtos p
 LEFT JOIN ffo.faturamento_cfop_itens i ON i.carga_id=v.id AND i.data_emissao=v.dia AND i.produto_codigo=p.codigo
 AND translate(lower(coalesce(i.cfop_descricao,'')),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') NOT LIKE '%remessa%'
 AND translate(lower(coalesce(i.cfop_descricao,'')),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') NOT LIKE '%outras saidas%'
 GROUP BY v.dia,p.codigo,v.id
), serie AS (
 SELECT 'FFO'::text unidade,p.codigo produto,p.descricao,d.dia,m.saldo_atual::numeric estoque,
 v.peso faturamento,
 CASE WHEN h.cobertos=(d.dia-(d.dia-interval '3 months')::date)
 THEN h.total/nullif(d.dia-(d.dia-interval '3 months')::date,0) END media_diaria
 FROM dias d CROSS JOIN produtos p
 LEFT JOIN LATERAL (
 SELECT id FROM ffo.estoque_cargas WHERE empresa_codigo='12' AND unidade_codigo='01' AND armazem_codigo='1103'
 AND d.dia BETWEEN periodo_inicio AND periodo_fim
 ORDER BY extraido_em DESC,importado_em DESC,id DESC LIMIT 1) c ON true
 LEFT JOIN LATERAL (
 SELECT saldo_atual FROM ffo.estoque_movimentos WHERE carga_id=c.id AND produto_codigo=p.codigo AND data_movimento<=d.dia
 ORDER BY data_movimento DESC,linha_origem ASC LIMIT 1) m ON true
 LEFT JOIN vendas v ON v.dia=d.dia AND v.codigo=p.codigo
 LEFT JOIN LATERAL (
 SELECT sum(x.peso) total,count(*) FILTER(WHERE x.coberto) cobertos FROM vendas x
 WHERE x.codigo=p.codigo AND x.dia>=(d.dia-interval '3 months')::date AND x.dia<d.dia) h ON true
)
SELECT unidade,produto,descricao,dia,estoque,faturamento,media_diaria,
 CASE WHEN media_diaria>0 THEN estoque/media_diaria END alcance
FROM serie ORDER BY produto,dia;
$reach$;
GRANT EXECUTE ON FUNCTION ffo.alcance_estoque_bi(date,date) TO granjabiadmin;
COMMIT;
