// Read-only status: a login timestamp is for the shared Groupe account, not online presence.
export function accessState(row,linked=false){
 if(!row)return {label:linked?'Statut à vérifier':'À créer',detail:'',last:null};
 const sent=row.mailStatus==='accepted'||row.mailStatus==='recorded';
 const detail=sent?'Invitation envoyée'+(row.mailStatus==='accepted'?' · acceptée par le serveur':' · envoi enregistré')+(row.mailAt?' le '+formatAccessDate(row.mailAt):''):row.mailStatus==='failed'?'Échec de l’envoi':row.mailStatus==='uncertain'||row.mailStatus==='claimed'?'Envoi non confirmé':row.invitedAt?'Invitation générée · envoi non confirmé':'';
 let label;
 if(row.active===false||row.blocked)label='Inactif';
 else if(!row.accountExists)label=row.linked?'Compte à vérifier':'À créer';
 else if(row.confirmed&&row.passwordSet)label=row.lastSignInAt?'Connecté':'Compte activé';
 else label='En attente d’activation';
 return {label,detail,last:row.lastSignInAt||null,role:row.role};
}
export function formatAccessDate(v){const d=new Date(v);return v&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('fr-CA',{timeZone:'America/Toronto',dateStyle:'medium',timeStyle:'short'}).format(d):'—';}
export function demoAccessState(e,a){return {label:a?.active===false?'Inactif':a?.invitationStatus==='active'?'Connecté':e.uid?'En attente d’activation':'À créer',detail:'Simulation',last:null};}
