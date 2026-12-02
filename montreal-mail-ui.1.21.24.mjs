const messages = {
 accepted:'Courriel accepté par le service d’envoi.',
 failed:'Le courriel n’a pas été envoyé. Vérifiez le compte et contactez le responsable avant de recommencer.',
 uncertain:'Résultat incertain. Vérifiez la réception avant tout nouvel envoi.',
 already_claimed:'Cette demande est déjà traitée ou bloquée. Vérifiez la réception avant de recommencer.'
};
const safeEmail=s=>typeof s==='string'&&/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(s);
export function mountMontrealMail({area,users,employees,invoke,demo=false,confirmAction=msg=>window.confirm(msg)}) {
 area.hidden=false;
 const comm=area.querySelector('[data-mail=communication]'), invite=area.querySelector('[data-mail=invitation]');
 function load(form,rows,uid) {
  const select=form.elements.recipient;
  select.replaceChildren(new Option('Choisir un destinataire…',''),...rows.map(u=>new Option((u.name||u.email)+' · '+u.email+(uid==='id'?' · '+(u.accessRole==='dg'?'Directeur général':'Employé'):''),u[uid])));
  form.querySelector('button[type=submit]').disabled=!rows.length;
  form.querySelector('[role=status]').textContent='';
 }
 load(comm,users.filter(u=>u.uid&&safeEmail(u.email)),'uid');
 load(invite,employees.filter(e=>e.id&&safeEmail(e.email)),'id');
 for(const form of [comm,invite]){
  form.reset();
  form.onsubmit=async event=>{
   event.preventDefault();const kind=form.dataset.mail,select=form.elements.recipient;
   const label=select.selectedOptions[0]?.textContent;
   const selected=select.value,body=form.elements.body?.value.trim();
   if(!selected||(kind==='communication'&&!body))return;
   if(!confirmAction((kind==='communication'?'Envoyer cette communication à ':'Envoyer l’invitation de Montréal à : ')+label+'?'))return;
   const button=form.querySelector('button[type=submit]'),status=form.querySelector('[role=status]');
   button.disabled=true;status.textContent='Envoi en cours…';
   try{
    if(demo){status.textContent='Simulation seulement. Aucun courriel envoyé.';return;}
    const request=kind==='communication'?{kind,recipientUid:selected,message:body,requestId:crypto.randomUUID()}:{kind,employeeId:selected};
    const {data,error}=await invoke('montreal-mail',{body:request});
    if(error)throw error;
    status.textContent=messages[data?.status]||messages.uncertain;
    if(data?.status==='accepted')form.reset();
    if(['uncertain','already_claimed'].includes(data?.status)||!messages[data?.status])return;
    button.disabled=false;
   }catch {status.textContent=messages.uncertain;return;}
   finally {if(demo)button.disabled=false;}
  };
 }
}
export function readMontrealInvite(href) {
 const url=new URL(href);
 if(url.searchParams.get('concession')!=='montreal-mitsubishi')return null;
 const token=new URLSearchParams(url.hash.slice(1)).get('mtl_invite');
 return token&&/^[a-zA-Z0-9_-]{32,128}$/.test(token)?token:null;
}
export function mountMontrealInvite({href,button,status,client,showPassword,clean}) {
 const token=readMontrealInvite(href);
 if(!token)return false;
 button.hidden=false;
 button.onclick=async()=>{
  button.disabled=true;
  try{
   const session=await client.auth.getSession();
   if(session.error)throw Error('session');
   if(session.data?.session){status.textContent='Ouvrez ce lien dans une fenêtre privée pour ne pas remplacer votre session actuelle.';button.disabled=false;return;}
   const {data,error}=await client.auth.verifyOtp({type:'invite',token_hash:token});
   if(error||!data?.session){status.textContent='Invitation invalide ou expirée. Communiquez avec le responsable de Montréal Mitsubishi.';return;}
   clean();button.hidden=true;status.textContent='';showPassword(data.session);
  }catch{status.textContent='Connexion non confirmée. Vérifiez votre accès avant de réessayer.';}
 };
 return true;
}
