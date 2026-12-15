/* Indicadores do FFO. Percentuais consolidados a partir das bases. */
(function(root){
 'use strict';
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 const numeric=v=>v===null||v===undefined||String(v).trim()===''?null:(Number.isFinite(Number(v))?Number(v):null);
 const code=v=>/^\d+$/.test(String(v??''))?String(Number(v)):String(v??'');
 const products=[{code:'377',label:'Farinha de Vísceras',materials:['127']},{code:'378',label:'Farinha Pena/Sangue',materials:['124','206']},{code:'379',label:'Óleo de Vísceras',materials:['127']}];
 function displayName(value){let position=0;const small=new Set(['a','o','as','os','de','da','do','das','dos','e','em','no','na','nos','nas','ao','aos','à','às','por','para','com']);return String(value??'').toLocaleLowerCase('pt-BR').replace(/\p{L}[\p{L}\p{M}]*/gu,word=>{const first=position++===0;if(['kg','ton','un','ffo'].includes(word))return word.toUpperCase();return !first&&small.has(word)?word:word[0].toLocaleUpperCase('pt-BR')+word.slice(1);});}
 function fromSnapshots(snapshots){
  const days={},seen=new Map();
  for(const snapshot of snapshots){
   const source=snapshot.plano_diario;
   if(source?.contrato!=='ffo-plano-diario-v1'||source.status!=='disponivel')continue;
   for(const row of source.linhas||[]){
    if(row.tipo!=='produto')continue;
    const date=String(row.data_referencia).slice(0,10),product=code(row.produto_codigo);
    if(!products.some(p=>p.code===product))continue;
    const id=date+'|'+product,rank=String(row.importado_em||'')+'|'+String(row.carga_id||0).padStart(15,'0');
    if(seen.has(id)&&seen.get(id).rank>rank)continue;
    seen.set(id,{date,rank,row:{code:product,plan:numeric(row.plano_ate),actual:numeric(row.producao_ate)}});
   }
  }
  for(const {date,row} of seen.values())(days[date]??=[]).push(row);
  return days;
 }
 function sumCodes(rows,codes,days){const values=rows.filter(r=>codes.includes(code(r.code))).flatMap(r=>days.map(d=>r.daily[d])).filter(valid);return values.length?values.reduce((a,b)=>a+b,0):null;}
 function yields(model,days){
  const visceraCodes=[...new Set(model.raw.filter(r=>!r.totalRow&&r.code!=null&&String(r.code)!=='').map(r=>code(r.code)).filter(c=>!['124','206'].includes(c)))];
  const perProduct=products.map(p=>{const materials=p.code==='378'?p.materials:visceraCodes,produced=sumCodes(model.industry,[p.code],days),material=sumCodes(model.raw,materials,days);return {...p,materials,produced,material,percent:valid(produced)&&valid(material)&&material>0?produced/material*100:null};});
  const get=c=>perProduct.find(p=>p.code===c).percent,viscera=valid(get('377'))&&valid(get('379'))?(get('377')+get('379'))/2:null;
  return {perProduct,viscera,featherBlood:get('378'),percent:valid(viscera)&&valid(get('378'))?(viscera+get('378'))/2:null};
 }
 function adherenceByProduct(days,planByDay){return products.map(p=>{const details=days.map(day=>{const row=(planByDay[day]||[]).find(r=>code(r.code)===p.code),eligible=valid(row?.plan)&&row.plan>0&&valid(row.actual);return {date:day,code:p.code,label:p.label,plan:row?.plan??null,actual:row?.actual??null,eligible,inside:eligible?Math.abs(row.actual-row.plan)<=row.plan*.05+1e-9:null,deviation:eligible?(row.actual-row.plan)/row.plan*100:null};}),validRows=details.filter(r=>r.eligible),inside=validRows.filter(r=>r.inside).length;return {...p,details,inside,planned:validRows.length,expected:days.length,percent:validRows.length?inside/validRows.length*100:null};});}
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
   yieldPercent:yields(model,days).percent,
   adherencePercent:planned>0?inside/planned*100:null,
   inside,planned,produced:productionDays?produced:null,material:materialDays?material:null,
   productionDays,materialDays,planDays,missingProducts,selectedDays:days.length
  };
 }
 // Escala visual do Cirúrgico: referência 85%, desvio relativo de 1% e 3%.
 function adherenceBand(percent){if(!valid(percent))return '';const adverse=(85-percent)/85*100;return adverse<=1e-9?'ffo-good':adverse<=1+1e-9?'ffo-warning':adverse<3-1e-9?'ffo-orange':'ffo-bad';}
 const api={calculate,fromSnapshots,yields,adherenceByProduct,products,adherenceBand,displayName};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FfoIndicators=api;
})(typeof window==='undefined'?globalThis:window);
