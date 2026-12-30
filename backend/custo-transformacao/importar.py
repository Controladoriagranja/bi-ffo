from pathlib import Path
import sys,datetime,calendar
from psycopg2.extras import Json
BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE));from ffo_custo import parse
sys.path.insert(0,r'\\192.168.1.139\Controladoria\BI_Granja\PortalBI\BI_Suprimentos_novo\etl');from suprimentos_store import connection
def publish(year,month):
 path=BASE/'extracoes'/f'{year}{month:02}_1'/'relatorio.html'
 from bs4 import BeautifulSoup
 text=BeautifulSoup(path.read_text(encoding='utf-8'),'html.parser').get_text(' ',strip=True)[:800]
 assert f'01/{month:02}/{year}'in text and f'{calendar.monthrange(year,month)[1]:02}/{month:02}/{year}'in text,'Período divergente'
 r=parse(path)
 with connection()as c,c.cursor()as q:
  q.execute("INSERT INTO ffo.custo_transformacao_mensal(empresa,unidade,mes,producao_kg,custos,custo_total,arquivo,sha256)VALUES('12','1',%s,%s,%s,%s,%s,%s)ON CONFLICT(empresa,unidade,mes)DO UPDATE SET producao_kg=excluded.producao_kg,custos=excluded.custos,custo_total=excluded.custo_total,arquivo=excluded.arquivo,sha256=excluded.sha256,carregado_em=now()WHERE custo_transformacao_mensal.sha256<>excluded.sha256",(datetime.date(year,month,1),r['producao_kg'],Json({k:str(v)for k,v in r['custos'].items()}),r['custo_total'],r['arquivo'],r['sha256']))
 return r
if __name__=='__main__':
 r=publish(int(sys.argv[1]),int(sys.argv[2]));print('IMPORTADO',r['producao_kg'],r['custo_total'])
