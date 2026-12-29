// Optional objectives: empty means unspecified, zero is a real value.
export function objectiveValues(fields,read){
 const values={};
 for(const [key,label,type] of fields){
  const raw=String(read(key)??'').trim();
  if(raw===''){values[key]=null;continue;}
  const value=Number(raw);
  if(!Number.isFinite(value)||(type!=='money'&&value<0)||(['unit','count','stock'].includes(type)&&!Number.isInteger(value)))throw Error('Valeur invalide : '+label+'.');
  values[key]=value;
 }
 return values;
}
export const deliveryFields=[['VN','Véhicules neufs','unit'],['VO','Véhicules d’occasion','unit']];
export function changedObjectives(fields,previous,next){return fields.some(([key])=>(previous?.[key]??null)!==(next[key]??null));}
export function monthsOfYear(year){if(!/^\d{4}$/.test(year))throw Error('Année invalide.');return Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'));}

export const serviceObjectiveFields=[['revenue','Ventes ($)','money'],['profit','Profit brut ($)','money']];
export function serviceGrossMargin(revenue,profit){
 const r=String(revenue??'').trim(),p=String(profit??'').trim();
 if(!r||!p)return null;
 const sales=Number(r),gross=Number(p);
 if(!Number.isFinite(sales)||!Number.isFinite(gross)||sales<=0)return null;
 const ratio=gross/sales*100;
 return Number.isFinite(ratio)?ratio:null;
}
export function serviceMarginText(revenue,profit){
 const margin=serviceGrossMargin(revenue,profit);
 return margin===null?'':new Intl.NumberFormat('fr-CA',{maximumFractionDigits:2,minimumFractionDigits:2}).format(margin)+' %';
}

export function usesGrossMarginObjectives(dealershipId,department){
 return dealershipId==='montreal-mitsubishi'&&['service','piece'].includes(department);
}
