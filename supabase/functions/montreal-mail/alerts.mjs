import { operationalAlerts, DEALER } from './operations.mjs';
import { buildMessage } from './messages.mjs';
import { dispatchOnce } from './queue.mjs';
const allowsEmail=v=>v==='email'||v==='both';
export function planAlerts(rows,targets,now) {
 const records=rows.map(r=>({...r.data,id:r.document_id}));
 const source=new Map(records.map(v=>[v.id,v]));
 const any={dealershipId:DEALER,active:true,ops:{lateDelivery:'both',inactivePreparation:'both'}};
 const alerts=operationalAlerts(records,any,now);
 return targets.flatMap(target=>alerts.filter(a=>a.kind==='delivery'?allowsEmail(target.lateDelivery):allowsEmail(target.inactivePreparation)).map(a=>{
  const v=source.get(a.id);
  const revision=a.kind==='delivery'?v.delivery.date+'T'+v.delivery.time:v.preparationActivityAt||v.updatedAt||v.createdAt;
  return {target, alert:a, revision};
 }));
}
export async function sendAlerts(deps,rows,targets,now,max=50) {
 const plan=planAlerts(rows,targets,now), results=[];
 for(const {target,alert,revision} of plan) {
  if(results.filter(r=>r.status!=='already_claimed').length>=max)break;
  const buf=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([target.uid,alert.kind,alert.id,revision]))));
  const key='alert/'+Array.from(buf,b=>b.toString(16).padStart(2,'0')).join('');
  if(deps.targetStillEnabled&&!await deps.targetStillEnabled(target.uid,alert.kind,target.email))continue;
  results.push(await dispatchOnce({...deps,key,recipient:target.uid,category:alert.kind,build:()=>buildMessage(alert.kind,target.email,{alerts:[alert]})}));
 }
 return results;
}
