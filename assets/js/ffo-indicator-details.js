/* Sub-relatórios FFO: tabelas por produto, filtros locais e registros sem soma. */
window.FfoIndicatorDetails=(()=>{
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),valid=v=>typeof v==='number'&&Number.isFinite(v);
 const num=v=>valid(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:3}):'—',pct=v=>valid(v)?v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%':'—',ton=v=>valid(v)?num(v/1000):'—',date=d=>d.split('-').reverse().join('/');
 const monthLabel=m=>new Date(Date.UTC(2026,Number(m)-1,1)).toLocaleDateString('pt-BR',{month:'long',timeZone:'UTC'});
 function week(d){const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));const y=t.getUTCFullYear();return y+'-W'+String(Math.ceil(((t-new Date(Date.UTC(y,0,1)))/86400000+1)/7)).padStart(2,'0');}
 function create(){
  const dialog=document.createElement('dialog');dialog.className='ffo-sub-dialog';dialog.setAttribute('aria-labelledby','ffoSubTitle');
  const fields=[['Year','Ano'],['Month','Mês'],['Week','Semana'],['Day','Dia'],['Product','Produto']];
  dialog.innerHTML='<header class="ffo-sub-header"><div><h2 id="ffoSubTitle"></h2><p id="ffoSubContext"></p></div><div class="ffo-sub-actions"><button type="button" class="button" id="ffoSubMax" aria-pressed="false">Maximizar</button><button type="button" class="button" id="ffoSubClose">Fechar</button></div></header><div class="ffo-sub-filters">'+fields.map(([id,label])=>'<div class="pm-filter-field"><span>'+label+'</span><select id="ffoSub'+id+'" aria-label="'+label+' do sub-relatório"></select></div>').join('')+'<div class="ffo-sub-filter-actions"><fieldset class="pm-period-flags"><legend>Agrupamento do sub-relatório</legend>'+[['dia','Dia'],['semana','Semana'],['mes','Mês']].map(([value,label])=>'<label><input type="radio" name="ffoSubPeriod" value="'+value+'"><span>'+label+'</span></label>').join('')+'</fieldset><button type="button" class="button button-ghost-danger" id="ffoSubClear">Limpar filtros</button></div></div><div class="ffo-sub-body"><p class="ffo-sub-note" id="ffoSubNote" role="status"></p><div id="ffoSubTable" class="ffo-sub-scroll"></div><section id="ffoSubFacts"><h3>Valores por produto e dia</h3><div class="ffo-sub-scroll" id="ffoSubFactsTable"></div></section></div>';
  document.body.append(dialog);const q=s=>dialog.querySelector(s),select=id=>q('#ffoSub'+id),values=id=>PcpMulti.values(select(id).value);let context=null,kind='yield',grouping='dia',sort={column:0,direction:1};
  for(const p of FfoIndicators.products){const o=document.createElement('option');o.value=p.code;o.textContent=p.label;select('Product').append(o);}PcpMulti.enhance(q('.ffo-sub-filters'));
  for(const [id] of fields)q('#ffoSub'+id+'Multi button').setAttribute('aria-label',select(id).getAttribute('aria-label'));
  function closeFilters(){for(const [id] of fields)select(id).pcpMulti.controller.closeAll();}
  function opts(id,entries,chosen=values(id)){select(id).replaceChildren(...entries.map(([value,label])=>{const o=document.createElement('option');o.value=String(value);o.textContent=label;return o;}));const available=new Set(entries.map(([v])=>String(v)));select(id).value=chosen.filter(v=>available.has(v)).join(',');}
  const unique=items=>[...new Set(items)].sort();
  function availableProducts(){if(kind!=='yield')return FfoIndicators.products;if(context?.focusProduct==='general')return [{code:'general',label:'Rendimento da Produção'}];return FfoIndicators.products.filter(p=>p.code===context?.focusProduct);}
  function yieldRows(days){const result=FfoIndicators.yields(context.model,days);return context.focusProduct==='general'?[{code:'general',label:'Rendimento da Produção',percent:result.percent}]:result.perProduct;}
  function periodDates(){if(!context)return [];const years=values('Year'),months=values('Month');return context.model.dates.filter(d=>(!years.length||years.includes(d.slice(0,4)))&&(!months.length||months.includes(String(Number(d.slice(5,7))))));}
  function syncMonths(){const years=values('Year'),months=unique(context.model.dates.filter(d=>!years.length||years.includes(d.slice(0,4))).map(d=>Number(d.slice(5,7)))).sort((a,b)=>a-b);opts('Month',months.map(m=>[m,monthLabel(m)]));}
  function syncDays(){const weeks=values('Week'),days=periodDates().filter(d=>!weeks.length||weeks.includes(week(d)));opts('Day',days.map(d=>[d,date(d)]));}
  function syncWeeks(){opts('Week',unique(periodDates().map(week)).map(w=>[w,w.slice(0,4)+' · Semana '+Number(w.slice(6))]));syncDays();}
  function currentDays(){const chosen=values('Day'),weeks=values('Week');return periodDates().filter(d=>(!weeks.length||weeks.includes(week(d)))&&(!chosen.length||chosen.includes(d)));}
  const table=(headers,rows,bands=[])=>'<table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map((row,ri)=>'<tr>'+row.map((cell,i)=>(i===0?'<th scope="row">':'<td class="'+(bands[ri]?.[i-1]||'')+'">')+esc(cell)+(i===0?'</th>':'</td>')).join('')+'</tr>').join('')+'</tbody></table>';
  function factTable(headers,records){
   const sorted=records.map((r,index)=>({...r,index})).sort((a,b)=>{const x=a.values[sort.column],y=b.values[sort.column];if(x==null||y==null)return x==null?(y==null?a.index-b.index:1):-1;return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'pt-BR',{numeric:true}))*sort.direction||a.index-b.index;});
   const head=headers.map((h,i)=>'<th scope="col" aria-sort="'+(sort.column===i?(sort.direction===1?'ascending':'descending'):'none')+'"><button type="button" class="ffo-fact-sort" data-fact-sort="'+i+'" title="Ordenar por '+esc(h)+'">'+esc(h)+' <span aria-hidden="true">'+(sort.column===i?(sort.direction===1?'↑':'↓'):'↕')+'</span></button></th>').join('');
   return '<table><thead><tr>'+head+'</tr></thead><tbody>'+sorted.map(r=>'<tr>'+r.cells.map((v,i)=>(i===0?'<th scope="row">':'<td class="'+(r.bands?.[i]||'')+'">')+esc(v)+(i===0?'</th>':'</td>')).join('')+'</tr>').join('')+'</tbody></table>';
  }
  function render(){if(!context)return;const chosen=values('Product'),days=currentDays(),products=availableProducts().filter(p=>!chosen.length||chosen.includes(p.code)),buckets=new Map();for(const d of days){const key=grouping==='dia'?d:grouping==='semana'?week(d):d.slice(0,7);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(d);}
   const columns=[...buckets].map(([key,days])=>({days,label:grouping==='dia'?date(key):grouping==='semana'?'Sem. '+Number(key.slice(6))+' / '+key.slice(0,4):key.slice(5)+'/'+key.slice(0,4)}));
   const results=columns.map(c=>kind==='yield'?yieldRows(c.days):FfoIndicators.adherenceByProduct(c.days,context.planByDay));
   q('#ffoSubTitle').textContent=kind==='yield'?(context.focusProduct==='general'?'Rendimento da Produção':'Rendimento — '+(availableProducts()[0]?.label||'')):'Aderência ao Plano por Produto';q('#ffoSubContext').textContent=(days.length?date(days[0])+' a '+date(days.at(-1)):'Nenhum dia para os filtros selecionados')+' · corte '+date(context.cutoff)+' (D−1)';
   q('#ffoSubTable').innerHTML=table(['Produto',...columns.map(c=>c.label)],products.map(p=>[p.label,...results.map(rows=>pct(rows.find(r=>r.code===p.code)?.percent))]),kind==='adherence'?products.map(p=>results.map(rows=>FfoIndicators.adherenceBand(rows.find(r=>r.code===p.code)?.percent))):[]);
   if(kind==='yield'){
    const general=context.focusProduct==='general';q('#ffoSubNote').textContent=general?'Rendimento da Produção = média do grupo Pena/Sangue e do grupo Vísceras. O grupo Vísceras é a média dos rendimentos de farinha e óleo. A base de vísceras inclui o resíduo de vísceras e todos os demais itens de matéria-prima, exceto penas e sangue. Semana/mês recalculam pelas bases acumuladas. Sem os componentes necessários: —.':context.focusProduct==='378'?'Farinha Pena/Sangue ÷ (resíduos de penas + resíduos de sangue) × 100. Semana/mês recalculam pelas bases acumuladas. Sem base positiva: —.':'Produção do produto ÷ (resíduo de vísceras + todos os demais itens de matéria-prima, exceto penas e sangue) × 100. Semana/mês recalculam pelas bases acumuladas. Sem base positiva: —.';
    const facts=[];for(const d of days){for(const p of yieldRows([d]).filter(p=>products.some(x=>x.code===p.code)))facts.push(general?{cells:[date(d),p.label,pct(p.percent)],values:[d,p.label,p.percent]}:{cells:[date(d),p.label,ton(p.produced),ton(p.material),pct(p.percent)],values:[d,p.label,p.produced,p.material,p.percent]});}
    q('#ffoSubFactsTable').innerHTML=factTable(general?['Data','Indicador','Rendimento']:['Data','Produto','Produção (TON)','Matéria-prima (TON)','Rendimento'],facts);
   }else{
    const per=FfoIndicators.adherenceByProduct(days,context.planByDay).filter(p=>products.some(x=>x.code===p.code)),known=per.reduce((n,p)=>n+p.planned,0),expected=days.length*products.length;
    q('#ffoSubNote').textContent='Plano e realizado são exibidos individualmente por produto e data, sem somar os três produtos. A tolerância é ±5%, inclusive os limites. Cobertura: '+known+' de '+expected+' produtos/dia com base válida; '+(expected-known)+' sem base válida. '+(!known?'Não há plano diário válido disponível nesta consulta.':'Percentuais consolidados usam contagens de produtos/dia, com esta cobertura.');
    const facts=per.flatMap(p=>p.details.map(r=>{const status=!r.eligible?'Plano ou realizado não informado':r.inside?'Dentro de ±5%':'Fora de ±5%',band=r.eligible?FfoIndicators.adherenceBand(r.inside?100:0):'';return {cells:[date(r.date),p.label,ton(r.plan),ton(r.actual),pct(r.deviation),status],values:[r.date,p.label,r.plan,r.actual,r.deviation,status],bands:['','','','',band,band]};}));
    q('#ffoSubFactsTable').innerHTML=factTable(['Data','Produto','Plano Até (TON)','Produção Até (TON)','Desvio','Situação'],facts);
   }
   q('#ffoSubFacts').hidden=!days.length;
  }
  select('Year').onchange=()=>{syncMonths();syncWeeks();render();};select('Month').onchange=()=>{syncWeeks();render();};select('Week').onchange=()=>{syncDays();render();};select('Day').onchange=render;select('Product').onchange=render;
  for(const radio of dialog.querySelectorAll('[name=ffoSubPeriod]'))radio.onchange=()=>{grouping=radio.value;closeFilters();render();};
  q('#ffoSubClear').onclick=()=>{for(const [id] of fields)select(id).value='';closeFilters();syncMonths();syncWeeks();render();};
  q('#ffoSubFactsTable').onclick=e=>{const b=e.target.closest('[data-fact-sort]');if(!b)return;const column=Number(b.dataset.factSort);sort={column,direction:sort.column===column?-sort.direction:1};render();};
  q('#ffoSubClose').onclick=()=>dialog.close();q('#ffoSubMax').onclick=()=>{const max=dialog.classList.toggle('ffo-sub-maximized');q('#ffoSubMax').textContent=max?'Restaurar':'Maximizar';q('#ffoSubMax').setAttribute('aria-pressed',String(max));};
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{closeFilters();context=null;});
  return {open(type,data){kind=type;context=data;grouping=data.mode;sort={column:0,direction:1};const days=unique(data.columns.flatMap(c=>c.days)),initial=data.initialFilters||{};opts('Product',availableProducts().map(p=>[p.code,p.label]),[]);
   opts('Year',unique(context.model.dates.map(d=>d.slice(0,4))).map(y=>[y,y]),initial.years??unique(days.map(d=>d.slice(0,4))));
   select('Month').value='';syncMonths();select('Month').value=(initial.months??unique(days.map(d=>String(Number(d.slice(5,7)))))).join(',');
   select('Week').value='';select('Day').value='';syncWeeks();select('Week').value=(initial.weeks||[]).join(',');syncDays();select('Day').value=(initial.days||[]).join(',');select('Product').value='';
   for(const r of dialog.querySelectorAll('[name=ffoSubPeriod]'))r.checked=r.value===grouping;if(!dialog.open)dialog.showModal();render();},close(){if(dialog.open)dialog.close();}};
 }
 return {create};
})();
