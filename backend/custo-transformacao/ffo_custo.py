"""Custos Beira Rio: Agrosys wsc281r9, empresa 12, unidade 1."""
from pathlib import Path
from decimal import Decimal
from datetime import date
import hashlib,unicodedata
from fastapi import APIRouter,Request,HTTPException
ACCOUNTS=[('embalagem','Embalagem','Custo Embalagem'),('mao_obra','Mão de obra','Custo Mao Obra'),('recepcao','Recepção de matéria-prima','Recep MP(T)'),('energia','Energia elétrica','Energia Eletrica(T)'),('aditivos','Aditivos e ingredientes','Aditivos Ingred(T)'),('manutencao','Manutenção','Manut (T)'),('depreciacao','Depreciação de equipamentos','Deprec Equip(T)'),('administrativo','Administrativo','Adm (T)'),('apoio','Áreas de apoio','Areas Apoio(T)'),('caldeiras','Caldeiras','Caldeiras (T)'),('eta_ete','ETA / ETE','ETA ETE(T)'),('outros','Outros gastos','Outros Gastos(T)'),('expedicao','Expedição','Expedição (T)')]
UNITS={'1':'Beira Rio'}
def norm(v):return ''.join(c for c in unicodedata.normalize('NFKD',str(v).upper())if not unicodedata.combining(c)).strip()
def money(v):
 s=v.replace('\xa0','').replace(' ','').strip();negative=s.startswith('(');s=s.strip('()');return Decimal(s.replace('.','').replace(',','.'))*(-1 if negative else 1)if s else Decimal(0)
def parse(path):
 from bs4 import BeautifulSoup
 soup=BeautifulSoup(Path(path).read_text(encoding='utf-8'),'html.parser');heads=None;total=None
 text=soup.get_text(' ',strip=True)
 assert 'BEIRA RIO' in norm(text[:800]) and 'WSC281R9' in norm(text[:800]),'Empresa ou relatório divergente'
 for tr in soup.find_all('tr'):
  cells=tr.find_all(['td','th'],recursive=False)
  if not cells:continue
  if norm(cells[0].get_text())=='CODIGO':heads=[norm(c.get_text(' ',strip=True))for c in cells]
  if cells[0].get_text(strip=True)=='Totais:':
   total=[]
   for c in cells:total.extend([c.get_text(' ',strip=True)]+['']*(int(c.get('colspan',1))-1))
 assert heads and total and len(heads)==len(total),'Cabeçalho e totais incompatíveis'
 values=dict(zip(heads,total));costs={key:money(values[norm(header)])for key,_,header in ACCOUNTS}
 production=money(values[norm('Produção Mês (KG)')]);amount=money(values[norm('Custo Transfor')])
 assert production>0 and abs(sum(costs.values())-amount)<=Decimal('.02'),'Componentes não conferem com o total oficial'
 return dict(producao_kg=production,custos=costs,custo_total=amount,arquivo=str(Path(path).resolve()),sha256=hashlib.sha256(Path(path).read_bytes()).hexdigest())
def payload(conn):
 rows=conn.execute("SELECT * FROM ffo.custo_transformacao_mensal WHERE empresa='12' AND unidade='1' ORDER BY mes").fetchall()
 snapshots=conn.execute("SELECT DISTINCT ON(ano,mes) ano,mes,dados FROM ffo.diario_industria_painel ORDER BY ano,mes,referencia DESC,importado_em DESC,id DESC").fetchall()
 days={}
 for snap in snapshots:
  produced={int(day) for line in snap['dados'].get('industry',[]) if not line.get('totalRow') for day,value in line.get('values',{}).items() if isinstance(value,(int,float)) and value>0}
  if produced:days[(snap['ano'],snap['mes'])]=len(produced)
 output=[]
 for r in rows:
  d=days.get((r['mes'].year,r['mes'].month));output.append(dict(unidade='1',nome='Beira Rio',ano=r['mes'].year,mes=r['mes'].month,producao_kg=float(r['producao_kg']),dias_abate=d,producao_diaria=float(r['producao_kg'])/d if d else None,custo_total=float(r['custo_total']),custos={k:float(v)for k,v in r['custos'].items()},carregado_em=r['carregado_em'].isoformat()))
 return dict(ok=True,dados=output,contas=ACCOUNTS,unidades=UNITS,fonte='Agrosys wsc281r9 · Gerencial · Beira Rio · empresa 12',dias_regra='Datas distintas com produção positiva no Diário da Indústria FFO; sem estimar dias sem base.')
def create_router(banco):
 router=APIRouter()
 @router.get('/api/ffo/custo-transformacao')
 def consultar(request:Request):
  from comercial_acesso import identity
  user=identity(request)
  if user.get('userManagementOnly') or 'diario-fabrica' not in (user.get('factoryAccess')or{}).get('pageIds',[]):raise HTTPException(403,'Acesso ao Diário da Fábrica necessário.')
  with banco()as conn:return payload(conn)
 return router
