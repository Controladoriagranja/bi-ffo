(() => {
    const $ = id => document.getElementById(id);
    const ui = {unit: $('alcanceUnidade'), start: $('alcanceInicio'), end: $('alcanceFim'), product: $('alcanceProduto'), table: $('alcanceTabela'), status: $('alcanceStatus')};
    const names = {FFO:'FFO'};let active=false;const productionCard=document.querySelector('.pm-main'),reachCard=document.querySelector('.ffo-reach-main');
    const labels = {faturamento: 'Faturamento', estoque: 'Estoque', alcance: 'Alcance'};
    const format = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    const valid = v => v != null && v !== '' && Number.isFinite(Number(v));
    const calculable = r => valid(r.alcance) && valid(r.estoque) && valid(r.media_diaria);
    const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const br = d => d.split('-').reverse().join('/');
    let view = 'alcance', period = 'dia', rows = [], controller, sequence = 0, sortKey = 'alcance', ascending = true;
    function reset() { const date = today(); ui.start.value = date.slice(0,7)+'-01'; ui.end.value = date; ui.end.max=date; ui.start.max=date; ui.unit.value='FFO'; ui.product.value=''; }
    function bucket(d) {
        if (period==='dia') return d;
        if (period==='mes') return d.slice(0,7);
        const date = new Date(d+'T00:00:00Z'); date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7); return date.toISOString().slice(0,10);
    }
    function render() {
        $('alcanceTitulo').textContent = labels[view]+' · '+({dia:'dia',semana:'semana',mes:'mês'}[period]);
        const query=ui.product.value.trim().toLocaleLowerCase('pt-BR');
        const groups=new Map();
        for(const row of rows){
            if(query && !(`${row.produto} ${row.descricao}`).toLocaleLowerCase('pt-BR').includes(query)) continue;
            const key=row.unidade+'|'+row.produto;
            if(!groups.has(key))groups.set(key,{...row,days:[]});
            groups.get(key).days.push(row);
        }
        const dates=[...new Set(rows.map(r=>r.dia))].sort();
        const periods=[...new Set(dates.map(bucket))];
        const products=[...groups.values()]
            .filter(p=>p.days.some(calculable))
            .map(p=>{
            p.days.sort((a,b)=>a.dia.localeCompare(b.dia));
            const last=p.days.findLast(calculable);
            const total=p.days.reduce((s,r)=>s+Number(r.faturamento||0),0);
            return {...p, referencia:last.dia, media:last.media_diaria, estoque:last.estoque, alcance:last.alcance, total};
        });
        if(view==='alcance')for(const product of products){
            const sums=periods.map(key=>{
                const values=product.days.filter(r=>bucket(r.dia)===key&&r.faturamento!=null&&r.faturamento!==''&&Number.isFinite(Number(r.faturamento))).map(r=>Number(r.faturamento));
                return values.length?values.reduce((a,b)=>a+b,0):null;
            }).filter(value=>value!=null);
            product.media=sums.length?sums.reduce((a,b)=>a+b,0)/sums.length:null;
            product.total=sums.length?sums.reduce((a,b)=>a+b,0):null;
        }
        const compareText=(a,b)=>String(a??'').localeCompare(String(b??''),'pt-BR',{numeric:true,sensitivity:'base'});
        products.sort((a,b)=>{
            if(a[sortKey]==null || b[sortKey]==null){
                if(a[sortKey]!=null)return -1;
                if(b[sortKey]!=null)return 1;
            }
            let comparison=0;
            if(sortKey==='unidade')comparison=compareText(names[a.unidade],names[b.unidade]);
            else if(sortKey==='produto'||sortKey==='descricao')comparison=compareText(a[sortKey],b[sortKey]);
            else if(a[sortKey]!=null&&b[sortKey]!=null)comparison=Number(a[sortKey])-Number(b[sortKey]);
            return comparison*(ascending?1:-1)||compareText(names[a.unidade],names[b.unidade])||compareText(a.produto,b.produto);
        });
        const sortHeader=(key,label)=>`<th aria-sort="${key===sortKey?(ascending?'ascending':'descending'):'none'}"><button type="button" class="alcance-sort" data-sort="${key}" title="Ordenar por ${escape(label)}">${label} ${key===sortKey?(ascending?'↑':'↓'):'↕'}</button></th>`;
        const heads=periods.map(d=>`<th>${escape(period==='mes'?d.slice(5)+'/'+d.slice(0,4):br(d))}</th>`).join('');
        const summaries=view==='alcance'?[['media','Média (TON/'+({dia:'dia',semana:'semana',mes:'mês'}[period])+')'],['estoque','Saldo atual (TON)'],['alcance','Alcance (dias)'],['total','Cons. Total (TON)']]:[['media','Média diária (TON/dia)'],['estoque','Saldo atual (TON)'],['alcance','Alcance (dias)'],['total','Faturamento total (TON)']];
        let rowIndex=0;
        const body=products.map(p=>{
            const cells=periods.map(key=>{
                const ds=p.days.filter(r=>bucket(r.dia)===key);
                const source=view==='alcance'?ds.findLast(calculable):ds.findLast(r=>valid(r.estoque));
                const value=(view==='faturamento'||view==='alcance')?(ds.some(r=>valid(r.faturamento))?ds.reduce((s,r)=>s+Number(r.faturamento||0),0):null):source?.[view];
                return `<td${view!=='faturamento'&&source?' title="Base disponível em '+br(source.dia)+'"':''}>${format(value == null ? null : Number(value)/1000)}</td>`;
            }).join('');
            return `<tr class="alcance-product-row ${rowIndex++%2===0?'alcance-row-light':'alcance-row-alternate'}"><td>${escape(p.produto)}</td><th scope="row">${escape(p.descricao)}</th><td>TON</td>${cells}${summaries.map(([k])=>`<td title="${k==='total'?'Soma do faturamento disponível no intervalo':'Última base calculável do produto: '+br(p.referencia)}">${format(p[k] == null ? null : (k==='alcance' ? p[k] : Number(p[k])/1000))}</td>`).join('')}</tr>`;
        }).join('');
        ui.table.innerHTML=products.length?`<table class="diario-alcance" style="width:100%;min-width:calc(var(--code-width) + var(--indicator-width) + var(--unit-width) + 4 * var(--summary-width) + ${periods.length*120}px)"><colgroup><col style="width:var(--code-width)"><col style="width:var(--indicator-width)"><col style="width:var(--unit-width)">${periods.map(()=>'<col>').join('')}${summaries.map(()=>'<col style="width:var(--summary-width)">').join('')}</colgroup><thead><tr>${sortHeader('produto','Código')}${sortHeader('descricao','Matéria-prima')}<th>UN</th>${heads}${summaries.map(([k,l])=>sortHeader(k,l)).join('')}</tr></thead><tbody>${body}</tbody></table>`:'<p>Nenhum produto encontrado.</p>';
        const refs=[...new Set(products.map(p=>p.referencia))].sort();
        ui.status.textContent=refs.length===1?'Resumo com base disponível em '+br(refs[0])+' · Vendas até D−1':refs.length?'Resumos pela última base calculável de cada produto · '+br(refs[0])+' a '+br(refs.at(-1)):'Nenhum produto com alcance calculável nos dados disponíveis.';
        requestAnimationFrame(()=>{ui.table.scrollLeft=ui.table.scrollWidth;});
    }
    function updateHeader(value, token) {
        if (token!==sequence) return;
        const date=value?new Date(value):null;
        if(date&&!Number.isNaN(date.getTime())) $('ffoUpdated').textContent=date.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})+' - '+date.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour12:false});
    }
    async function refreshHeader(result, token) {
        if(token!==sequence)return;
        $('ffoUpdated').textContent='—';
        if(result.ultima_atualizacao)updateHeader(result.ultima_atualizacao,token);
    }
    async function load() {
        if(!active)return;if(!ui.start.value||!ui.end.value||ui.start.value>ui.end.value||ui.end.value>today()){ui.status.textContent='Informe início e fim válidos, até hoje.';return;}
        const token=++sequence;controller?.abort();controller=new AbortController();ui.status.textContent='Consultando estoque e faturamento…';
        try {
            const result=await apiGet('/api/portal/fabrica_racao/plano-manual',{alcance:true,inicio:ui.start.value,fim:ui.end.value},{silent:true,signal:controller.signal});
            if(token!==sequence)return;
            if(!result.ok||result.contrato!=='ffo-alcance-v1'||!Array.isArray(result.dados))throw Error('Resposta incompleta.');
            rows=result.dados;render();refreshHeader(result,token);
        }catch(e){if(token===sequence&&e.name!=='AbortError'){ui.status.textContent=e.message||'Consulta indisponível. Instale a API e o SQL de Alcance FFO.';ui.table.replaceChildren();}}
    }
    reset();
    const productionRefresh=$('refresh').onclick,productionClear=$('clear').onclick;
    $('refresh').onclick=()=>active?load():productionRefresh();
    $('clear').onclick=()=>{if(!active)return productionClear();reset();view='alcance';period='dia';sortKey='alcance';ascending=true;syncFlags();load();};
    ui.start.onchange=ui.end.onchange=load;ui.product.oninput=render;
    function syncFlags(){for(const b of document.querySelectorAll('#alcanceVisao button'))b.setAttribute('aria-pressed',String(b.dataset.view===view));for(const b of document.querySelectorAll('#alcancePeriodo button'))b.setAttribute('aria-pressed',String(b.dataset.period===period));}
    for(const [id,attr,assign] of [['alcanceVisao','view',v=>view=v],['alcancePeriodo','period',v=>period=v]])$(id).onclick=e=>{const b=e.target.closest('button');if(!b)return;assign(b.dataset[attr]);syncFlags();render();};
    ui.table.onclick=e=>{const b=e.target.closest('[data-sort]');if(b){ascending=sortKey===b.dataset.sort?!ascending:true;sortKey=b.dataset.sort;render();}};
    $('alcanceFx').onclick=()=>$('alcanceFormula').showModal();
    let productionUpdated=null;
    for(const button of document.querySelectorAll('.ffo-view-switch button'))button.onclick=()=>{
      const next=button.dataset.ffoView==='alcance';if(next===active)return;
      active=next;document.body.dataset.ffoView=active?'alcance':'producao';
      for(const b of document.querySelectorAll('.ffo-view-switch button'))b.setAttribute('aria-pressed',String((b.dataset.ffoView==='alcance')===active));
      productionCard.hidden=active;reachCard.hidden=!active;
      for(const el of document.querySelectorAll('.ffo-production-filter'))el.hidden=active;
      for(const el of document.querySelectorAll('.ffo-reach-filter'))el.hidden=!active;
      window.DiarioGraficos?.close();
      if(active){productionUpdated=$('ffoUpdated').textContent;document.querySelector('.ffo-sub-dialog[open]')?.close();load();}
      else{++sequence;controller?.abort();if(productionUpdated!==null)$('ffoUpdated').textContent=productionUpdated;}
    };
})();
