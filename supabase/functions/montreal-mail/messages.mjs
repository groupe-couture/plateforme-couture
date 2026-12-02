export const SITE='https://groupe-couture.github.io/plateforme-couture/?concession=montreal-mitsubishi';
export const SUBJECTS=Object.freeze({
 communication:'Montréal Mitsubishi | Communication',
 preparation:'Montréal Mitsubishi | Préparation VO',
 delivery:'Montréal Mitsubishi | Livraison',
 invitation:'Montréal Mitsubishi | Invitation'
});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function invitationDestination(hash) {
 if(typeof hash!=='string'||!/^[a-zA-Z0-9_-]{32,128}$/.test(hash))throw Error('invalid_token');
 const url=new URL(SITE);url.hash=new URLSearchParams({mtl_invite:hash}).toString();return url.href;
}

const paragraph=s=>'<p style="margin:0 0 16px;line-height:1.6;">'+esc(s).replace(/\r?\n/g,'<br>')+'</p>';
function layout(title,content,url,label){
 return '<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f5f6f7;font-family:Arial,sans-serif;color:#263746;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e3e7ea;border-radius:10px;"><tr><td style="padding:30px 26px;"><p style="margin:0 0 18px;font-size:13px;font-weight:bold;letter-spacing:1px;color:#17445f;">MONTRÉAL MITSUBISHI</p><h1 style="font-size:24px;line-height:1.3;color:#17445f;margin:0 0 20px;">'+esc(title)+'</h1>'+content+'<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;"><tr><td style="background:#075b96;border-radius:6px;"><a data-no-track="true" rel="noreferrer noopener" href="'+esc(url)+'" style="display:inline-block;padding:14px 22px;color:#fff;font-size:14px;font-weight:bold;text-decoration:none;">'+esc(label)+'</a></td></tr></table><p style="font-size:13px;color:#777;line-height:1.5;margin:0 0 16px;">Si vous n’êtes pas concerné par ce courriel, vous pouvez l’ignorer.</p><p style="margin:0;padding-top:16px;border-top:1px solid #e3e7ea;line-height:1.5;"><strong>Groupe Couture</strong><br>Montréal Mitsubishi<br><span style="font-size:12px;color:#777;">Plateforme de préparation et de livraison</span></p></td></tr></table></td></tr></table></body></html>';
}
export function buildMessage(category,to,{body='',alerts=[],activation}={}) {
 if(!Object.hasOwn(SUBJECTS,category))throw Error('invalid_category');
 if(category==='communication' && (typeof body!=='string'||!body.trim()||body.length>3000))throw Error('invalid_body');
 let text,html,subject=SUBJECTS[category];
 const signature='\n\nGroupe Couture – Montréal Mitsubishi';
 if(category==='communication'){
  text=body.trim()+'\n\nOuvrir la plateforme : '+SITE+signature;
  html=layout('Communication interne',paragraph(body.trim()),SITE,'OUVRIR LA PLATEFORME');
 }else if(category==='invitation'){
  const lead=activation?'Vous êtes invité à créer votre accès à la plateforme de Montréal Mitsubishi. Cliquez sur le bouton ci-dessous, puis sur « Activer mon accès Montréal Mitsubishi » pour choisir votre mot de passe.':'Votre accès à Montréal Mitsubishi est prêt. Connectez-vous avec votre compte Groupe actuel. Votre mot de passe ne change pas.';
  const url=activation?invitationDestination(activation):SITE;
  text='Bienvenue chez Montréal Mitsubishi !\n\n'+lead+'\n\n'+url+signature;
  html=layout('Bienvenue chez Montréal Mitsubishi !',paragraph(lead),url,activation?'ACTIVER MON COMPTE':'ACCÉDER À MON COMPTE');
 }else{
  if(!Array.isArray(alerts)||!alerts.length)throw Error('no_alerts');
  const lead=category==='delivery'?'Livraison en retard':'Préparation VO sans activité depuis au moins 10 jours';
  const lines=alerts.slice(0,40).map(a=>'- '+String(a.stock||'Dossier sans numéro').replace(/[\r\n]/g,' ').slice(0,50)+' · '+String(a.detail||'').slice(0,60));
  subject='Montréal Mitsubishi | '+(category==='delivery'?'Livraison en retard':'Préparation VO sans activité');
  text=lead+'\n\n'+lines.join('\n')+'\n\nVeuillez ouvrir la plateforme afin d’effectuer le suivi : '+SITE+signature;
  html=layout(lead,paragraph('Un suivi est requis pour les dossiers suivants :')+'<ul style="padding-left:20px;line-height:1.6;">'+lines.map(l=>'<li>'+esc(l.slice(2))+'</li>').join('')+'</ul>',SITE,'OUVRIR LA PLATEFORME');
 }
 return {to,subject,text,html};
}
