from pathlib import Path
import sys,json,time,datetime,subprocess,msvcrt,calendar
from decimal import Decimal
from psycopg2.extras import Json
BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE))
sys.path.insert(0,r'\\192.168.1.139\Controladoria\BI_Granja\PortalBI\BI_Suprimentos_novo\etl');from suprimentos_store import connection
lock=(BASE/'historico.lock').open('a+b');lock.write(b'0');lock.flush();lock.seek(0);msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
statefile=BASE/'historico.json';state=json.loads(statefile.read_text(encoding='utf-8'))if statefile.exists()else {'concluidos':[],'falhas':[]}
def save():
 state['atualizado_em']=datetime.datetime.now().isoformat();tmp=statefile.with_suffix('.tmp');tmp.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding='utf-8');tmp.replace(statefile)
from importar import publish
for index in range(2026*12+10,2024*12-1,-1):
 year,offset=divmod(index,12);month=offset+1;key=f'{year}-{month:02}'
 if key in state['concluidos']:continue
 state.update(status='COLETANDO',periodo=key);save()
 success=False
 for attempt in range(1,4):
  state['tentativa']=attempt;save()
  try:
   subprocess.run([sys.executable,'-u',str(BASE/'coletar.py'),'--ano',str(year),'--mes',str(month)],check=True,creationflags=subprocess.CREATE_NO_WINDOW)
   publish(year,month);state['concluidos'].append(key);save();success=True;print('IMPORTADO E CONFERIDO',key,flush=True);break
  except Exception as e:
   state['ultimo_erro']=str(e);save();print('PENDENTE',key,str(e),flush=True)
   if attempt<3:time.sleep(60)
 if not success:state['falhas'].append(key);save()
state['status']='OK'if not state['falhas']else'PARCIAL';save()
