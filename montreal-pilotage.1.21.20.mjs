// Montréal: financial averages stay tied to their source and denominator.
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>finite(v)?new Intl.NumberFormat('fr-CA',{maximumFractionDigits:0}).format(v)+' $':'—';
const fmt=(v,k)=>finite(v)?(['vehicleAverage','financeAverage','revenue','profit'].includes(k)?money(v):new Intl.NumberFormat('fr-CA',{maximumFractionDigits:1}).format(v)):'—';
export function montrealSalesAverages({records=[],submissions=[],section,month,asOf,dealershipId='montreal-mitsubishi'}){
 const history=records.filter(r=>r.dealership_id===dealershipId&&r.section===section&&r.as_of?.startsWith(month)&&r.as_of<=asOf&&r.data?.hasActual!==false&&finite(r.data?.values?.units));
 const hist=history.filter(r=>r.kind==='monthly_final').sort((a,b)=>a.as_of.localeCompare(b.as_of)).at(-1)||history.filter(r=>r.kind==='month_to_date').sort((a,b)=>a.as_of.localeCompare(b.as_of)).at(-1);
 const latest=new Map();
 for(const s of submissions.filter(s=>s.dealership_id===dealershipId&&s.snapshot?.endDate?.startsWith(month)&&s.snapshot.endDate<=asOf&&s.snapshot.sections?.[section])){
  const key=s.period_id||s.snapshot.kind+'|'+s.snapshot.endDate,old=latest.get(key);
  if(!old||s.sequence>old.sequence||(s.sequence===old.sequence&&s.submitted_at>old.submitted_at))latest.set(key,s);
 }
 const final=[...latest.values()].filter(s=>s.snapshot.kind==='monthly_final').sort((a,b)=>a.snapshot.endDate.localeCompare(b.snapshot.endDate)).at(-1);
 const weeks=[...latest.values()].filter(s=>s.snapshot.kind==='weekly');
 if(final||weeks.length){
  const rows=(final?[final]:weeks).map(s=>s.snapshot.sections[section].data?.values||{});
  const avg=k=>{if(!rows.every(v=>finite(v.retailUnits)&&v.retailUnits>=0&&(v.retailUnits===0||finite(v[k]))))return null;const n=rows.reduce((a,v)=>a+v.retailUnits,0);return n>0?rows.reduce((a,v)=>a+(v.retailUnits===0?0:v[k]),0)/n:null;};
  return {vehicleAverage:avg('retailVehicleProfit'),financeAverage:avg('financeProfit'),source:final?'Mois final soumis':'Semaines soumises'};
 }
 return {vehicleAverage:finite(hist?.data.values.vehicleAverage)?hist.data.values.vehicleAverage:null,financeAverage:finite(hist?.data.values.financeAverage)?hist.data.values.financeAverage:null,source:hist?'Téléprésence · '+hist.as_of:'Non renseigné'};
}
export function montrealAverageHtml(input){
 const a=montrealSalesAverages(input);
 return '<dl class="mtl-pilot-averages"><div><dt>Profit véhicule moyen</dt><dd>'+money(a.vehicleAverage)+'</dd></div><div><dt>F&I moyen</dt><dd>'+money(a.financeAverage)+'</dd></div></dl><small>'+esc(a.source)+'</small>';
}
const groups=[
 {label:'Ventes',kinds:[['vente','VN','Neuf'],['vente','VO','Occasion']],fields:[['units','Ventes signées'],['vehicleAverage','Profit véhicule moyen'],['financeAverage','F&I moyen'],['inventory','Inventaire'],['walk','Walk-in'],['leads','Leads Web'],['phone','Téléphone']]},
 {label:'Service',kinds:[['service','all','Service']],fields:[['hours','Heures vendues'],['revenue','Ventes MO'],['profit','Profit brut MO'],['ros','Bons fermés'],['presence','Heures présence'],['clocked','Heures pointées']]},
 {label:'Pièces',kinds:[['piece','all','Pièces']],fields:[['revenue','Ventes pièces'],['profit','Profit brut pièces'],['invoices','Factures']]}
];
export function montrealWeeklyHtml({reports=[],plans=[],month,periods=[],asOf}){
 const completed=periods.filter(p=>p.periodEnd<=asOf);
 return '<section class="mtl-pilot-weekly"><h2>Suivi hebdomadaire par département</h2><p class="pilotage-rule">Saisies KPI locales · ventes signées distinctes des livraisons. Les données absentes restent non renseignées.</p>'+groups.map(g=>'<article class="pilotage-card mtl-weekly-card"><h3>'+g.label+'</h3><div class="pilotage-table-wrap"><table><thead><tr><th>Indicateur</th><th>Objectif mensuel</th>'+completed.map(p=>'<th>'+esc(p.periodStart.slice(5)+' → '+p.periodEnd.slice(5))+'</th>').join('')+'</tr></thead><tbody>'+g.kinds.map(([d,k,label])=>{
 const plan=plans.find(p=>p.department===d&&p.kind===k&&p.month===month);
 return '<tr class="mtl-weekly-section"><th colspan="'+(2+completed.length)+'">'+label+'</th></tr>'+g.fields.map(([key,name])=>'<tr><td>'+esc(name)+'</td><td>'+fmt(plan?.values?.[key],key)+'</td>'+completed.map(p=>{const r=reports.find(r=>r.department===d&&r.kind===k&&r.month===month&&r.periodEnd===p.periodEnd&&r.submitted===true);return '<td>'+fmt(r?.values?.[key],key)+'</td>';}).join('')+'</tr>').join('');
 }).join('')+'</tbody></table></div>'+(!completed.length?'<p>Aucune période terminée pour ce mois.</p>':'')+'</article>').join('')+'</section>';
}
