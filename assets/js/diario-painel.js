/* Somente FFO. Componentes de seleção reutilizados do PCP; regras próprias do Diário. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:2}):'—';
 const vals=id=>PcpMulti.values($(id).value),key=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const monthName=m=>new Date(Date.UTC(2026,m-1,1)).toLocaleDateString('pt-BR',{month:'long',timeZone:'UTC'});
 const dateLabel=d=>d.split('-').reverse().join('/');
 let catalog=[],snapshots=[],generation=0,mode='dia',phase='loading',errorMessage='',lastPeriodKey='';
 function weekOf(date){const thursday=new Date(date+'T00:00:00Z');thursday.setUTCDate(thursday.getUTCDate()+4-(thursday.getUTCDay()||7));const year=thursday.getUTCFullYear(),week=Math.ceil(((thursday-new Date(Date.UTC(year,0,1)))/86400000+1)/7);return year+'-W'+String(week).padStart(2,'0');}
 function options(id,entries){const selected=$(id).value;$(id).replaceChildren(...entries.map(([value,label])=>{const o=document.createElement('option');o.value=String(value);o.textContent=label;return o;}));$(id).value=selected;}
 function closeFilters(){for(const id of ['group','year','month','week','day'])$(id).pcpMulti?.controller.closeAll();}
 function status(message,error=false){$('status').textContent=message;$('status').toggleAttribute('data-error',error);}
 function syncMonths(){const years=vals('year'),months=[...new Set(catalog.filter(p=>!years.length||years.includes(String(p.ano))).map(p=>Number(p.mes)))].sort((a,b)=>a-b);options('month',months.map(m=>[String(m),monthName(m)]));$('month').value=vals('month').filter(m=>months.includes(Number(m))).join(',');}
 function dates(){return [...new Set(snapshots.flatMap(s=>(s.days||[]).map(d=>s.year+'-'+String(s.month).padStart(2,'0')+'-'+String(d).padStart(2,'0'))))].sort();}
 function syncDates(){const all=dates(),weeks=[...new Set(all.map(weekOf))];options('week',weeks.map(w=>[w,w.slice(0,4)+' · Semana '+Number(w.slice(6))]));options('day',all.map(d=>[d,dateLabel(d)]));$('week').value=vals('week').filter(w=>weeks.includes(w)).join(',');$('day').value=vals('day').filter(d=>all.includes(d)).join(',');}
 function selectedDates(){const days=vals('day'),weeks=vals('week');return dates().filter(d=>(!days.length||days.includes(d))&&(!weeks.length||weeks.includes(weekOf(d))));}
 function aggregateRows(type,allowed){const map=new Map();for(const s of snapshots){for(const r of s[type]||[]){if(r.totalRow)continue;const id=r.code+'|'+r.unit,entry=map.get(id)||{code:r.code,label:r.label,unit:r.unit||'KG',daily:{},original:[]};entry.original.push({snapshot:s,row:r});for(const [day,value] of Object.entries(r.values||{})){const date=s.year+'-'+String(s.month).padStart(2,'0')+'-'+day.padStart(2,'0');if(allowed.has(date))entry.daily[date]=value;}map.set(id,entry);}}return [...map.values()];}
 function sum(values){const valid=values.filter(v=>typeof v==='number'&&Number.isFinite(v));return valid.length?valid.reduce((n,v)=>n+v,0):null;}
 function render(){
  const selected=selectedDates(),allowed=new Set(selected),groups=new Map();
  for(const date of selected){const k=mode==='dia'?date:mode==='semana'?weekOf(date):date.slice(0,7);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(date);}
  const columns=[...groups].map(([id,days])=>({id,days,label:mode==='dia'?dateLabel(id):mode==='semana'?'Semana '+Number(id.slice(6))+' · '+id.slice(0,4):monthName(Number(id.slice(5)))+'/'+id.slice(0,4),title:dateLabel(days[0])+' a '+dateLabel(days.at(-1))}));
  const table=$('plan'),scroll=table.closest('.pm-scroll'),group=vals('group'),search=key($('search').value);
  table.querySelector('colgroup')?.remove();const cg=document.createElement('colgroup');cg.innerHTML='<col class="pm-indicator-col"><col class="pm-unit-col">'+columns.map(()=>'<col class="pm-data-col">').join('')+'<col class="pm-summary-col"><col class="pm-summary-col">';table.prepend(cg);
  table.querySelector('thead').innerHTML='<tr><th scope="col">Indicador</th><th scope="col" title="Unidade de medida">UM</th>'+columns.map((c,i)=>'<th scope="col" class="pm-period-cell pm-band-'+i%2+'" title="'+esc(c.title)+'">'+esc(c.label)+'</th>').join('')+'<th scope="col">Média/dia</th><th scope="col">Total</th></tr>';
  let html='',count=0;
  for(const type of ['industry','raw']){
   if(group.length&&!group.includes(type))continue;
   const allRows=aggregateRows(type,allowed),rows=allRows.filter(r=>!search||key(r.code+' '+r.label).includes(search));
   if(type==='raw')html+='<tr class="pm-section"><th colspan="'+(columns.length+4)+'"><span>Matéria-prima</span></th></tr>';
   function rowMarkup(r,total=false,index=0){const dayValues=selected.map(d=>r.daily[d]),totalValue=sum(dayValues);let average=null;
    if(totalValue!==null){if(!vals('day').length&&!vals('week').length&&snapshots.length===1&&type==='industry'){average=total?r.original?.[0]?.row?.average:r.original[0]?.row?.average;}else {const active=dayValues.filter(v=>typeof v==='number').length;average=active?totalValue/active:null;}}
    if(type==='raw')average=null;
    return '<tr class="'+(total?'pm-total':'pm-product')+' pm-row-'+index%2+'"><th scope="row">'+esc((r.code?r.code+' — ':'')+r.label)+'</th><td>'+esc(r.unit)+'</td>'+columns.map((c,i)=>'<td class="pm-period-cell pm-band-'+i%2+'">'+fmt(sum(c.days.map(d=>r.daily[d])))+'</td>').join('')+'<td>'+fmt(average)+'</td><td>'+fmt(totalValue)+'</td></tr>';
   }
   rows.forEach((r,i)=>{html+=rowMarkup(r,false,i);count++;});
   if(rows.length){const total={code:'',label:type==='industry'?'TOTAL PRODUZIDO (KG)':'TOTAL MATÉRIA-PRIMA (KG)',unit:'KG',daily:{},original:[]};
    // O total visível considera as linhas filtradas; sem pesquisa, coincide com o total oficial.
    for(const d of selected)total.daily[d]=sum(rows.map(r=>r.daily[d]));
    if(type==='industry'&&!search&&snapshots.length===1)total.original=[{row:snapshots[0].industry.find(r=>r.totalRow)}];
    html+=rowMarkup(total,true,rows.length);
   }else if(type==='raw'&&phase==='ready')html+='<tr class="pm-empty"><td colspan="'+(columns.length+4)+'">Matéria-prima não disponível para os filtros selecionados.</td></tr>';
  }
  if(!count)html='<tr class="pm-empty"><td colspan="'+(columns.length+4)+'">'+esc(phase==='loading'?'Consultando dados…':phase==='error'?'Não foi possível consultar os dados. Confira a mensagem acima.':'Nenhum registro para os filtros selecionados.')+'</td></tr>';
  table.querySelector('tbody').innerHTML=html;table.querySelector('tfoot').innerHTML='';
  $('period').textContent=selected.length?dateLabel(selected[0])+' a '+dateLabel(selected.at(-1))+' · valores em kg'+(vals('day').length||vals('week').length?' · totais dos dias filtrados':''):'';
  $('tableTitle').textContent=mode==='dia'?'Indicadores por dia':mode==='semana'?'Indicadores por semana':'Indicadores por mês';
  const periodKey=mode+'|'+columns.map(c=>c.id).join('|');if(lastPeriodKey!==periodKey){lastPeriodKey=periodKey;requestAnimationFrame(()=>{scroll.scrollLeft=scroll.scrollWidth;});}
 }
 function contract(data){if(data?.ok!==true||data.contrato!=='ffo-diario-v2')throw Error('A API respondeu com uma versão incompatível do Diário da indústria.');return data;}
 async function load(initial=false){const id=++generation;phase='loading';snapshots=[];render();status('Consultando os períodos selecionados…');
  try{
   if(initial){const first=contract(await apiGet('/api/portal/fabrica_racao/plano-manual'));if(id!==generation)return;catalog=first.periodos||[];options('year',[...new Set(catalog.map(p=>String(p.ano)))].sort().map(y=>[y,y]));$('year').value=String(first.year||catalog[0]?.ano||'');syncMonths();$('month').value=String(first.month||catalog[0]?.mes||'');}
   const years=vals('year'),months=vals('month'),periods=catalog.filter(p=>(!years.length||years.includes(String(p.ano)))&&(!months.length||months.includes(String(Number(p.mes)))));
   const results=[];for(let offset=0;offset<periods.length;offset+=4){const batch=await Promise.all(periods.slice(offset,offset+4).map(p=>apiGet('/api/portal/fabrica_racao/plano-manual',{ano:p.ano,mes:p.mes}).then(contract)));if(id!==generation)return;results.push(...batch);}
   snapshots=results.filter(s=>s.year&&s.month).sort((a,b)=>a.year-b.year||a.month-b.month);phase='ready';syncDates();render();status(snapshots.length?'Dados consultados · '+snapshots.length+' período(s) · agrupamento pelos dias selecionados.':'Nenhuma carga disponível para os filtros selecionados.');
  }catch(e){if(id!==generation)return;phase='error';snapshots=[];errorMessage=e.message||'Falha na consulta.';render();status(errorMessage,true);}
 }
 PcpMulti.enhance($('ffoFilters'));
 for(const id of ['group','year','month','week','day']){const trigger=$(id+'Multi').querySelector('button');trigger.setAttribute('aria-label',$(id).getAttribute('aria-label'));}
 $('group').onchange=render;$('search').oninput=render;$('day').onchange=render;$('week').onchange=render;
 $('year').onchange=()=>{syncMonths();load();};$('month').onchange=()=>load();
 $('refresh').onclick=()=>{closeFilters();load(!catalog.length);};
 $('clear').onclick=()=>{for(const id of ['group','year','month','week','day'])$(id).value='';$('search').value='';closeFilters();syncMonths();load(!catalog.length);};
 for(const radio of document.querySelectorAll('[name="period"]'))radio.onchange=()=>{mode=radio.value;closeFilters();render();};
 $('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';};
 load(true);
})();
