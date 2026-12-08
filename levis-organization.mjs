// Organigramme interne : les noms sont lus depuis Supabase et ne sont pas publiés sur GitHub Pages.
export async function mountLevisOrganization(root,{client,demo=false,onDirectory}={}){
 const doc=root.ownerDocument;
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const style=el('style',`
 /* Layout scoped to the Lévis organization chart. No shared styles changed. */
 .ls-org{color:inherit;margin:12px 0;max-width:100%;container-type:inline-size;overflow-x:auto;padding-bottom:8px}
 .ls-org .org-toolbar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}
 .ls-org>.org-branch{margin-inline:auto}
 .ls-org .org-branch{display:flex;flex-direction:column;align-items:center;flex:0 0 auto;width:max-content;min-width:0}
 .ls-org .org-node,.ls-org .org-person{box-sizing:border-box;width:fit-content;min-width:0;max-width:210px;padding:7px 10px;border:1px solid #c5d1dc;border-radius:6px;margin:0;line-height:1.3;text-align:center;overflow-wrap:anywhere;background:#f1f5f8}
 .ls-org .org-node{background:#eaf1f7;border-color:#a8bac7;max-width:270px}
 .ls-org .org-node strong,.ls-org .org-person strong{display:block;font-size:14px}
 .ls-org .org-node small,.ls-org .org-person small{display:block;font-size:12px;margin-top:3px}
 .ls-org .org-children{display:flex;align-items:flex-start;justify-content:center;gap:12px;border-top:1px solid #a8bac7;margin-top:12px;padding-top:12px;width:max-content}
 .ls-org .org-groups{display:grid;grid-template-columns:repeat(3,max-content);align-items:start;justify-content:center;gap:12px;margin:10px 0;width:max-content}
 .ls-org .org-groups:not(:has(.org-section[data-group=delivery])){grid-template-columns:max-content}
 .ls-org .org-section{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
 .ls-org .org-section>.org-person{max-width:195px}
 .ls-org .org-heading{box-sizing:border-box;width:fit-content;max-width:195px;color:#fff;background:#244666;padding:7px 11px;border-radius:6px;font-size:13px;text-align:center;margin:0 0 2px;line-height:1.3}
 .ls-org .org-section[data-group=delivery]{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,max-content);justify-content:center;justify-items:center;align-items:start}
 .ls-org .org-section[data-group=delivery]>.org-heading,.ls-org .org-section[data-group=delivery]>small{grid-column:1/-1;text-align:center;max-width:100%}
 .ls-org .org-section[data-group=vo] .org-heading{background:#216056}.ls-org .org-section[data-group=fi] .org-heading{background:#614280}.ls-org .org-section[data-group=service] .org-heading{background:#925522}.ls-org .org-section[data-group=parts] .org-heading{background:#32613e}.ls-org .org-section[data-group=admin] .org-heading{background:#4d5665}.ls-org .org-section[data-group=delivery] .org-heading{background:#435d70}
 @container (max-width:1100px){
  .ls-org .org-children{flex-wrap:wrap;width:100%;max-width:100%}
  .ls-org .org-branch{width:fit-content;max-width:100%}
  .ls-org>.org-branch{width:100%}
  .ls-org .org-groups{grid-template-columns:repeat(3,minmax(0,max-content));width:fit-content;max-width:100%}
  .ls-org .org-section[data-group=delivery]{grid-template-columns:repeat(3,minmax(0,max-content))}
  .ls-org .org-person,.ls-org .org-heading{max-width:100%}
 }
 @container (max-width:650px){
  .ls-org .org-children{flex-direction:column;align-items:center;gap:16px}
  .ls-org .org-groups,.ls-org .org-groups:not(:has(.org-section[data-group=delivery])),.ls-org .org-section[data-group=delivery]{display:flex;flex-direction:column;align-items:center;width:100%}
  .ls-org .org-section{max-width:100%;margin-bottom:6px}
  .ls-org .org-node,.ls-org .org-person{max-width:min(100%,270px)}
 }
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
