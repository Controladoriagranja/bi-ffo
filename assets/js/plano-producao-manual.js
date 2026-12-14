/* Plano FFO: consulta SQL pela API e upload manual autorizado. */
'use strict';
window.PlanoManual=(()=>{
 const $=id=>document.getElementById(id),clean=v=>String(v??'').replace(/_x000d_/gi,'').replace(/\s+/g,' ').trim(),key=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null,fmt=(v,pct=false)=>num(v)===null?'—':v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+(pct?'%':'');
 const day=v=>String(v).slice(0,10).split('-').reverse().join('/');
 let consultation='loading',sort={column:null,direction:1};
 let state={plan:null,raw:null},collapsed=new Set(),expanded=true;
 const rangeLabel=r=>day(r.start)+' a '+day(r.end),pctColumns=new Set([3,6,7]);
 function material(){return {value:state.resumo?.materia_prima??null,rows:state.raw?.items||[],reason:state.resumo?.situacao==='PROVISORIO_SEM_VINCULO_PRODUTO_MP'?'':state.resumo?.situacao||(consultation==='error'?'Rendimento indisponível: falha na consulta.':consultation==='loading'?'Consultando dados…':'Nenhuma carga disponível para o período.')};}
 function ordered(rows){
  if(sort.column===null)return rows;
  const level=r=>({family:0,category:1,product:2}[r.kind]??2);
  const compare=(a,b)=>{
   const x=sort.column===0?a.row.label:a.row.values[sort.column-1],y=sort.column===0?b.row.label:b.row.values[sort.column-1];
   if(x==null||y==null)return x==null?(y==null?a.index-b.index:1):-1;
   return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'pt-BR',{numeric:true}))*sort.direction||a.index-b.index;
  };
  const roots=[],stack=[];
  rows.forEach((row,index)=>{const node={row,index,children:[]};while(stack.length&&level(stack.at(-1).row)>=level(row))stack.pop();(stack.length?stack.at(-1).children:roots).push(node);stack.push(node);});
  function flatten(nodes){return nodes.sort(compare).flatMap(n=>[n.row,...flatten(n.children)]);}
  return flatten(roots);
 }
 function headings(headers){return '<tr>'+['Plano Produção (Produto)',...headers].map((h,i)=>'<th scope="col" aria-sort="'+(sort.column===i?(sort.direction===1?'ascending':'descending'):'none')+'"><button type="button" class="pm-sort-button" data-sort="'+i+'" title="Ordenar por '+esc(h)+'">'+esc(h)+' <span aria-hidden="true" class="pm-sort-arrow">'+(sort.column===i?(sort.direction===1?'↑':'↓'):'↕')+'</span></button></th>').join('')+'</tr>';}
 function render(){
  const p=state.plan,selected=$('group').value,search=key($('search').value),materialTotal=material();
  $('plan').querySelector('thead').innerHTML=headings(p?.headers||['Plano Mestre','Plano Ajustado','Ajuste','% Partic','Plano Até','Produção Até','% Produção','% Real','Diferença Plano x Ajuste','Média Atual']);
  const items=ordered(p?.items||[]).filter(r=>(!selected||r.group===selected)&&(!search||key(r.label).includes(search)));
  $('plan').querySelector('tbody').innerHTML=p?items.map(r=>{
   if(r.kind!=='family'&&collapsed.has(r.group)&&!search)return '';
   const label=r.kind==='family'?'<button type="button" data-group="'+esc(r.group)+'" aria-expanded="'+!collapsed.has(r.group)+'">'+(collapsed.has(r.group)?'▸ ':'▾ ')+esc(r.label)+'</button>':esc(r.label);
   return '<tr class="pm-'+r.kind+'"><th scope="row">'+label+'</th>'+r.values.map((v,i)=>'<td>'+esc(fmt(v,pctColumns.has(i)))+'</td>').join('')+'</tr>';
  }).join('')||'<tr class="pm-empty"><td colspan="11">Nenhum produto encontrado.</td></tr>':'<tr class="pm-empty"><td colspan="11">'+esc(consultation==='error'?'Não foi possível consultar os dados. Confira a mensagem de erro acima.':consultation==='loading'?'Consultando dados do banco…':'Nenhuma carga encontrada no banco para o período selecionado.')+'</td></tr>';
  $('plan').querySelector('tfoot').innerHTML=p?'<tr><th scope="row">TOTAL DO PERÍODO</th>'+p.total.map((v,i)=>'<td>'+esc(fmt(v,pctColumns.has(i)))+'</td>').join('')+'</tr>':'';
  const result=state.resumo?.rendimento_percentual??null;
  $('yield').textContent=fmt(result,true);$('yieldContext').textContent=result===null?materialTotal.reason:fmt(p.total[1])+' ÷ '+fmt(materialTotal.value)+' kg × 100 · '+rangeLabel(p.range);
  $('period').textContent=p?rangeLabel(p.range)+' · '+p.entity+' · valores acumulados':'Dezembro de 2026';
  $('sources').innerHTML=['plan','raw'].map(type=>{const x=state[type];return x?'<p><strong>'+esc(type==='plan'?'Plano Mestre':'Matéria-prima')+':</strong> '+esc(x.filename)+' · '+esc(x.entity)+' · '+rangeLabel(x.range)+(type==='raw'?' · '+x.items.length+' linhas elegíveis':'')+'</p>':'';}).join('')||'Nenhum arquivo importado.';
  $('expand').disabled=!p;$('rawOpen').disabled=!state.raw;
 }
 const endpoint='/api/portal/fabrica_racao/plano-manual';
 let generation=0;
 function sync(){
  const selected=$('group').value;$('group').innerHTML='<option value="">Todos</option>'+[...new Set(state.plan?.items.map(r=>r.group)||[])].filter(Boolean).map(g=>'<option>'+esc(g)+'</option>').join('');$('group').value=selected;
  const dates=(state.periodos||[]).map(p=>String(p.periodo_inicio)),current=state.plan?.range.start||dates[0]||'2026-12-01';
  $('year').innerHTML=[...new Set([current,...dates].map(d=>d.slice(0,4)))].sort().map(y=>'<option>'+y+'</option>').join('');$('year').value=current.slice(0,4);
  $('month').innerHTML=[...new Set([current,...dates.filter(d=>d.startsWith(current.slice(0,4)))].map(d=>d.slice(5,7)))].sort().map(m=>'<option value="'+m+'">'+new Date('2026-'+m+'-01T12:00:00').toLocaleDateString('pt-BR',{month:'long'})+'</option>').join('');$('month').value=current.slice(5,7);
 }
 function accept(data){if(data?.ok!==true||data.contrato!=='ffo-plano-v1')throw Error('Resposta da API FFO incompatível.');consultation='ready';state=data;collapsed.clear();expanded=true;$('expand').textContent='Recolher grupos';$('expand').setAttribute('aria-pressed','true');sync();render();$('upload').disabled=!data.pode_importar;}
 async function load(params={}){const id=++generation;consultation='loading';state={plan:null,raw:null};render();status('Consultando dados do banco…');try{const data=await apiGet(endpoint,params);if(id!==generation)return false;accept(data);status(data.plan?'Dados do PostgreSQL ffo · upload manual · rendimento calculado no servidor.':'Nenhuma carga no banco para o período. Importe os dois relatórios.');return true;}catch(e){if(id!==generation)return false;consultation='error';state={plan:null,raw:null};render();$('upload').disabled=true;status(e.message||'Falha na consulta da API.',true);return false;}}
 function status(message,error=false){$('status').textContent=message;$('status').toggleAttribute('data-error',error);}
 async function importFiles(files){
  if(files.length!==2){status('Selecione o Plano Mestre e as Notas Fiscais juntos.',true);return;}
  $('upload').disabled=true;status('Validando e gravando os relatórios no banco…');
  try{const arquivos=[];for(const file of files){if(!/\.xlsx$/i.test(file.name)||file.size>5*1024*1024)throw Error('Envie XLSX de até 5 MB por arquivo.');const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));arquivos.push({nome:file.name,base64:btoa(binary)});}
   const result=await apiGet(endpoint+'/importar',{}, {json:{arquivos}});if(await load({ano:result.plan.range.start.slice(0,4),mes:result.plan.range.start.slice(5,7)}))status(result.importacao?.ja_existia?'Esta carga já existe no banco; nenhum registro duplicado.':'Carga gravada no PostgreSQL ffo e consulta atualizada.');
  }catch(e){status(e.message||'Falha no upload. Nenhuma carga parcial foi confirmada.',true);}finally{$('upload').disabled=!state.pode_importar;$('files').value='';}
 }
 function openRaw(){const rows=material().rows.length?material().rows:state.raw?.items||[],grouped=new Map();for(const r of rows){const k=r.code+'|'+r.unit,x=grouped.get(k)||{code:r.code,label:r.label,unit:r.unit,qty:0,count:0};x.qty+=r.qty;x.count++;grouped.set(k,x);}
  $('rawContext').textContent=(state.raw?state.raw.entity+' · '+rangeLabel(state.raw.range):'')+' · Código ≤ 999 · Qtd.NF · data de Entrada';
  $('rawTable').innerHTML='<thead><tr><th>Item</th><th>Descrição</th><th>UM</th><th>Ocorrências</th><th>Qtd.NF</th></tr></thead><tbody>'+[...grouped.values()].map(x=>'<tr><td>'+x.code+'</td><td>'+esc(x.label)+'</td><td>'+esc(x.unit)+'</td><td>'+x.count+'</td><td>'+fmt(x.qty)+'</td></tr>').join('')+'</tbody><tfoot><tr><th colspan="4">Total</th><td>'+fmt(rows.reduce((n,r)=>n+r.qty,0))+'</td></tr></tfoot>';$('raw').showModal();}
 $('upload').onclick=()=>$('files').click();$('files').onchange=()=>{if($('files').files.length)importFiles([...$('files').files]);};$('fx').onclick=()=>$('formula').showModal();$('rawOpen').onclick=openRaw;
 for(const el of document.querySelectorAll('[data-close]'))el.onclick=()=>el.closest('dialog').close();
 $('group').onchange=render;$('search').oninput=render;$('clear').onclick=()=>{$('group').value='';$('search').value='';sort={column:null,direction:1};collapsed.clear();expanded=true;$('expand').textContent='Recolher grupos';$('expand').setAttribute('aria-pressed','true');load();};
 $('plan').onclick=e=>{const sorter=e.target.closest('[data-sort]');if(sorter){const column=Number(sorter.dataset.sort);sort={column,direction:sort.column===column?-sort.direction:1};render();return;}const b=e.target.closest('[data-group]');if(b){const g=b.dataset.group;if(collapsed.has(g))collapsed.delete(g);else collapsed.add(g);render();}};
 $('expand').onclick=()=>{expanded=!expanded;collapsed=expanded?new Set():new Set(state.plan?.items.map(r=>r.group));$('expand').textContent=expanded?'Recolher grupos':'Expandir grupos';$('expand').setAttribute('aria-pressed',String(expanded));render();};
 $('refresh').onclick=()=>load({ano:$('year').value,mes:$('month').value});
 $('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';};
 $('year').onchange=()=>load({ano:$('year').value});$('month').onchange=()=>load({ano:$('year').value,mes:$('month').value});
 load();return {material,importFiles};
})();
