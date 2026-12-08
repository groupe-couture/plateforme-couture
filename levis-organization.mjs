// Organigramme interne : les noms sont lus depuis Supabase et ne sont pas publiés sur GitHub Pages.
export async function mountLevisOrganization(root,{client,demo=false,onDirectory}={}){
 const doc=root.ownerDocument;
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const style=el('style',`
 .ls-org{color:inherit;margin:12px 0}.ls-org .org-node{border:1px solid #a8bac7;border-radius:7px;background:#eaf1f7;padding:10px 12px;min-width:160px;max-width:420px;margin:0 auto 12px;line-height:1.4}
 .ls-org .org-node strong,.ls-org .org-person strong{display:block}.ls-org .org-node small,.ls-org .org-person small{display:block}
 .ls-org .org-children{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:center;gap:14px;border-top:1px solid #a8bac7;padding-top:14px}
 .ls-org .org-branch{flex:1 1 250px;min-width:0}.ls-org .org-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:10px 0}
 .ls-org .org-section{min-width:0}.ls-org .org-heading{color:white;background:#244666;padding:9px 12px;border-radius:6px;font-size:14px;margin:0 0 8px}
 .ls-org .org-person{background:#f1f5f8;border:1px solid #c5d1dc;border-radius:6px;padding:9px 12px;margin-bottom:7px;overflow-wrap:anywhere}
 .ls-org .org-section[data-group=vo] .org-heading{background:#216056}.ls-org .org-section[data-group=fi] .org-heading{background:#614280}.ls-org .org-section[data-group=service] .org-heading{background:#925522}.ls-org .org-section[data-group=parts] .org-heading{background:#32613e}.ls-org .org-section[data-group=admin] .org-heading{background:#4d5665}.ls-org .org-section[data-group=delivery] .org-heading{background:#435d70}
 .ls-org .org-toolbar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}
 @media(max-width:750px){.ls-org .org-children{display:block}.ls-org .org-branch{margin-bottom:14px}}
 `);
 root.replaceChildren(style);
 const wrap=el('div',undefined,'ls-org');root.append(wrap);
 const toolbar=el('div',undefined,'org-toolbar'),title=el('h2','Organigramme de Lévis Subaru'),back=el('button','Consulter les utilisateurs');back.type='button';back.onclick=onDirectory;toolbar.append(title,back);wrap.append(toolbar);
 if(demo){wrap.append(el('p','Organigramme interne disponible uniquement dans une session réelle autorisée.'));return;}
 const status=el('p','Chargement de l’organigramme…');status.setAttribute('role','status');wrap.append(status);
 try{
  const {data,error}=await client.from('ls_organization').select('data').eq('id','current').maybeSingle();
  if(!root.isConnected)return;
  if(error||!data?.data?.leadership||!Array.isArray(data.data.groups))throw Error('Organigramme indisponible');
  const source=data.data,groups=new Map(source.groups.map(g=>[g.id,g]));
  function person(name,role,detail,cls){const card=el('div',undefined,cls);card.append(el('strong',name||'Poste sans titulaire indiqué'),el('small',role));if(detail)card.append(el('small',detail));return card;}
  function group(id){const g=groups.get(id);if(!g)return el('div');const node=el('section',undefined,'org-section');node.dataset.group=id;node.append(el('h3',g.title,'org-heading'));for(const p of g.people)node.append(person(...[p[0],p[1],p[2],'org-person']));if(g.note)node.append(el('small',g.note));return node;}
  function branch(n){const node=el('div',undefined,'org-branch');node.append(person(n.name,n.role,null,'org-node'));if(n.groups?.length){const grid=el('div',undefined,'org-groups');for(const id of n.groups)grid.append(group(id));node.append(grid);}if(n.children?.length){const children=el('div',undefined,'org-children');for(const c of n.children)children.append(branch(c));node.append(children);}return node;}
  status.textContent='Selon l’organigramme transmis. Les postes sans nom sont conservés tels quels.';
  wrap.append(branch(source.leadership));
 }catch(e){if(root.isConnected)status.textContent='Impossible de charger l’organigramme. Actualisez la page ou consultez les utilisateurs.';}
}
