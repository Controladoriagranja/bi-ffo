/* Somente FFO. Componentes de seleção reutilizados do PCP; regras próprias do Diário. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=DiarioPresentation.number;
 const vals=id=>PcpMulti.values($(id).value),key=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const monthName=m=>new Date(Date.UTC(2026,m-1,1)).toLocaleDateString('pt-BR',{month:'long',timeZone:'UTC'});
 const dateLabel=d=>d.split('-').reverse().join('/');
 let catalog=[],snapshots=[],visiblePeriods=new Set(),cutoff=FfoProductionDays.previousDay(),model=FfoProductionDays.build([]),generation=0,mode='dia',phase='loading',errorMessage='',lastPeriodKey='';
 const details=FfoIndicatorDetails.create();let detailContext=null;
 function weekOf(date){const thursday=new Date(date+'T00:00:00Z');thursday.setUTCDate(thursday.getUTCDate()+4-(thursday.getUTCDay()||7));const year=thursday.getUTCFullYear(),week=Math.ceil(((thursday-new Date(Date.UTC(year,0,1)))/86400000+1)/7);return year+'-W'+String(week).padStart(2,'0');}
 function options(id,entries){const selected=$(id).value;$(id).replaceChildren(...entries.map(([value,label])=>{const o=document.createElement('option');o.value=String(value);o.textContent=label;return o;}));$(id).value=selected;}
 function closeFilters(){for(const id of ['group','year','month','week','day'])$(id).pcpMulti?.controller.closeAll();}
 function status(message,error=false){$('status').textContent=message;$('status').toggleAttribute('data-error',error);$('status').hidden=!error;}
 function updateTimestamp(){
  const timestamps=snapshots.filter(s=>visiblePeriods.has(s.year+'-'+String(s.month).padStart(2,'0'))).map(s=>s.ultima_importacao).filter(Boolean).map(v=>new Date(v)).filter(d=>Number.isFinite(d.getTime()));
  const latest=timestamps.length?new Date(Math.max(...timestamps.map(d=>d.getTime()))):null;
  $('ffoUpdated').textContent=latest?latest.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—';
  $('ffoUpdated').title=latest?'Última importação do Diário no banco, nos períodos selecionados (horário de Brasília).':'Data da importação indisponível.';
 }
 function syncMonths(){const years=vals('year'),months=[...new Set(catalog.filter(p=>!years.length||years.includes(String(p.ano))).map(p=>Number(p.mes)))].sort((a,b)=>a-b);options('month',months.map(m=>[String(m),monthName(m)]));$('month').value=vals('month').filter(m=>months.includes(Number(m))).join(',');}
 function dates(){return model.dates.filter(d=>visiblePeriods.has(d.slice(0,7)));}
 function syncDates(){const all=dates(),weeks=[...new Set(all.map(weekOf))];options('week',weeks.map(w=>[w,w.slice(0,4)+' · Semana '+Number(w.slice(6))]));options('day',all.map(d=>[d,dateLabel(d)]));$('week').value=vals('week').filter(w=>weeks.includes(w)).join(',');$('day').value=vals('day').filter(d=>all.includes(d)).join(',');}
 function selectedDates(){const days=vals('day'),weeks=vals('week');return dates().filter(d=>(!days.length||days.includes(d))&&(!weeks.length||weeks.includes(weekOf(d))));}
 function aggregateRows(type,allowed){return model[type].filter(r=>Object.keys(r.daily).some(d=>allowed.has(d)));}
 function sum(values){const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v));return valid.length?valid.reduce((n,v)=>n+v,0):null;}
 function mean(values){const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v));return valid.length?valid.reduce((n,v)=>n+v,0)/valid.length:null;}
 const weight=v=>fmt(typeof v==='number'?v/1000:null);
 function fitColumns(){const table=$('plan'),scroll=table.closest('.pm-scroll'),style=getComputedStyle(scroll),indicator=parseFloat(style.getPropertyValue('--ffo-indicator')),unit=parseFloat(style.getPropertyValue('--ffo-unit')),summary=parseFloat(style.getPropertyValue('--ffo-summary'))||110,count=Math.max(1,table.querySelectorAll('thead .pm-period-cell').length),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font='400 12px '+getComputedStyle(table).fontFamily;const natural=Math.max(84,...[...table.querySelectorAll('.pm-period-cell')].map(c=>ctx.measureText(c.textContent.trim()).width+24)),available=Math.max(0,scroll.clientWidth-indicator-unit-2*summary),slots=Math.max(1,Math.floor(available/natural)),width=Math.max(natural,available/Math.min(count,slots));scroll.style.setProperty('--ffo-data',width+'px');table.style.width=(indicator+unit+2*summary+count*width)+'px';}
 function fitHeight(){const scroll=$('plan').closest('.pm-scroll'),note=$('allocationNote'),height=window.visualViewport?.height||innerHeight,available=Math.max(180,height-scroll.getBoundingClientRect().top-note.getBoundingClientRect().height-42);scroll.style.maxHeight=Math.floor(available)+'px';}
 function render(){
  const selected=selectedDates(),allowed=new Set(selected),groups=new Map();
  for(const date of selected){const k=mode==='dia'?date:mode==='semana'?weekOf(date):date.slice(0,7);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(date);}
  const columns=[...groups].map(([id,days])=>({id,days,label:mode==='dia'?dateLabel(id):mode==='semana'?'Semana '+Number(id.slice(6))+' · '+id.slice(0,4):monthName(Number(id.slice(5)))+'/'+id.slice(0,4),title:dateLabel(days[0])+' a '+dateLabel(days.at(-1))}));
  const table=$('plan'),scroll=table.closest('.pm-scroll'),group=vals('group'),search=key($('search').value);
  table.querySelector('colgroup')?.remove();const cg=document.createElement('colgroup');cg.innerHTML='<col class="pm-indicator-col"><col class="pm-unit-col">'+columns.map(()=>'<col class="pm-data-col">').join('')+'<col class="pm-summary-col"><col class="pm-summary-col">';table.prepend(cg);
  table.querySelector('thead').innerHTML='<tr><th scope="col">Indicador</th><th scope="col" title="Unidade de medida">UM</th>'+columns.map((c,i)=>'<th scope="col" class="pm-period-cell" title="'+esc(c.title)+'">'+esc(c.label)+'</th>').join('')+'<th scope="col" class="pm-summary-mean">Média</th><th scope="col" class="pm-summary-total">Total</th></tr>';
  let html='',count=0;const chartRows=[];
  for(const type of ['industry','raw']){
   if(group.length&&!group.includes(type))continue;
   const allRows=aggregateRows(type,allowed),rows=allRows.filter(r=>!search||key(r.code+' '+r.label).includes(search));
   html+='<tr class="pm-section"><th colspan="'+(columns.length+4)+'"><span>'+ (type==='industry'?'Produção de Farinha e Óleo':'Matéria-Prima') +'</span></th></tr>';
   function rowMarkup(r,total=false,index=0){
    const daily=selected.map(d=>r.daily[d]),periodTotal=sum(daily),dailyMean=mean(columns.map(c=>sum(c.days.map(d=>r.daily[d]))));chartRows.push({key:type+':'+(r.code||'total'),title:FfoIndicators.displayName((r.code?r.code+' — ':'')+r.label),unit:'TON',days:selected,daily:Object.fromEntries(selected.map(d=>[d,r.daily[d]==null?null:r.daily[d]/1000])),period:mode});
    return '<tr class="'+(total?'pm-total':'pm-product')+'"><th scope="row">'+esc(FfoIndicators.displayName((r.code?r.code+' — ':'')+r.label))+'</th><td>TON</td>'+columns.map((c,i)=>{const moved=c.days.flatMap(d=>r.transfers?.[d]||[]),title=moved.length?'Inclui matéria-prima acumulada de dias sem produção: '+moved.map(x=>dateLabel(x.date)+' ('+fmt(x.qty/1000)+' TON)').join(', '):'',kg=sum(c.days.map(d=>r.daily[d]));return '<td class="pm-period-cell"'+(title?' title="'+esc(title)+'"':'')+'>'+weight(kg)+'</td>';}).join('')+'<td class="pm-summary-mean" title="Média dos períodos exibidos em TON: vazios excluídos; zeros informados incluídos.">'+weight(dailyMean)+'</td><td class="pm-summary-total" title="Total em TON dos dias selecionados.">'+weight(periodTotal)+'</td></tr>';
   }
   rows.forEach((r,i)=>{html+=rowMarkup(r,false,i);count++;});
   if(rows.length){const total={code:'',label:type==='industry'?'TOTAL PRODUZIDO':'TOTAL MATÉRIA-PRIMA',unit:'KG',daily:{},original:[]};
    // O total visível considera as linhas filtradas; sem pesquisa, coincide com o total oficial.
    for(const d of selected)total.daily[d]=sum(rows.map(r=>r.daily[d]));
    if(type==='industry'&&!search&&snapshots.length===1)total.original=[{row:snapshots[0].industry.find(r=>r.totalRow)}];
    html+=rowMarkup(total,true,rows.length);
   }else if(type==='raw'&&phase==='ready')html+='<tr class="pm-empty"><td colspan="'+(columns.length+4)+'">Matéria-prima não disponível para os filtros selecionados.</td></tr>';
  }
  if(columns.length&&(!group.length||group.some(g=>g==='industry'||g==='raw'))){
   html+='<tr class="pm-section"><th colspan="'+(columns.length+4)+'"><span>Indicadores de Desempenho</span></th></tr>';
   const planByDay=FfoIndicators.fromSnapshots(snapshots);
   detailContext={model,columns,planByDay,cutoff,mode};
   const calculated=columns.map(c=>FfoIndicators.calculate(model,c.days,planByDay));
   const productYields=columns.map(c=>FfoIndicators.yields(model,c.days).perProduct);
   const dailyIndicators=selected.map(d=>FfoIndicators.calculate(model,[d],planByDay)),dailyProductYields=selected.map(d=>FfoIndicators.yields(model,[d]).perProduct);
   const indicators=[
    {label:'Aderência ao plano',kind:'adherence',field:'adherencePercent',formula:'Produtos/dia dentro de ±5% do Plano Até ÷ produtos/dia com base válida × 100. Abra para conferir cada produto e a cobertura do plano.'},
    ...FfoIndicators.products.map(p=>({label:'Rendimento '+p.label,kind:'yield',product:p.code,formula:p.code==='378'?'Farinha Pena/Sangue ÷ (resíduos de penas + sangue) × 100.':'Produção do produto ÷ (resíduo de vísceras + demais matérias-primas, exceto penas e sangue) × 100.'})),
    {label:'Rendimento da produção',kind:'yield',product:'general',field:'yieldPercent',formula:'Média de pena/sangue e vísceras. Pena/sangue = farinha pena/sangue ÷ (resíduos de penas + sangue). Vísceras = média dos rendimentos de farinha de vísceras e óleo, ambos usando resíduos de vísceras e demais matérias-primas, exceto penas e sangue.'}
   ];
   const indicatorOrder=['377','378','379','general','adherence'];
   indicators.sort((a,b)=>indicatorOrder.indexOf(a.product||a.kind)-indicatorOrder.indexOf(b.product||b.kind));
   indicators.forEach((r,index)=>{
    const focus=r.product?' data-ffo-product="'+r.product+'"':'';
    chartRows.push({key:'indicator:'+r.kind+':'+(r.product||''),title:FfoIndicators.displayName(r.label),unit:'%',days:selected,period:mode,daily:Object.fromEntries(selected.map((d,i)=>[d,r.field?dailyIndicators[i][r.field]:dailyProductYields[i].find(p=>p.code===r.product).percent])),periodValue:days=>r.field?FfoIndicators.calculate(model,days,planByDay)[r.field]:FfoIndicators.yields(model,days).perProduct.find(p=>p.code===r.product).percent});
    html+='<tr class="pm-product '+(r.product==='general'?'pm-separator ':'')+(r.product==='general'||r.kind==='adherence'?'diary-indicator-bold':'')+'"><th scope="row" title="'+esc(r.formula)+'"><button type="button" class="ffo-detail-link" data-ffo-detail="'+r.kind+'"'+focus+'>'+esc(FfoIndicators.displayName(r.label))+'</button></th><td>%</td>'+columns.map((c,i)=>{
     const result=calculated[i],v=r.field?result[r.field]:productYields[i].find(p=>p.code===r.product).percent,title=v===null?(r.field==='adherencePercent'?'Plano diário indisponível para calcular a aderência.':'Um ou mais produtos estão sem produção informada ou matéria-prima positiva para o cálculo.'):(r.field==='adherencePercent'?result.inside+' de '+result.planned+' produtos/dia; plano disponível em '+result.planDays+' de '+result.selectedDays+' dias. '+r.formula:r.formula);
     return '<td class="pm-period-cell '+(r.kind==='adherence'?FfoIndicators.adherenceBand(v):'')+'" title="'+esc(title)+'"><button type="button" class="ffo-detail-link" data-ffo-detail="'+r.kind+'"'+focus+' data-ffo-column="'+i+'">'+(v===null?'—':fmt(v)+'%')+'</button></td>';
    }).join('');
    const average=mean(columns.map((c,i)=>r.field?calculated[i][r.field]:productYields[i].find(p=>p.code===r.product).percent));
    html+='<td class="pm-summary-mean '+(r.kind==='adherence'?FfoIndicators.adherenceBand(average):'')+'" title="Média das colunas exibidas na granularidade selecionada; vazios excluídos e zeros incluídos. Semanas parciais incluídas apenas com os dias filtrados até D−1."><button type="button" class="ffo-detail-link" data-ffo-summary="mean" data-ffo-detail="'+r.kind+'"'+focus+'>'+(average===null?'—':fmt(average)+'%')+'</button></td><td class="pm-summary-total pm-not-applicable" aria-label="Total não se aplica a percentuais"></td></tr>';
   });
  }
  if(columns.length&&(!group.length||group.includes('billing'))){
   const daily={},billingProducts=new Map(['377','378','379'].map(code=>[code,{code,daily:{}}]));let unavailable=false,hasSource=false;
   for(const snapshot of snapshots){const billing=snapshot.faturamento;if(billing?.contrato!=='ffo-faturamento-v1'||billing.status==='indisponivel'){if(visiblePeriods.has(snapshot.year+'-'+String(snapshot.month).padStart(2,'0')))unavailable=true;continue;}hasSource=hasSource||(visiblePeriods.has(snapshot.year+'-'+String(snapshot.month).padStart(2,'0'))&&billing.status==='disponivel');for(const product of billing.produtos||[]){const row=billingProducts.get(String(product.codigo));if(!row)continue;for(const [day,value] of Object.entries(product.valores||{}))if(day<=cutoff&&typeof value==='number'&&Number.isFinite(value))row.daily[day]=value;}for(const [day,value] of Object.entries(billing.valores||{})){if(day<=cutoff&&typeof value==='number'&&Number.isFinite(value))daily[day]=value;}}
   html+='<tr class="pm-section pm-billing-section"><th colspan="'+(columns.length+4)+'"><span>Faturamento</span></th></tr>';
   for(const r of billingProducts.values()){
    const label=FfoIndicators.displayName(r.code+' — '+(model.industry.find(p=>String(p.code)===r.code)?.label||FfoIndicators.products.find(p=>p.code===r.code)?.label||r.code));
    if(search&&!key(label).includes(search))continue;
    chartRows.push({key:'billing:'+r.code,title:label,unit:'TON',days:selected,period:mode,daily:Object.fromEntries(selected.map(d=>[d,r.daily[d]==null?null:r.daily[d]/1000]))});
    html+='<tr class="pm-product pm-billing-product"><th scope="row">'+esc(label)+'</th><td>TON</td>'+columns.map(c=>'<td class="pm-period-cell">'+weight(sum(c.days.map(d=>r.daily[d])))+'</td>').join('')+'<td class="pm-summary-mean">'+weight(mean(columns.map(c=>sum(c.days.map(d=>r.daily[d])))))+'</td><td class="pm-summary-total">'+weight(sum(selected.map(d=>r.daily[d])))+'</td></tr>';count++;
   }
   if(!search||key('Peso Faturado').includes(search)){
    chartRows.push({key:'billing:fatur',title:'Peso Faturado',unit:'TON',days:selected,period:mode,daily:Object.fromEntries(selected.map(d=>[d,daily[d]==null?null:daily[d]/1000]))});
    html+='<tr class="pm-product pm-billing-row pm-separator"><th scope="row">Peso Faturado</th><td>TON</td>'+columns.map(c=>'<td class="pm-period-cell" title="Soma da coluna Peso das vendas dos produtos 377, 378 e 379, pela data de emissão; não inclui devoluções e outras saídas.">'+weight(sum(c.days.map(d=>daily[d])))+'</td>').join('')+'<td class="pm-summary-mean" title="Média por período exibido do Peso faturado: dias cobertos sem lançamentos contam como zero; sem cobertura, indisponível.">'+weight(mean(columns.map(c=>sum(c.days.map(d=>daily[d])))))+'</td><td class="pm-summary-total" title="Soma do Peso dos dias selecionados, em TON.">'+weight(sum(selected.map(d=>daily[d])))+'</td></tr>';count++;
   }
   if(unavailable||!hasSource)html+='<tr class="pm-stock-message"><td colspan="'+(columns.length+4)+'" role="status">'+(unavailable?'Faturamento indisponível em um ou mais períodos. Confira a API, a carga e as permissões de leitura.':'Sem carga de faturamento para os períodos selecionados.')+'</td></tr>';
  }
  if(columns.length&&(!group.length||group.includes('stock'))){
   const stock=FfoStock.build(snapshots,cutoff),rows=stock.rows.filter(r=>!search||key(r.code+' '+r.label).includes(search));
   html+='<tr class="pm-section pm-stock-section"><th colspan="'+(columns.length+4)+'"><span>Estoque</span></th></tr>';
   function stockRow(r,total=false){
    const label=FfoIndicators.displayName((r.code?r.code+' — ':'')+r.label);
    chartRows.push({key:'stock:'+(r.code||'total'),title:label,unit:'TON',days:selected,period:mode,aggregation:'last',daily:Object.fromEntries(selected.map(d=>[d,r.daily[d]==null?null:r.daily[d]/1000]))});
    return '<tr class="'+(total?'pm-total':'pm-product')+' pm-stock-row"><th scope="row">'+esc(label)+'</th><td>TON</td>'+columns.map(c=>{
     const day=c.days.at(-1),source=r.sourceDates?.[day],title='Saldo Atual do último movimento até '+dateLabel(day)+(source&&source!==day?' (sem movimento neste dia; saldo de '+dateLabel(source)+')':'')+'. Saldos não são somados entre datas.';
     return '<td class="pm-period-cell" title="'+esc(title)+'">'+weight(FfoStock.closing(r,c.days))+'</td>';
    }).join('')+'<td class="pm-summary-mean" title="Média dos saldos finais dos períodos exibidos; vazios excluídos, zeros incluídos.">'+weight(mean(columns.map(c=>FfoStock.closing(r,c.days))))+'</td><td class="pm-summary-total" title="Saldo final do último dia selecionado; não soma os saldos entre datas.">'+weight(FfoStock.closing(r,selected))+'</td></tr>';
   }
   rows.forEach(r=>{html+=stockRow(r);count++;});
   if(rows.length){
    const total={code:'',label:'Total do Estoque',daily:{}};
    for(const day of selected){const values=rows.map(r=>r.daily[day]);total.daily[day]=values.every(v=>typeof v==='number'&&Number.isFinite(v))?sum(values):null;}
    html+=stockRow(total,true);
   }
   if(stock.status==='indisponivel'||!rows.length)html+='<tr class="pm-stock-message"><td colspan="'+(columns.length+4)+'" role="status">'+(stock.status==='indisponivel'?'Estoque indisponível em um ou mais períodos. Confira a versão da API e as permissões de leitura do estoque.':search?'Nenhum produto de estoque para a pesquisa.':'Sem estoque disponível para os filtros selecionados.')+'</td></tr>';
  }
  if(!count&&!columns.length)html='<tr class="pm-empty"><td colspan="'+(columns.length+4)+'">'+esc(phase==='loading'?'Consultando dados…':phase==='error'?'Não foi possível consultar os dados. Confira a mensagem acima.':'Nenhum registro para os filtros selecionados.')+'</td></tr>';
  table.querySelector('tbody').innerHTML=html;DiarioPresentation.merge(table);table.querySelector('tfoot').innerHTML='';
  table.querySelectorAll('tbody tr.pm-product,tbody tr.pm-total').forEach((row,i)=>window.DiarioGraficos?.bind(row,chartRows[i]));window.DiarioGraficos?.finish();
  fitColumns();
  $('period').textContent=selected.length?dateLabel(selected[0])+' a '+dateLabel(selected.at(-1))+' · valores em TON · corte '+dateLabel(cutoff)+' (D−1)'+(vals('day').length||vals('week').length?' · totais dos dias filtrados':''):'';
  $('tableTitle').textContent=mode==='dia'?'Indicadores por dia':mode==='semana'?'Indicadores por semana':'Indicadores por mês';
  const pending=model.pending.filter(r=>visiblePeriods.has(r.date.slice(0,7))),pendingQty=sum(pending.map(r=>r.qty));
  const coverage=FfoIndicators.adherenceByProduct(selected,FfoIndicators.fromSnapshots(snapshots)),known=coverage.reduce((n,p)=>n+p.planned,0);
  $('allocationNote').textContent=phase==='ready'?'Dias sem valor de produção foram ocultados. A matéria-prima desses dias foi acumulada no próximo dia com produção, antes dos filtros de dia e semana. Plano: '+known+' de '+selected.length*3+' produtos/dia com base válida na consulta. Abra os indicadores para conferir cada produto.'+(pendingQty?' '+(pendingQty/1000).toLocaleString('pt-BR',{maximumFractionDigits:3})+' TON pendentes: ainda não há próximo dia com produção disponível.':''):'';
  requestAnimationFrame(fitHeight);
  const periodKey=mode+'|'+columns.map(c=>c.id).join('|');if(lastPeriodKey!==periodKey){lastPeriodKey=periodKey;requestAnimationFrame(()=>{scroll.scrollLeft=scroll.scrollWidth;});}
 }
 function contract(data){if(data?.ok!==true||data.contrato!=='ffo-diario-v2')throw Error('A API respondeu com uma versão incompatível do Diário da indústria.');return data;}
 async function load(initial=false){window.DiarioGraficos?.loading();const id=++generation;details.close();detailContext=null;phase='loading';snapshots=[];model=FfoProductionDays.build([]);render();status('Consultando os períodos selecionados…');
  try{
   if(initial){const first=contract(await apiGet('/api/portal/fabrica_racao/plano-manual'));if(id!==generation)return;catalog=first.periodos||[];options('year',[...new Set(catalog.map(p=>String(p.ano)))].sort().map(y=>[y,y]));$('year').value=String(first.year||catalog[0]?.ano||'');syncMonths();$('month').value=String(first.month||catalog[0]?.mes||'');}
   const years=vals('year'),months=vals('month'),periods=catalog.filter(p=>(!years.length||years.includes(String(p.ano)))&&(!months.length||months.includes(String(Number(p.mes)))));
   const periodKey=p=>p.ano+'-'+String(p.mes).padStart(2,'0');visiblePeriods=new Set(periods.map(periodKey));
   // A alocação usa o histórico completo antes de recortar meses, dias ou semanas.
   const context=visiblePeriods.size?catalog:[];
   const results=[];for(let offset=0;offset<context.length;offset+=4){const batch=await Promise.all(context.slice(offset,offset+4).map(p=>apiGet('/api/portal/fabrica_racao/plano-manual',{ano:p.ano,mes:p.mes}).then(contract)));if(id!==generation)return;results.push(...batch);}
   snapshots=results.filter(s=>s.year&&s.month).sort((a,b)=>a.year-b.year||a.month-b.month);cutoff=FfoProductionDays.previousDay();model=FfoProductionDays.build(snapshots,{cutoff});phase='ready';syncDates();render();updateTimestamp();status(periods.length?'Dados consultados · '+periods.length+' período(s) · até '+dateLabel(cutoff)+' (D−1) · somente dias com produção.':'Nenhuma carga disponível para os filtros selecionados.');
  }catch(e){if(id!==generation)return;phase='error';snapshots=[];model=FfoProductionDays.build([]);errorMessage=e.message||'Falha na consulta.';render();updateTimestamp();status(errorMessage,true);}
 }
 PcpMulti.enhance($('ffoFilters'));
 for(const id of ['group','year','month','week','day']){const trigger=$(id+'Multi').querySelector('button');trigger.setAttribute('aria-label',$(id).getAttribute('aria-label'));}
 $('group').onchange=render;$('search').oninput=render;$('day').onchange=render;$('week').onchange=render;
 $('plan').onclick=e=>{const b=e.target.closest('[data-ffo-detail]');if(!b||!detailContext)return;const index=b.dataset.ffoColumn,columns=index===undefined?detailContext.columns:[detailContext.columns[Number(index)]],initialFilters=index===undefined?{years:vals('year'),months:vals('month'),weeks:vals('week'),days:vals('day')}:{years:[...new Set(columns[0].days.map(d=>d.slice(0,4)))],months:[...new Set(columns[0].days.map(d=>String(Number(d.slice(5,7)))))],weeks:[],days:columns[0].days};details.open(b.dataset.ffoDetail,{...detailContext,mode:b.dataset.ffoSummary==='mean'?'dia':detailContext.mode,columns,initialFilters,focusProduct:b.dataset.ffoProduct||null});};
 $('year').onchange=()=>{syncMonths();load();};$('month').onchange=()=>load();
 $('refresh').onclick=()=>{closeFilters();load(!catalog.length);};
 $('clear').onclick=()=>{for(const id of ['group','year','month','week','day'])$(id).value='';$('search').value='';closeFilters();syncMonths();load(!catalog.length);};
 for(const radio of document.querySelectorAll('[name="period"]'))radio.onchange=()=>{mode=radio.value;closeFilters();render();};
 $('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.dispatchEvent(new Event('dashboard:theme-changed'));};
 new ResizeObserver(fitColumns).observe($('plan').closest('.pm-scroll'));
 new ResizeObserver(fitHeight).observe($('allocationNote'));window.addEventListener('resize',fitHeight);window.visualViewport?.addEventListener('resize',fitHeight);
 window.DiarioGraficos?.configure({snapshot:()=>({period:mode,filters:{grupo:vals('group'),ano:vals('year'),mes:vals('month'),dia:vals('day').map(d=>String(Number(d.slice(8))))},options:{grupo:[{value:'industry',label:'Produção'},{value:'raw',label:'Matéria-prima'},{value:'billing',label:'Faturamento'},{value:'stock',label:'Estoque'}],ano:[...new Set(catalog.map(p=>String(p.ano)))],mes:[...new Set(catalog.map(p=>Number(p.mes)))].sort((a,b)=>a-b).map(m=>({value:String(m),label:monthName(m)})),dia:[...new Set(dates().map(d=>String(Number(d.slice(8)))))].sort((a,b)=>Number(a)-Number(b))}}),change:(filters,period)=>{for(const [id,k] of [['group','grupo'],['year','ano'],['month','mes']])$(id).value=filters[k]||'';const dayNumbers=PcpMulti.values(filters.dia);$('day').value=model.dates.filter(d=>dayNumbers.includes(String(Number(d.slice(8))))).join(',');mode=period;document.querySelector('[name="period"][value="'+mode+'"]').checked=true;load();},clear:()=>{$('clear').click();}});
 load(true);
})();
