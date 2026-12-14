/* Dados exclusivamente da API/SQL. O contrato antigo não alimenta esta tabela. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:2}):'—';
 const key=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 let state=null,sort={column:null,direction:1},generation=0,collapsed=new Set();
 function value(r,c){return c==='label'?r.label:c==='total'||c==='average'?r[c]:r.values[c];}
 function participationRow(r,columns){
  if(r.totalRow)return '';
  return '<tr class="pm-share-row"><th scope="row">↳ % do total produzido no dia</th>'+columns.slice(1).map(([c])=>'<td>'+ (r.percentages?.[c]==null?'—':fmt(r.percentages[c])+'%')+'</td>').join('')+'</tr>';
 }
 function yieldRow(r,columns){
  const title='Produção do produto no dia ÷ total de matéria-prima com Entrada no dia × 100. Total: produção acumulada ÷ matéria-prima acumulada × 100; não soma percentuais. Dias sem entrada registrada ou produção informada: —.';
  return '<tr class="pm-yield-row"><th scope="row" title="'+title+'">'+(r.totalRow?'Rendimento total (%)':'↳ Rendimento (%)')+'</th>'+columns.slice(1).map(([c])=>{
   const v=c==='average'?null:c==='total'?r.yieldTotal:r.yield?.[c];
   return '<td title="'+(v==null?'Sem cálculo: produção não informada, matéria-prima sem entrada positiva no dia, ou média não aplicável.':title)+'">'+(v==null?'—':fmt(v)+'%')+'</td>';
  }).join('')+'</tr>';
 }
 function render(){
  const days=state?.days||[],columns=[['label','Indicador'],...days.map(d=>[String(d),String(d).padStart(2,'0')+'/'+String(state.month).padStart(2,'0')]),['average','Média dia'],['total','Total mês']];
  $('plan').querySelector('thead').innerHTML='<tr>'+columns.map(([c,label])=>'<th scope="col" aria-sort="'+(sort.column===c?(sort.direction===1?'ascending':'descending'):'none')+'"><button type="button" class="pm-sort-button" data-sort="'+c+'">'+label+' <span class="pm-sort-arrow" aria-hidden="true">'+(sort.column===c?(sort.direction===1?'↑':'↓'):'↕')+'</span></button></th>').join('')+'</tr>';
  const query=key($('search').value),selected=$('group').value;
  $('plan').querySelector('tbody').innerHTML=[['industry','Diário da indústria'],['raw','Matéria-prima']].filter(([id])=>!selected||id===selected).map(([id,title])=>{
   let items=(state?.[id]||[]).filter(r=>!r.totalRow&&(!query||key(r.code+' '+r.label).includes(query)));
   if(sort.column!==null)items.sort((a,b)=>{const x=value(a,sort.column),y=value(b,sort.column);if(x==null||y==null)return x==null?(y==null?0:1):-1;return (typeof x==='number'?x-y:String(x).localeCompare(String(y),'pt-BR',{numeric:true}))*sort.direction;});
   const total=(state?.[id]||[]).find(r=>r.totalRow);
   const section='<tr class="pm-section"><th colspan="'+columns.length+'"><button type="button" data-section="'+id+'" aria-expanded="'+!collapsed.has(id)+'">'+(collapsed.has(id)?'▸ ':'▾ ')+title+'</button></th></tr>';
   if(collapsed.has(id))return section;
   return section+(items.length?items.concat(total?[total]:[]).map(r=>'<tr class="'+(r.totalRow?'pm-total':'pm-product')+'"><th scope="row">'+esc((r.code?r.code+' — ':'')+r.label)+'</th>'+columns.slice(1).map(([c])=>'<td>'+fmt(value(r,c))+'</td>').join('')+'</tr>'+(id==='industry'?participationRow(r,columns)+yieldRow(r,columns):'')).join(''):'<tr class="pm-empty"><td colspan="'+columns.length+'">'+(state?'Nenhum registro encontrado.':'Dados indisponíveis. Confira a mensagem acima.')+'</td></tr>');
  }).join('');
  $('plan').querySelector('tfoot').innerHTML='';
  $('period').textContent=state?.reference?'Referência '+state.reference.split('-').reverse().join('/')+' · '+state.entity+' · KG':'';
  $('sources').textContent=state?.sources?'Diário da indústria: '+state.sources.industry+' · Matéria-prima: '+state.sources.raw+'. '+state.notes:'';
 }
 function status(s,error=false){$('status').textContent=s;$('status').toggleAttribute('data-error',error);}
 async function load(params={}){
  const id=++generation;state=null;status('Consultando Diário da indústria e matéria-prima…');render();
  try{
   const data=await apiGet('/api/portal/fabrica_racao/plano-manual',params);if(id!==generation)return;
   if(data?.ok!==true||data.contrato!=='ffo-diario-v2')throw Error('A API ainda está na versão do Plano Mestre antigo. Instale a atualização do Diário da indústria.');
   state=data;
   const periods=data.periodos||[],year=String(data.year||params.ano||2026),month=String(data.month||params.mes||12).padStart(2,'0');
   $('year').innerHTML=[...new Set([year,...periods.map(p=>String(p.ano))])].sort().map(y=>'<option>'+y+'</option>').join('');$('year').value=year;
   $('month').innerHTML=[...new Set([month,...periods.filter(p=>String(p.ano)===year).map(p=>String(p.mes).padStart(2,'0'))])].sort().map(m=>'<option value="'+m+'">'+new Date('2026-'+m+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'long'})+'</option>').join('');$('month').value=month;
   render();status(data.industry.length?'Produção diária em kg · rendimento sobre a matéria-prima recebida no dia. O total considera os acumulados disponíveis.':'Nenhuma carga do Diário da indústria encontrada para o período.');
  }catch(e){if(id!==generation)return;state=null;render();status(e.message||'Falha na consulta.',true);}
 }
 $('plan').onclick=e=>{const s=e.target.closest('[data-sort]'),b=e.target.closest('[data-section]');if(s){const c=s.dataset.sort;sort={column:c,direction:sort.column===c?-sort.direction:1};render();}else if(b){const id=b.dataset.section;collapsed.has(id)?collapsed.delete(id):collapsed.add(id);render();}};
 $('group').onchange=render;$('search').oninput=render;
 $('clear').onclick=()=>{$('group').value='';$('search').value='';sort={column:null,direction:1};collapsed.clear();load();};
 $('refresh').onclick=()=>load({ano:$('year').value,mes:$('month').value});
 $('year').onchange=()=>load({ano:$('year').value});$('month').onchange=$('refresh').onclick;
 $('expand').onclick=()=>{const close=collapsed.size===0;collapsed=close?new Set(['industry','raw']):new Set();$('expand').textContent=close?'Expandir grupos':'Recolher grupos';$('expand').setAttribute('aria-pressed',String(!close));render();};
 $('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';};
 load();
})();
