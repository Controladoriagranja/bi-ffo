/* Indicadores do FFO. Percentuais consolidados a partir das bases. */
(function(root){
 'use strict';
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 function total(rows,day){
  const values=rows.filter(r=>!r.totalRow).map(r=>r.daily[day]).filter(valid);
  return values.length?values.reduce((a,b)=>a+b,0):null;
 }
 function calculate(model,days,planByDay={}){
  let produced=0,material=0,inside=0,planned=0;
  let yieldComplete=days.length>0,planComplete=days.length>0;
  for(const day of days){
   const p=total(model.industry,day),m=total(model.raw,day);
   if(p===null||m===null||m<=0)yieldComplete=false;
   else {produced+=p;material+=m;}
   const rows=planByDay[day];
   if(rows&&!Array.isArray(rows)){
    if(rows.complete!==true||!Number.isInteger(rows.inside)||!Number.isInteger(rows.total)||rows.total<=0||rows.inside<0||rows.inside>rows.total){planComplete=false;continue;}
    inside+=rows.inside;planned+=rows.total;continue;
   }
   if(!Array.isArray(rows)||!rows.length){planComplete=false;continue;}
   let dailyPlanned=0;
   for(const row of rows){
    if(!valid(row.plan)||row.plan<=0)continue;
    dailyPlanned++;planned++;
    if(!valid(row.actual)){planComplete=false;continue;}
    // Inclui os limites de 95% e 105%; tolerância apenas para ponto flutuante.
    if(Math.abs(row.actual-row.plan)<=row.plan*.05+1e-9)inside++;
   }
   if(!dailyPlanned)planComplete=false;
  }
  return {
   yieldPercent:yieldComplete&&material>0?produced/material*100:null,
   adherencePercent:planComplete&&planned>0?inside/planned*100:null,
   inside,planned,produced:yieldComplete?produced:null,material:yieldComplete?material:null
  };
 }
 const api={calculate};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FfoIndicators=api;
})(typeof window==='undefined'?globalThis:window);
