/* Indicadores do FFO. Percentuais consolidados a partir das bases. */
(function(root){
 'use strict';
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 const numeric=v=>v===null||v===undefined||String(v).trim()===''?null:(Number.isFinite(Number(v))?Number(v):null);
 function fromSnapshots(snapshots){
  const days={},seen=new Set();
  for(const snapshot of snapshots){
   const source=snapshot.plano_diario;
   if(source?.contrato!=='ffo-plano-diario-v1'||source.status!=='disponivel')continue;
   for(const row of source.linhas||[]){
    if(row.tipo!=='produto')continue;
    const id=[row.data_referencia,row.carga_id,row.linha_origem].join('|');
    if(seen.has(id))continue;seen.add(id);
    (days[row.data_referencia]??=[]).push({code:row.produto_codigo,plan:numeric(row.plano_ate),actual:numeric(row.producao_ate)});
   }
  }
  return days;
 }
 function total(rows,day){
  const values=rows.filter(r=>!r.totalRow).map(r=>r.daily[day]).filter(valid);
  return values.length?values.reduce((a,b)=>a+b,0):null;
 }
 function calculate(model,days,planByDay={},options={}){
  const tolerance=options.tolerance??.05;
  if(!valid(tolerance)||tolerance<0)throw new RangeError('Tolerância inválida');
  let produced=0,material=0,inside=0,planned=0,productionDays=0,materialDays=0,planDays=0,missingProducts=0;
  for(const day of days){
   const p=total(model.industry,day),m=total(model.raw,day);
   if(p!==null){produced+=p;productionDays++;}
   if(m!==null){material+=m;materialDays++;}
   const rows=planByDay[day];
   if(!Array.isArray(rows)||!rows.length)continue;
   let dailyPlanned=0;
   for(const row of rows){
    if(!valid(row.plan)||row.plan<=0)continue;
    if(!valid(row.actual)){missingProducts++;continue;}
    dailyPlanned++;planned++;
    // Inclui os limites de 95% e 105%; tolerância apenas para ponto flutuante.
    if(Math.abs(row.actual-row.plan)<=row.plan*tolerance+1e-9)inside++;
   }
   if(dailyPlanned)planDays++;
  }
  return {
   yieldPercent:productionDays&&materialDays&&material>0?produced/material*100:null,
   adherencePercent:planned>0?inside/planned*100:null,
   inside,planned,produced:productionDays?produced:null,material:materialDays?material:null,
   productionDays,materialDays,planDays,missingProducts,selectedDays:days.length
  };
 }
 const api={calculate,fromSnapshots};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FfoIndicators=api;
})(typeof window==='undefined'?globalThis:window);
