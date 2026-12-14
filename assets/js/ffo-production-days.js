/* Regras de exibição do Diário: mantém a origem e transfere MP só para a frente. */
(function(root){
 'use strict';
 const number=v=>typeof v==='number'&&Number.isFinite(v);
 const fullDate=(s,day)=>s.year+'-'+String(s.month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
 const period=d=>d.slice(0,7);
 function previousDay(now=new Date()){
  const parts=new Intl.DateTimeFormat('en',{timeZone:'America/Sao_Paulo',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now),get=type=>Number(parts.find(p=>p.type===type).value);
  return new Date(Date.UTC(get('year'),get('month')-1,get('day')-1)).toISOString().slice(0,10);
 }
 function build(snapshots,{cutoff=null}={}){
  const available=new Set(snapshots.map(s=>s.year+'-'+String(s.month).padStart(2,'0'))),production=new Set(),industry=new Map(),raw=new Map(),pending=[],afterCutoff=[];
  function entry(map,r){const key=r.code+'|'+r.unit;if(!map.has(key))map.set(key,{code:r.code,label:r.label,unit:r.unit||'KG',daily:{},transfers:{}});return map.get(key);}
  for(const s of snapshots){for(const r of s.industry||[]){if(r.totalRow)continue;const x=entry(industry,r);for(const [day,v] of Object.entries(r.values||{})){if(number(v)){const date=fullDate(s,day);if(cutoff&&date>cutoff)continue;production.add(date);x.daily[date]=v;}}}}
  const dates=[...production].sort();
  function nextProduction(date){let lo=0,hi=dates.length;while(lo<hi){const mid=(lo+hi)>>1;if(dates[mid]<date)lo=mid+1;else hi=mid;}const target=dates[lo];if(!target)return null;
   // Não atravessa um mês cujo Diário não esteja carregado.
   const cursor=new Date(date.slice(0,7)+'-01T00:00:00Z'),end=target.slice(0,7);while(cursor.toISOString().slice(0,7)<=end){if(!available.has(cursor.toISOString().slice(0,7)))return null;cursor.setUTCMonth(cursor.getUTCMonth()+1);}return target;
  }
  for(const s of snapshots){for(const r of s.raw||[]){if(r.totalRow)continue;const x=entry(raw,r);for(const [day,v] of Object.entries(r.values||{})){if(!number(v))continue;const date=fullDate(s,day);if(cutoff&&date>cutoff){afterCutoff.push({code:r.code,date,qty:v});continue;}const target=nextProduction(date);
   if(!target){pending.push({code:r.code,label:r.label,date,qty:v});continue;}
   x.daily[target]=(x.daily[target]??0)+v;if(target!==date){(x.transfers[target]??=[]).push({date,qty:v});}
  }}}
  return {dates,industry:[...industry.values()],raw:[...raw.values()],pending,afterCutoff};
 }
 const api={build,previousDay};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FfoProductionDays=api;
})(typeof window==='undefined'?globalThis:window);
