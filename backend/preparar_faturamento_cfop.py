"""Gera carga manual FFO; nunca conecta ou executa no servidor."""
from pathlib import Path
from datetime import datetime,date,timezone,timedelta
from decimal import Decimal
from collections import defaultdict
import argparse,hashlib,json,openpyxl,re

def lit(v):
 if v is None:return 'NULL'
 if isinstance(v,(int,Decimal)):return str(v)
 if isinstance(v,(date,datetime)):v=v.isoformat()
 return "'"+str(v).replace("'","''")+"'"
def numeric(v):
 if v is None:return None
 if isinstance(v,bool) or not isinstance(v,(int,float)):raise ValueError('Valor não numérico: '+str(v))
 n=Decimal(str(v))
 if not n.is_finite() or n!=n.quantize(Decimal('.00000001')) or abs(n)>=Decimal('1e16'):raise ValueError('Precisão inválida')
 return n
def text(v):return None if v is None else str(v)
def printed(v):
 if isinstance(v,(int,float)):return Decimal(str(v))
 s=str(v).strip();negative=s.endswith('-');s=s.rstrip('-').replace('.','').replace(',','.')
 return Decimal(s)*(-1 if negative else 1)
def main():
 a=argparse.ArgumentParser();a.add_argument('arquivo',type=Path);a.add_argument('--saida',type=Path,required=True);args=a.parse_args()
 w=openpyxl.load_workbook(args.arquivo,data_only=False,read_only=True)
 if len(w.sheetnames)!=1:raise ValueError('Esperada uma aba')
 s=w.active
 if any(c.data_type in ('f','e') for row in s for c in row):raise ValueError('Origem contém fórmulas ou erros')
 rows=list(s.values)
 if rows[1][1]!='Agrosys - wfa009r1-bra':raise ValueError('Relatório diferente do esperado')
 meta=rows[5];empresa,unidade=str(meta[0]),str(meta[2]);inicio,fim=meta[4].date(),meta[5].date()
 if (empresa,unidade)!=('12','1') or inicio>fim:raise ValueError('Escopo inesperado')
 header=rows[39]
 if 'Peso' not in str(header[29]) or 'Data' not in str(header[2]) or 'Produto' not in str(header[22]):raise ValueError('Colunas inesperadas')
 items=[];by_cfop=defaultdict(lambda:[Decimal(0),Decimal(0),0]);monthly=defaultdict(lambda:Decimal(0))
 for line,r in enumerate(rows,1):
  if line<=40 or not isinstance(r[2],datetime):continue
  day=r[2].date();peso=numeric(r[29]);valor=numeric(r[36]);cfop=str(r[26])
  if peso is None or valor is None or not inicio<=day<=fim or not re.fullmatch(r'\d{4}-\d{2}',cfop):raise ValueError('Linha inválida: '+str(line))
  record=(line,day,r[5].date() if isinstance(r[5],datetime) else None,text(r[6]),text(r[7]),text(r[8]),text(r[0]),text(r[1]),text(r[12]),text(r[14]),text(r[22]),text(r[23]),text(r[24]),cfop,text(r[27]),peso,numeric(r[28]),valor,json.dumps(r,ensure_ascii=False,default=str))
  items.append(record);by_cfop[cfop][0]+=peso;by_cfop[cfop][1]+=valor;by_cfop[cfop][2]+=1;monthly[day.strftime('%Y-%m')]+=peso
 if not items:raise ValueError('Sem detalhes')
 # Check monetary controls per CFOP and both source summary sections' net weights.
 source_cfop={r[0]:printed(r[2]) for r in rows[14:37] if isinstance(r[0],str) and re.fullmatch(r'\d{4}-\d{2}',r[0])}
 assert set(by_cfop)==set(source_cfop)
 for code,(_,money,_) in by_cfop.items():assert money==source_cfop[code],(code,money,source_cfop[code])
 peso=sum((i[15] for i in items),Decimal(0));valor=sum((i[17] for i in items),Decimal(0))
 assert peso==printed(rows[1455][3])+printed(rows[1463][3])
 assert valor==printed(rows[37][2])
 sha=hashlib.sha256(args.arquivo.read_bytes()).hexdigest();extracted=datetime.strptime(rows[0][1],'%d/%m/%Y - %H:%M').replace(tzinfo=timezone(timedelta(hours=-3)))
 report={'arquivo':args.arquivo.name,'sha256':sha,'empresa':empresa,'unidade':unidade,'inicio':str(inicio),'fim':str(fim),'extraido_em':extracted.isoformat(),'linhas':len(items),'peso_total':str(peso),'valor_total':str(valor),'peso_por_mes':{k:str(v) for k,v in sorted(monthly.items())},'cfops':{k:{'peso':str(v[0]),'valor':str(v[1]),'linhas':v[2]} for k,v in sorted(by_cfop.items())},'data_utilizada':'Data (emissão), coluna C','coluna_peso':'Peso, coluna AD','escopo':'Todos os itens/CFOPs, com sinais originais; sem subtotais e resumos'}
 cols='empresa_codigo,unidade_codigo,periodo_inicio,periodo_fim,extraido_em,arquivo_origem,sha256_origem,versao_tratamento,conferencia,dados_origem'
 values=[empresa,unidade,inicio,fim,extracted,args.arquivo.name,sha,'wfa009r1-v1',json.dumps(report,ensure_ascii=False),json.dumps(rows,ensure_ascii=False,default=str)]
 sql=['BEGIN;',"SET LOCAL standard_conforming_strings=on;", "SET LOCAL statement_timeout='120s';",(Path(__file__).resolve().parents[1]/'sql/faturamento_cfop.sql').read_text(encoding='utf-8'),"SELECT pg_advisory_xact_lock(hashtextextended('ffo:faturamento_cfop:12:1',0));",'INSERT INTO ffo.faturamento_cfop_cargas ('+cols+') VALUES ('+','.join(map(lit,values))+') ON CONFLICT DO NOTHING;',"CREATE TEMP TABLE faturamento_carga ON COMMIT DROP AS SELECT id FROM ffo.faturamento_cfop_cargas WHERE empresa_codigo='12' AND unidade_codigo='1' AND sha256_origem="+lit(sha)+" AND versao_tratamento='wfa009r1-v1';"]
 fields=['linha_origem','data_emissao','data_devolucao','unidade_codigo','serie','numero_nf','vendedor_codigo','vendedor_descricao','cliente_codigo','cliente_descricao','produto_codigo','produto_descricao','unidade_medida','cfop','cfop_descricao','peso','volumes','valor_total_faturado','dados_origem']
 types=['integer','date','date']+['text']*12+['numeric']*3+['jsonb']
 assert len(fields)==len(types)==len(items[0])
 for offset in range(0,len(items),150):
  tuples=',\n'.join('('+','.join(lit(v)+'::'+t for v,t in zip(r,types))+')' for r in items[offset:offset+150])
  sql.append('INSERT INTO ffo.faturamento_cfop_itens (carga_id,'+','.join(fields)+') SELECT c.id,v.* FROM faturamento_carga c CROSS JOIN (VALUES '+tuples+') v('+','.join(fields)+') ON CONFLICT DO NOTHING;')
 sql.append("DO $check$ BEGIN IF (SELECT count(*) FROM ffo.faturamento_cfop_itens WHERE carga_id=(SELECT id FROM faturamento_carga))<>"+str(len(items))+" OR (SELECT sum(peso) FROM ffo.faturamento_cfop_itens WHERE carga_id=(SELECT id FROM faturamento_carga)) IS DISTINCT FROM "+str(peso)+"::numeric OR (SELECT sum(valor_total_faturado) FROM ffo.faturamento_cfop_itens WHERE carga_id=(SELECT id FROM faturamento_carga)) IS DISTINCT FROM "+str(valor)+"::numeric THEN RAISE EXCEPTION 'Contagem ou totais divergentes'; END IF; END $check$;")
 sql+=['GRANT USAGE ON SCHEMA ffo TO granjabiadmin;','GRANT SELECT ON ffo.faturamento_cfop_cargas,ffo.faturamento_cfop_itens,ffo.faturamento_cfop_itens_atuais TO granjabiadmin;','COMMIT;']
 args.saida.mkdir(exist_ok=True,parents=True);(args.saida/'01_importar_faturamento_cfop.sql').write_text('\n'.join(sql),encoding='utf-8');(args.saida/'CONFERENCIA.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps({k:v for k,v in report.items() if k not in ('cfops','peso_por_mes')},ensure_ascii=False))
if __name__=='__main__':main()
