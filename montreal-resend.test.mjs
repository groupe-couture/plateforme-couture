import assert from 'node:assert/strict';
import test from 'node:test';
import {makeRoute} from './supabase/functions/montreal-mail/route.mjs';
import {inviteMontreal,invitationResult} from './montreal-mail-ui.1.21.24.mjs';
const uid=crypto.randomUUID(),employeeId='employee-test',email='demo@example.invalid';
const pending={uid,linkedUid:uid,email,confirmed:false,canResend:true,membershipActive:true};
const body={kind:'resend',employeeId,requestId:crypto.randomUUID()};
async function run({row=pending,request=body,overrides={}}={}){
 const sent=[],keys=[],finished=[],writes=[];
 const handler=makeRoute({
  actor:async()=>crypto.randomUUID(), roster:async()=>row,
  claim:async k=>{keys.push(k);return true;},finish:async(k,status)=>finished.push(status),
  mint:async()=>({uid,hash:'a'.repeat(64)}),link:async()=>{writes.push('link');return true;},
  send:async mail=>{sent.push(mail);return {status:'accepted'};},...overrides
 });
 const r=await handler(new Request('https://example.invalid',{method:'POST',headers:{origin:'https://groupe-couture.github.io',authorization:'Bearer test'},body:JSON.stringify(request)}));
 return {status:(await r.json()).status,sent,keys,finished,writes};
}
test('renewal mints one dedicated link and leaves membership unchanged',async()=>{
 const r=await run();assert.equal(r.status,'accepted');assert.deepEqual(r.finished,['accepted']);
 assert.deepEqual(r.writes,[]);assert.equal(r.sent.length,1);assert.equal(r.sent[0].to,email);
 assert.match(r.sent[0].text,/montreal-mitsubishi#mtl_invite=/);assert.match(r.keys[0],/^invite\/[0-9a-f]{64}\/[0-9a-f-]{36}$/);
});
test('rejects changes to recipient or eligibility',async()=>{
 for(const opts of [{row:null},{row:{...pending,confirmed:true}},{row:{...pending,canResend:false}},{row:{...pending,linkedUid:'wrong'}},{row:{...pending,membershipActive:false}},{request:{...body,email}},{request:{kind:'invitation',employeeId}},{overrides:{actor:async()=>null}},{overrides:{mint:async()=>({uid:'wrong',hash:'a'.repeat(64)})}},{overrides:{claim:async()=>false}}]){
  const r=await run(opts);assert.notEqual(r.status,'accepted');assert.deepEqual(r.sent,[]);assert.deepEqual(r.writes,[]);
 }
});
test('first invitation still links a new account',async()=>{
 const r=await run({row:{email,confirmed:false},request:{kind:'invitation',employeeId}});
 assert.equal(r.status,'accepted');assert.deepEqual(r.writes,['link']);assert.match(r.keys[0],/^invite\/[0-9a-f]{64}$/);
});
test('no false positive when transport is uncertain or recording fails',async()=>{
 for(const overrides of [{send:async()=>{throw Error()}},{finish:async()=>{throw Error()}}])assert.equal((await run({overrides})).status,'uncertain');
});
test('UI preserves explicit refusals and unknown outcomes',async()=>{
 const status=await inviteMontreal(async(_,opts)=>{assert.equal(opts.body.kind,'resend');return {error:{context:Response.json({status:'recipient_not_available'})}};},employeeId,true);
 assert.match(invitationResult(status),/Aucun envoi/);
 assert.match(invitationResult(await inviteMontreal(async()=>{throw Error()},employeeId)),/non confirmé/);
});

import {readFileSync} from 'node:fs';
test('production row handler confirms, sends and displays the result',async()=>{
 const source=readFileSync(new URL('./app.js',import.meta.url),'utf8');
 const start=source.indexOf("document.querySelectorAll('[data-employee-invite]')");
 const end=source.indexOf("document.querySelectorAll('[data-user]')",start);
 const button={dataset:{employeeInvite:employeeId,resend:'true'}}, events=[];
 const params={document:{querySelectorAll:()=>[button]},employees:[{id:employeeId,email,department:'direction',uid}],validEmail:()=>true,canManageAccess:()=>true,profile:{},DEPARTMENTS:{direction:'Direction'},selectedDealership:'montreal-mitsubishi',DEALER:'montreal-mitsubishi',invitationFeedback:new Map(),accessAudit:{},confirmMontrealInvitation:async()=>true,reportInvitation:(_,s)=>events.push(s),inviteMontreal,sdk:{client:{functions:{invoke:async(_,opts)=>({data:{status:opts.body.kind==='resend'?'accepted':'failed'}})}}}};
 Function(...Object.keys(params),source.slice(start,end))(...Object.values(params));
 await button.onclick();assert.deepEqual(events,['sending','accepted']);assert.equal(button.disabled,false);
});
