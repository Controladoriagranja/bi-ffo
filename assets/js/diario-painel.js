/* Somente FFO. Componentes de seleção reutilizados do PCP; regras próprias do Diário. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:2}):'—';
 const vals=id=>PcpMulti.values($(id).value),key=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const monthName=m=>new Date(Date.UTC(2026,m-1,1)).toLocaleDateString('pt-BR',{month:'long',timeZone:'UTC'});
 const dateLabel=d=>d.split('-').reverse().join('/');
 let catalog=[],snapshots=[],visiblePeriods=new Set(),cutoff=FfoProductionDays.previousDay(),model=FfoProductionDays.build([]),generation=0,mode='dia',phase='loading',errorMessage='',lastPeriodKey='';
 const details=FfoIndicatorDetails.create();let detailContext=null;
 function weekOf(date){const thursday=new Date(date+'T00:00:00Z');thursday.setUTCDate(thursday.getUTCDate()+4-(thursday.getUTCDay()||7));const year=thursday.getUTCFullYear(),week=Math.ceil(((thursday-new Date(Date.UTC(year,0,1)))/86400000+1)/7);return year+'-W'+String(week).padStart(2,'0');}
 function options(id,entries){const selected=$(id).value;$(id).replaceChildren(...entries.map(([value,label])=>{const o=document.createElement('option');o.value=String(value);o.textContent=label;return o;}));$(id).value=selected;}
 function closeFilters(){for(const id of ['group','year','month','week','day'])$(id).pcpMulti?.controller.closeAll();}
 function status(message,error=false){$('status').textContent=message;$('status').toggleAttribute('data-error',error);$('status').hidden=!error;}
 function syncMonths(){const years=vals('year'),months=[...new Set(catalog.filter(p=>!years.length||years.includes(String(p.ano))).map(p=>Number(p.mes)))].sort((a,b)=>a-b);options('month',months.map(m=>[String(m),monthName(m)]));$('month').value=vals('month').filter(m=>months.includes(Number(m))).join(',');}
 function dates(){return model.dates.filter(d=>visiblePeriods.has(d.slice(0,7)));}
 function syncDates(){const all=dates(),weeks=[...new Set(all.map(weekOf))];options('week',weeks.map(w=>[w,w.slice(0,4)+' · Semana '+Number(w.slice(6))]));options('day',all.map(d=>[d,dateLabel(d)]));$('week').value=vals('week').filter(w=>weeks.includes(w)).join(',');$('day').value=vals('day').filter(d=>all.includes(d)).join(',');}
 function selectedDates(){const days=vals('day'),weeks=vals('week');return dates().filter(d=>(!days.length||days.includes(d))&&(!weeks.length||weeks.includes(weekOf(d))));}
 function aggregateRows(type,allowed){return model[type].filter(r=>Object.keys(r.daily).some(d=>allowed.has(d)));}
 function sum(values){const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v));return valid.length?valid.reduce((n,v)=>n+v,0):null;}
 function mean(values){const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v));return valid.length?valid.reduce((n,v)=>n+v,0)/valid.length:null;}
 const weight=v=>v===null?'—':(v/1000).toLocaleString('pt-BR',{maximumFractionDigits:3});
 function fitColumns(){const table=$('plan'),scroll=table.closest('.pm-scroll'),style=getComputedStyle(scroll),indicator=parseFloat(style.getPropertyValue('--ffo-indicator')),unit=parseFloat(style.getPropertyValue('--ffo-unit')),summary=parseFloat(style.getPropertyValue('--ffo-summary'))||110,count=Math.max(1,table.querySelectorAll('thead .pm-period-cell').length),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font='600 11px '+getComputedStyle(table).fontFamily;const natural=Math.max(84,...[...table.querySelectorAll('.pm-period-cell')].map(c=>ctx.measureText(c.textContent.trim()).width+24)),available=Math.max(0,scroll.clientWidth-indicator-unit-2*summary),slots=Math.max(1,Math.floor(available/natural)),width=Math.max(natural,available/Math.min(count,slots));scroll.style.setProperty('--ffo-data',width+'px');table.style.width=(indicator+unit+2*summary+count*width)+'px';}
 function fitHeight(){const scroll=$('plan').closest('.pm-scroll'),note=$('allocationNote'),height=window.visualViewport?.height||innerHeight,available=Math.max(180,height-scroll.getBoundingClientRect().top-note.getBoundingClientRect().height-42);scroll.style.maxHeight=Math.floor(available)+'px';}
 function render(){
  const selected=selectedDates(),allowed=new Set(selected),groups=new Map();
  for(const date of selected){const k=mode==='dia'?date:mode==='semana'?weekOf(date):date.slice(0,7);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(date);}
  const columns=[...groups].map(([id,days])=>({id,days,label:mode==='dia'?dateLabel(id):mode==='semana'?'Semana '+Number(id.slice(6))+' · '+id.slice(0,4):monthName(Number(id.slice(5)))+'/'+id.slice(0,4),title:dateLabel(days[0])+' a '+dateLabel(days.at(-1))}));
  const table=$('plan'),scroll=table.closest('.pm-scroll'),group=vals('group'),search=key($('search').value);
  table.querySelector('colgroup')?.remove();const cg=document.createElement('colgroup');cg.innerHTML='<col class="pm-indicator-col"><col class="pm-unit-col">'+columns.map(()=>'<col class="pm-data-col">').join('')+'<col class="pm-summary-col"><col class="pm-summary-col">';table.prepend(cg);
  table.querySelector('thead').innerHTML='<tr><th scope="col">Indicador</th><th scope="col" title="Unidade de medida">UM</th>'+columns.map((c,i)=>'<th scope="col" class="pm-period-cell pm-band-'+i%2+'" title="'+esc(c.title)+'">'+esc(c.label)+'</th>').join('')+'<th scope="col" class="pm-summary-mean">Média</th><th scope="col" class="pm-summary-total">Total</th></tr>';
  let html='',count=0;
  for(const type of ['industry','raw']){
   if(group.length&&!group.includes(type))continue;
   const allRows=aggregateRows(type,allowed),rows=allRows.filter(r=>!search||key(r.code+' '+r.label).includes(search));
   if(type==='raw')html+='<tr class="pm-section"><th colspan="'+(columns.length+4)+'"><span>Matéria-Prima</span></th></tr>';
   function rowMarkup(r,total=false,index=0){
    const daily=selected.map(d=>r.daily[d]),periodTotal=sum(daily),dailyMean=mean(daily);
    return '<tr class="'+(total?'pm-total':'pm-product')+' pm-row-'+index%2+'"><th scope="row">'+esc(FfoIndicators.displayName((r.code?r.code+' — ':'')+r.label))+'</th><td>TON</td>'+columns.map((c,i)=>{const moved=c.days.flatMap(d=>r.transfers?.[d]||[]),title=moved.length?'Inclui matéria-prima acumulada de dias sem produção: '+moved.map(x=>dateLabel(x.date)+' ('+fmt(x.qty/1000)+' TON)').join(', '):'',kg=sum(c.days.map(d=>r.daily[d]));return '<td class="pm-period-cell pm-band-'+i%2+'"'+(title?' title="'+esc(title)+'"':'')+'>'+weight(kg)+'</td>';}).join('')+'<td class="pm-summary-mean" title="Média diária em TON: vazios excluídos; zeros informados incluídos.">'+weight(dailyMean)+'</td><td class="pm-summary-total" title="Total em TON dos dias selecionados.">'+weight(periodTotal)+'</td></tr>';
   }
   rows.forEach((r,i)=>{html+=rowMarkup(r,false,i);count++;});
   if(rows.length){const total={code:'',label:type==='industry'?'TOTAL PRODUZIDO':'TOTAL MATÉRIA-PRIMA',unit:'KG',daily:{},original:[]};
    // O total visível considera as linhas filtradas; sem pesquisa, coincide com o total oficial.
    for(const d of selected)total.daily[d]=sum(rows.map(r=>r.daily[d]));
    if(type==='industry'&&!search&&snapshots.length===1)total.original=[{row:snapshots[0].industry.find(r=>r.totalRow)}];
    html+=rowMarkup(total,true,rows.length);
    const dailyItemMeans=selected.map(d=>mean(rows.map(r=>r.daily[d]))),itemTotalMean=mean(rows.map(r=>sum(selected.map(d=>r.daily[d]))));
    html+='<tr class="pm-average pm-row-'+(rows.length+1)%2+'" data-average-section="'+type+'"><th scope="row">'+(type==='industry'?'Média dos Produtos':'Média das Matérias-Primas')+'</th><td>TON</td>'+columns.map((c,i)=>'<td class="pm-period-cell pm-band-'+i%2+'" title="Média entre os itens com valor neste período; vazios excluídos e zeros incluídos.">'+weight(mean(rows.map(r=>sum(c.days.map(d=>r.daily[d])))))+'</td>').join('')+'<td class="pm-summary-mean" title="Média diária das médias entre os itens.">'+weight(mean(dailyItemMeans))+'</td><td class="pm-summary-total" title="Média dos totais dos itens no período selecionado.">'+weight(itemTotalMean)+'</td></tr>';
   }else if(type==='raw'&&phase==='ready')html+='<tr class="pm-empty"><td colspan="'+(columns.length+4)+'">Matéria-prima não disponível para os filtros selecionados.</td></tr>';
  }
  if(columns.length){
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
   indicators.forEach((r,index)=>{
    const focus=r.product?' data-ffo-product="'+r.product+'"':'';
    html+='<tr class="pm-product pm-row-'+index%2+'"><th scope="row" title="'+esc(r.formula)+'"><button type="button" class="ffo-detail-link" data-ffo-detail="'+r.kind+'"'+focus+'>'+esc(FfoIndicators.displayName(r.label))+'</button></th><td>%</td>'+columns.map((c,i)=>{
     const result=calculated[i],v=r.field?result[r.field]:productYields[i].find(p=>p.code===r.product).percent,title=v===null?(r.field==='adherencePercent'?'Plano diário indisponível para calcular a aderência.':'Um ou mais produtos estão sem produção informada ou matéria-prima positiva para o cálculo.'):(r.field==='adherencePercent'?result.inside+' de '+result.planned+' produtos/dia; plano disponível em '+result.planDays+' de '+result.selectedDays+' dias. '+r.formula:r.formula);
     return '<td class="pm-period-cell pm-band-'+i%2+' '+(r.kind==='adherence'?FfoIndicators.adherenceBand(v):'')+'" title="'+esc(title)+'"><button type="button" class="ffo-detail-link" data-ffo-detail="'+r.kind+'"'+focus+' data-ffo-column="'+i+'">'+(v===null?'—':fmt(v)+'%')+'</button></td>';
    }).join('');
    const average=mean(selected.map((d,i)=>r.field?dailyIndicators[i][r.field]:dailyProductYields[i].find(p=>p.code===r.product).percent));
    html+='<td class="pm-summary-mean '+(r.kind==='adherence'?FfoIndicators.adherenceBand(average):'')+'" title="Média aritmética dos percentuais diários válidos; vazios excluídos e zeros incluídos."><button type="button" class="ffo-detail-link" data-ffo-summary="mean" data-ffo-detail="'+r.kind+'"'+focus+'>'+(average===null?'—':fmt(average)+'%')+'</button></td><td class="pm-summary-total pm-not-applicable" aria-label="Total não se aplica a percentuais"></td></tr>';
   });
  }
  if(!count)html='<tr class="pm-empty"><td colspan="'+(columns.length+4)+'">'+esc(phase==='loading'?'Consultando dados…':phase==='error'?'Não foi possível consultar os dados. Confira a mensagem acima.':'Nenhum registro para os filtros selecionados.')+'</td></tr>';
  table.querySelector('tbody').innerHTML=html;table.querySelector('tfoot').innerHTML='';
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
 async function load(initial=false){const id=++generation;details.close();detailContext=null;phase='loading';snapshots=[];model=FfoProductionDays.build([]);render();status('Consultando os períodos selecionados…');
  try{
   if(initial){const first=contract(await apiGet('/api/portal/fabrica_racao/plano-manual'));if(id!==generation)return;catalog=first.periodos||[];options('year',[...new Set(catalog.map(p=>String(p.ano)))].sort().map(y=>[y,y]));$('year').value=String(first.year||catalog[0]?.ano||'');syncMonths();$('month').value=String(first.month||catalog[0]?.mes||'');}
   const years=vals('year'),months=vals('month'),periods=catalog.filter(p=>(!years.length||years.includes(String(p.ano)))&&(!months.length||months.includes(String(Number(p.mes)))));
   const periodKey=p=>p.ano+'-'+String(p.mes).padStart(2,'0');visiblePeriods=new Set(periods.map(periodKey));
   // A alocação usa o histórico completo antes de recortar meses, dias ou semanas.
   const context=visiblePeriods.size?catalog:[];
   const results=[];for(let offset=0;offset<context.length;offset+=4){const batch=await Promise.all(context.slice(offset,offset+4).map(p=>apiGet('/api/portal/fabrica_racao/plano-manual',{ano:p.ano,mes:p.mes}).then(contract)));if(id!==generation)return;results.push(...batch);}
   snapshots=results.filter(s=>s.year&&s.month).sort((a,b)=>a.year-b.year||a.month-b.month);cutoff=FfoProductionDays.previousDay();model=FfoProductionDays.build(snapshots,{cutoff});phase='ready';syncDates();render();status(periods.length?'Dados consultados · '+periods.length+' período(s) · até '+dateLabel(cutoff)+' (D−1) · somente dias com produção.':'Nenhuma carga disponível para os filtros selecionados.');
  }catch(e){if(id!==generation)return;phase='error';snapshots=[];model=FfoProductionDays.build([]);errorMessage=e.message||'Falha na consulta.';render();status(errorMessage,true);}
 }
 PcpMulti.enhance($('ffoFilters'));
 for(const id of ['group','year','month','week','day']){const trigger=$(id+'Multi').querySelector('button');trigger.setAttribute('aria-label',$(id).getAttribute('aria-label'));}
 $('group').onchange=render;$('search').oninput=render;$('day').onchange=render;$('week').onchange=render;
 $('plan').onclick=e=>{const b=e.target.closest('[data-ffo-detail]');if(!b||!detailContext)return;const index=b.dataset.ffoColumn,columns=index===undefined?detailContext.columns:[detailContext.columns[Number(index)]],initialFilters=index===undefined?{years:vals('year'),months:vals('month'),weeks:vals('week'),days:vals('day')}:{years:[...new Set(columns[0].days.map(d=>d.slice(0,4)))],months:[...new Set(columns[0].days.map(d=>String(Number(d.slice(5,7)))))],weeks:[],days:columns[0].days};details.open(b.dataset.ffoDetail,{...detailContext,mode:b.dataset.ffoSummary==='mean'?'dia':detailContext.mode,columns,initialFilters,focusProduct:b.dataset.ffoProduct||null});};
 $('year').onchange=()=>{syncMonths();load();};$('month').onchange=()=>load();
 $('refresh').onclick=()=>{closeFilters();load(!catalog.length);};
 $('clear').onclick=()=>{for(const id of ['group','year','month','week','day'])$(id).value='';$('search').value='';closeFilters();syncMonths();load(!catalog.length);};
 for(const radio of document.querySelectorAll('[name="period"]'))radio.onchange=()=>{mode=radio.value;closeFilters();render();};
 $('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';};
 new ResizeObserver(fitColumns).observe($('plan').closest('.pm-scroll'));
 new ResizeObserver(fitHeight).observe($('allocationNote'));window.addEventListener('resize',fitHeight);window.visualViewport?.addEventListener('resize',fitHeight);
 load(true);
})();
