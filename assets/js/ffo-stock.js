/* Estoque permanece independente da produção e da alocação de matéria-prima. */
(function(root){
 'use strict';
 const number=v=>typeof v==='number'&&Number.isFinite(v);
 function build(snapshots,cutoff){
  const rows=new Map();let available=false,unavailable=false;
  for(const snapshot of snapshots){
   const stock=snapshot.estoque;
   if(stock?.contrato!=='ffo-estoque-v1'||stock.status==='indisponivel'){unavailable=true;continue;}
   available=true;
   for(const line of stock.linhas||[]){
    if(Number(line.codigo)===500)continue;
    const code=String(line.codigo),row=rows.get(code)||{code,label:line.descricao,unit:'KG',daily:{},sourceDates:{}};
    row.label=line.descricao;
    for(const [day,value] of Object.entries(line.valores||{})){
     if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||cutoff&&day>cutoff)continue;
     row.daily[day]=number(value?.final)?value.final:null;row.sourceDates[day]=value?.data_movimento||null;
    }
    rows.set(code,row);
   }
  }
  return {rows:[...rows.values()].sort((a,b)=>Number(a.code)-Number(b.code)),status:unavailable?'indisponivel':available?'disponivel':'sem_dados'};
 }
 // Não retrocede ao último dia preenchido: desconhecido no último dia continua desconhecido.
 const closing=(row,days)=>{const value=row.daily[days.at(-1)];return number(value)?value:null;};
 const api={build,closing};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FfoStock=api;
})(typeof window==='undefined'?globalThis:window);
