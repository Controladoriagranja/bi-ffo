from pathlib import Path
import sys,json,time,os
ROOT=Path(r'\\192.168.1.139\Controladoria\BI_Granja\Agrosys_Extractor');BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT));from Core.agrosys_contas import carregar_config,contas_configuradas,ReservaExecucao
from Core.agrosys_engine import AgrosysEngine
import argparse
cli=argparse.ArgumentParser();cli.add_argument('--ano',type=int,default=2026);cli.add_argument('--mes',type=int,default=11);args=cli.parse_args();YEAR=args.ano;MONTH=args.mes
assert 2024<=YEAR<=2026 and 1<=MONTH<=12
for unit in ('1',):
 folder=BASE/'extracoes'/f'{YEAR}{MONTH:02}_{unit}';folder.mkdir(parents=True,exist_ok=True);statefile=folder/'estado.json'
 state=json.loads(statefile.read_text(encoding='utf-8'))if statefile.exists()else{}
 if state.get('status')=='BAIXADO':continue
 config=carregar_config();accounts=[r for r in contas_configuradas(config)if r[0]in (1,2,3)and(not state.get('usuario')or r[1]==state['usuario'])]
 reservation=ReservaExecucao(accounts,config['BASE_AGROSYS'],'ffo_custo_wsc281d9')
 def save():
  temp=statefile.with_suffix('.tmp');temp.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding='utf-8');temp.replace(statefile)
 state['status']='AGUARDANDO_CONTA' if not state.get('processo')else state.get('status');save()
 try:
  # O Core utiliza locks independentes para robo e conta; nao usa a conta 4.
  from Core.agrosys_contas import ReservaArquivo,chave_recurso
  while not reservation.robo.tentar():time.sleep(15)
  while reservation.conta is None:
   for number,user,password in reservation.contas:
    lock=ReservaArquivo(reservation.pasta/('conta-'+chave_recurso(reservation.base_url+'/'+user)+'.lock'))
    if lock.tentar():reservation.conta=lock;chosen=(number,user,password);break
   if reservation.conta is None:time.sleep(15)
  number,user,password=chosen;state.update(usuario=user,conta=number,empresa='12',unidade=unit,ano=YEAR,mes=MONTH);save()
  ag=AgrosysEngine(config['BASE_AGROSYS'],user,password,folder/'html');ag.deadline_tarefa=time.monotonic()+1800
  try:
   ag.login();original=ag.configurar_unidade
   def configure(unidade,menu,modulo='20121'):
    original(unidade,menu,modulo);ag.session.cookies.set('semp-empresa','12',domain='sistema.granjabrasilia.com.br',path='/')
   ag.configurar_unidade=configure
   if state.get('processo'):
    html=ag.baixar_relatorio(processo=state['processo'],referer=config['BASE_AGROSYS']+'/webpro/webcus/wsc281d9',manter_processo=True,tentativas=60,espera=20)
   else:
    capture=ag.capturar_processo
    def captured(*a,**kw):
     result=capture(*a,**kw)
     if result:state.update(status='SOLICITADO',processo=str(result));save()
     return result
    ag.capturar_processo=captured
    html=ag.executar_relatorio(caminho='/webpro/webcus/wsc281d9',menu=20349,modulo='20121',unidade='1',filtros={'vparint1':str(MONTH),'vparint2':str(YEAR),'vflag-uni':'','vuni-unidade':unit,'vtipo':'G','vori-codigo':'','vori-descricao':'','vocultar':'','vpad-btdisp.x':'Disparar'},nome_debug='custo_transformacao_'+unit,manter_processo=True,tentativas_disparo=1,tentativas=60,espera=20)
   if isinstance(html,tuple):html=html[0]
   if not isinstance(html,str)or len(html)<200:raise ValueError('Relatorio vazio')
   path=folder/'relatorio.html';path.write_text(html,encoding='utf-8');state.update(status='BAIXADO',arquivo=str(path));save();print('BAIXADO',unit,state.get('processo'),flush=True)
  finally:ag.session.close()
 except Exception as error:
  state.update(erro=type(error).__name__+': '+str(error));save();raise
 finally:reservation.liberar()
