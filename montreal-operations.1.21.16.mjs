import {deliveryTimestamp} from './delivery.mjs?v=1.21.16';
import {complete,esc,STEPS} from './domain.mjs?v=1.21.14';
const preparationDateFormatter=new Intl.DateTimeFormat('fr-CA',{dateStyle:'short',timeZone:'America/Toronto'});
export const DEALER='montreal-mitsubishi';
export const activeVehicle=v=>!v?.deletedAt;
export const canDeleteVehicle=(p,v)=>p?.active===true&&[DEALER,'levis-subaru'].includes(p.dealershipId)&&p.ops?.canDelete===true&&!!v&&activeVehicle(v)&&!v.saleId&&v.delivery?.status!=='Livré'&&!v.delivery?.actualDate;
export function deletionPlan({vehicle,profile,actor,reason,now=new Date().toISOString()}){
 if(!canDeleteVehicle(profile,vehicle))throw Error('Suppression non permise pour ce dossier. Une vente liée ou livrée doit conserver son historique.');
 const why=String(reason||'').trim();
 if(why.length<3||why.length>500)throw Error('Indiquez un motif de suppression entre 3 et 500 caractères.');
 if(!actor)throw Error('Reconnectez-vous avant de supprimer le dossier.');
 return {...vehicle,deletedAt:now,deletedBy:actor,deletionReason:why,updatedBy:actor,updatedAt:now,version:(vehicle.version||0)+1,
  history:[...(vehicle.history||[]),{at:now,by:profile.name||actor,message:'Dossier supprimé : '+why}].slice(-100)};
}
const prepFields=['location','keys','blocker','notes','prepFinishedOn','workOrders','preparationArchivedAt'];
function prepShape(v){return JSON.stringify([...prepFields.map(k=>v?.[k]??''),...STEPS.map(([k])=>{const s=v?.steps?.[k]||{};return [s.status||'À faire',s.note||'',s.startedOn||'',s.finishedOn||''];})]);}
export function preparationActivity(old,next,now){
 const previous=old?.preparationActivityAt||old?.updatedAt||old?.createdAt||'';
 return !old||!previous||prepShape(old)!==prepShape(next)?now:previous;
}
export function operationalAlerts(records,profile,now=Date.now()){
 if(profile?.active!==true||![DEALER,'levis-subaru'].includes(profile.dealershipId))return [];
 const prefs=profile.ops||{};
 const showDelivery=prefs.lateDelivery==='app'||prefs.lateDelivery==='both';
 const showPreparation=prefs.inactivePreparation==='app'||prefs.inactivePreparation==='both';
 if(!showDelivery&&!showPreparation)return [];
 const alerts=[];
 for(const v of records){
  if(!activeVehicle(v)||v.archived||v.draft)continue;
  const d=v.delivery;
  if(showDelivery&&d&&['Demandée','Confirmée','Prête'].includes(d.status)){
   const due=deliveryTimestamp(d);
   if(Number.isFinite(due)&&due<now)
    alerts.push({kind:'delivery',id:v.id,text:'Livraison en retard',detail:d.date+' à '+d.time,stock:v.stock,model:v.model});
  }
  if(!showPreparation||v.type!=='VO'||v.preparationArchivedAt||d?.status==='Livré')continue;
  const last=Date.parse(v.preparationActivityAt||v.updatedAt||v.createdAt||'');
  if(Number.isFinite(last)&&now-last>=10*86400000&&(!complete({...v,delivery:null})||!!v.blocker?.trim()))
   alerts.push({kind:'preparation',id:v.id,text:'Préparation VO : 10 jours ou plus sans activité',detail:'Dernière activité : '+preparationDateFormatter.format(last),stock:v.stock,model:v.model});
 }
 return alerts;
}
export function renderOperationalAlerts(root,alerts){
 root.hidden=!alerts.length;
 root.innerHTML=alerts.length?`<strong>Alertes de suivi (${alerts.length})</strong><ul>${alerts.map(a=>`<li><button type="button" data-alert-kind="${esc(a.kind)}" data-alert-id="${esc(a.id)}">${esc(a.text)} · ${esc(a.stock)} · ${esc(a.model)}</button> <small>${esc(a.detail)}</small></li>`).join('')}</ul>`:'';
}
