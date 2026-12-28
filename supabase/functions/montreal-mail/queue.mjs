export async function dispatchOnce({claim,finish,send,build,key,actor=null,recipient=null,category}) {
 if(!await claim(key,actor,recipient,category))return {status:'already_claimed'};
 let result;
 try {
  const mail=await build();
  result=mail?.status ? mail : await send(mail);
 } catch {
  result={status:'uncertain',reason:'execution_unconfirmed'};
 }
 const normalized=['accepted','failed','uncertain'].includes(result?.status)?result:{status:'uncertain',reason:'execution_unconfirmed'};
 try {await finish(key,normalized.status);}
 catch {return {status:'uncertain',reason:'record_unconfirmed'};}
 return normalized;
}
