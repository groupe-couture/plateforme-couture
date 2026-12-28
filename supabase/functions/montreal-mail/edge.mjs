import {createClient} from 'npm:@supabase/supabase-js@2.119.2';
import nodemailer from 'npm:nodemailer@10.6.2';
import {makeMontrealTransport} from './transport.mjs';
import {makeRoute} from './route.mjs';
import {SITE} from './messages.mjs';
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const url=Deno.env.get('SUPABASE_URL'), role=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const admin=createClient(url,role,opts);
async function rpc(name,args={}){const {data,error}=await admin.rpc(name,args);if(error)throw Error('database');return data;}
const targets=()=>rpc('gc_mtl_mail_alert_targets');
Deno.serve(makeRoute({
 send:makeMontrealTransport({createTransport:nodemailer.createTransport,password:Deno.env.get('MONTREAL_SMTP_PASSWORD')}),
 actor:async token=>{const {data,error}=await admin.auth.getUser(token);return error?null:data.user?.id;},
 jobAllowed:token=>rpc('gc_mtl_mail_job_allowed',{p_token:token}),
 targets,
 targetStillEnabled:async(uid,kind,address)=>(await targets()).some(t=>t.uid===uid&&t.email===address&&['email','both'].includes(kind==='delivery'?t.lateDelivery:t.inactivePreparation)),
 vehicles:async()=>{
  const rows=[];
  for(let i=0;i<20;i++){
   const {data,error}=await admin.from('gc_documents').select('document_id,data').eq('dealership_id','montreal-mitsubishi').eq('collection_name','vehicles').order('document_id').range(i*500,i*500+499);
   if(error)throw Error('vehicles');
   rows.push(...data);if(data.length<500)return rows;
  }
  throw Error('vehicle_limit');
 },
 claim:(key,actor,recipient,category)=>rpc('gc_mtl_mail_claim',{p_key:key,p_actor:actor,p_recipient:recipient,p_category:category}),
 finish:(key,status)=>rpc('gc_mtl_mail_finish',{p_key:key,p_status:status}),
 recipient:(actor,uid)=>rpc('gc_mtl_mail_recipient',{p_actor:actor,p_uid:uid}),
 roster:(actor,employee)=>rpc('gc_mtl_mail_roster',{p_actor:actor,p_employee:employee}),
 link:(actor,employee,uid)=>rpc('gc_mtl_mail_link_member',{p_actor:actor,p_employee:employee,p_uid:uid}),
 mint:async employee=>{
  const {data,error}=await admin.auth.admin.generateLink({type:'invite',email:employee.email,options:{redirectTo:SITE,data:{name:String(employee.name||'').slice(0,100)}}});
  if(error){if(error.code==='email_exists')return null;throw Error('invite');}
  return {uid:data.user?.id,hash:data.properties?.hashed_token};
 }
}));
