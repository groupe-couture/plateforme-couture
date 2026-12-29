import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {objectiveValues,changedObjectives,monthsOfYear,serviceObjectiveFields as grossProfitObjectiveFields,serviceMarginText as grossMarginText,usesGrossMarginObjectives,deliveryFields} from './optional-objectives.1.21.38.mjs';

test('La modification des objectifs concerne uniquement Service et Pièces à Montréal',()=>{
 for(const d of ['service','piece'])assert.equal(usesGrossMarginObjectives('montreal-mitsubishi',d),true);
 for(const d of ['vente','esthetique'])assert.equal(usesGrossMarginObjectives('montreal-mitsubishi',d),false);
 assert.equal(usesGrossMarginObjectives('levis-subaru','piece'),false);
 assert.deepEqual(grossProfitObjectiveFields.map(x=>x[1]),['Ventes ($)','Profit brut ($)']);
});

test('Saisie annuelle Pièces : douze mois, marge automatique, enregistrement partiel et données existantes préservées',async()=>{
 const source=readFileSync(new URL('./modules-ui.1.21.21.mjs',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf(' function annualObjectives('),source.indexOf(' function objectives()'));
 const months=monthsOfYear('2027'),elements={},button={},close={},status={},writes=[];
 for(const month of months)for(const key of ['revenue','profit','margin'])elements[month+'_'+key]={value:month==='2027-01'&&key==='profit'?'250':''};
 const form={elements,querySelector:()=>button,querySelectorAll:()=>Object.values(elements),addEventListener:(event,listener)=>form[event]=listener};
 const dlg={showModal(){},close(){}};
 const plan={id:'piece_all_2027-01',department:'piece',kind:'all',month:'2027-01',values:{revenue:null,profit:250,extra:73}};
 const state={profile:{dealershipId:'montreal-mitsubishi'},user:{uid:'test'},demo:false,goals:{},sdk:{doc:(_db,collection,id)=>({collection,id}),runTransaction:async(_db,cb)=>cb({get:async(ref)=>({data:()=>ref.id===plan.id?plan:undefined}),set:(ref,data)=>writes.push({ref,data})})}};
 const deps={C:()=>state,can:()=>true,getMonth:()=> '2027-01',monthsOfYear,usesGrossMarginObjectives,deliveryFields,grossProfitObjectiveFields,PLAN_FIELDS:{},planId:(d,k,m)=>[d,k,m].join('_'),plans:[plan],getDialog:()=>dlg,names:{piece:'Pièces'},esc:s=>String(s),dateObj:d=>new Date(d+'T12:00:00'),grossMarginText,$:id=>({'#annualGoalForm':form,'#closeAnnual':close,'#annualGoalStatus':status}[id]),objectiveValues,changedObjectives,ctx:{toast(){}}};
 new Function(...Object.keys(deps),fn+'\nannualObjectives("piece","all");')(...Object.values(deps));
 assert.match(dlg.innerHTML,/<th>Mois<\/th><th>Ventes \(\$\)<\/th><th>Profit brut \(\$\)<\/th><th>Pourcentage \(%\)<\/th>/);
 assert.equal((dlg.innerHTML.match(/readonly/g)||[]).length,12);
 assert.doesNotMatch(dlg.innerHTML,/ required/);
 elements['2027-01_revenue'].value='1000';form.input();
 assert.equal(elements['2027-01_margin'].value,'25,00 %');
 elements['2027-02_profit'].value='0';form.input();
 assert.equal(elements['2027-02_margin'].value,'');
 await form.onsubmit({preventDefault(){}});
 assert.equal(writes.length,2);
 assert.deepEqual(writes[0].data.values,{revenue:1000,profit:250,extra:73});
 assert.equal(writes[0].ref.collection,'monthlyPlans');
 assert.equal(writes[0].ref.id,'piece_all_2027-01');
 assert.deepEqual(writes[1].data.values,{revenue:null,profit:0});
 assert.equal(status.textContent,'2 mois enregistré(s).');
});
