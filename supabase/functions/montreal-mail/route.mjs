import {SITE,buildMessage} from './messages.mjs';
import {dispatchOnce} from './queue.mjs';
import {sendAlerts} from './alerts.mjs';
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const email=/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/;
const official=new URL(SITE).origin;
const headers={'Access-Control-Allow-Origin':official,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
function out(status,result){return Response.json({status:result},{status,headers});}
async function smallJson(request) {
 const reader=request.body?.getReader();if(!reader)throw Error('no_body');
 let len=0,data='';const dec=new TextDecoder();
 try {for(;;){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>16000){await reader.cancel();throw Error('oversize');}data+=dec.decode(value,{stream:true});}}
 finally{reader.releaseLock();}
 return JSON.parse(data+dec.decode());
}
async function inviteMail(deps,actor,body,employee) {
 let uid=employee.uid, hash;
 if(!employee.confirmed){
  const minted=await deps.mint(employee);
  if(!minted?.uid||typeof minted?.hash!=='string')return {status:'failed',reason:'invite_unavailable'};
  uid=minted.uid;hash=minted.hash;
 }
 if(!uid||!await deps.link(actor,body.employeeId,uid))return {status:'failed',reason:'membership_unavailable'};
 return buildMessage('invitation',employee.email,{activation:hash});
}
async function resendMail(deps,actor,body,employee) {
 // Do not run the first-invitation membership or preference writes on a resend.
 const current=await deps.roster(actor,body.employeeId);
 if(!current?.canResend||current.uid!==employee.uid||current.email!==employee.email)return {status:'failed'};
 const minted=await deps.mint(current);
 if(minted?.uid!==current.uid||!minted?.hash)return {status:'failed'};
 return buildMessage('invitation',current.email,{activation:minted.hash});
}
export function makeRoute(deps) {
 return async request=>{
  const origin=request.headers.get('origin');
  if(request.method==='OPTIONS')return new Response(null,{status:origin===official?204:403,headers});
  if(request.method!=='POST')return out(405,'method');
  try{
   const job=request.headers.get('x-montreal-job');
   if(job!==null){
    if(!/^[0-9a-f]{64}$/.test(job)||!await deps.jobAllowed(job))return out(401,'unauthorized');
    if(!deps.send)return out(503,'transport_unavailable');
    let command;try{command=await smallJson(request);}catch{return out(400,'invalid_payload');}
    const targets=await deps.targets();
    if(command?.dryRun===true)return Response.json({status:'dry_run',eligibleRecipients:targets.length},{headers});
    if(!targets.length)return out(200,'no_eligible_recipients');
    const rows=await deps.vehicles();
    const results=await sendAlerts(deps,rows,targets,Date.now(),8);
    const counts={};for(const r of results)counts[r.status]=(counts[r.status]||0)+1;
    return Response.json({status:'processed',counts},{headers});
   }
   if(origin!==official)return out(403,'origin');
   const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
   if(!token)return out(401,'unauthorized');
   const actor=await deps.actor(token);
   if(!actor)return out(401,'unauthorized');
   if(!deps.send)return out(503,'transport_unavailable');
   let body;try{body=await smallJson(request);}catch{return out(400,'invalid_payload');}
   if(!body||typeof body!=='object'||Array.isArray(body))return out(400,'invalid_payload');
   if(body.kind==='communication'){
    if(!id.test(body.recipientUid??'')||!id.test(body.requestId??'')||typeof body.message!=='string'||body.message.length>3000||!body.message.trim())return out(400,'invalid_payload');
    const recipient=await deps.recipient(actor,body.recipientUid);
    if(!recipient?.email)return out(403,'recipient_not_available');
    const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([actor,recipient.uid,body.message.trim(),new Date().toISOString().slice(0,10)]))));
    const key='comm/'+Array.from(h,b=>b.toString(16).padStart(2,'0')).join('');
    const r=await dispatchOnce({...deps,key,actor,recipient:recipient.uid,category:'communication',build:()=>buildMessage('communication',recipient.email,{body:body.message})});
    return out(200,r.status);
   }
   if(body.kind==='invitation'||body.kind==='resend'){
    const resend=body.kind==='resend';
    if(resend&&(!id.test(body.requestId??'')||Object.keys(body).some(k=>!['kind','employeeId','requestId'].includes(k))))return out(400,'invalid_payload');
    if(typeof body.employeeId!=='string'||!/^[a-zA-Z0-9_-]{1,150}$/.test(body.employeeId))return out(400,'invalid_payload');
    const employee=await deps.roster(actor,body.employeeId);
    if(!employee?.email||!email.test(employee.email)||employee.email.length>254||employee.membershipActive===false)return out(403,'recipient_not_available');
    if(resend){
     if(employee.canResend!==true||!employee.uid||employee.linkedUid!==employee.uid||employee.membershipActive!==true||employee.confirmed!==false)return out(409,'not_pending');
    }else if(employee.linkedUid)return out(409,'already_linked');
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([body.employeeId,employee.email]))));
    const key='invite/'+Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')+(resend?'/'+body.requestId.toLowerCase():'');
    const r=await dispatchOnce({...deps,key,actor,recipient:employee.uid,category:'invitation',build:()=>(resend?resendMail:inviteMail)(deps,actor,body,employee)});
    return out(200,r.status);
   }
   return out(400,'invalid_payload');
  }catch{return out(503,'unconfirmed');}
 };
}
