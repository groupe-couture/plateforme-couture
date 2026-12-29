import test from 'node:test';
import assert from 'node:assert/strict';
import {objectiveValues,serviceObjectiveFields,serviceGrossMargin,serviceMarginText,changedObjectives} from './optional-objectives.1.21.38.mjs';
test('Service: ventes puis profit brut, champs facultatifs',()=>{
 assert.deepEqual(serviceObjectiveFields.map(x=>x[0]),['revenue','profit']);
 assert.deepEqual(objectiveValues(serviceObjectiveFields,k=>k==='revenue'?'1000':''),{revenue:1000,profit:null});
});
test('Le pourcentage se calcule uniquement avec deux montants et des ventes positives',()=>{
 assert.equal(serviceGrossMargin(100000,35000),35);
 assert.equal(serviceGrossMargin('1000','0'),0);
 assert.equal(serviceGrossMargin(100,-20),-20);
 for(const pair of [[0,50],['',50],[100,''],[null,0],[100,'abc']])assert.equal(serviceGrossMargin(...pair),null);
 assert.equal(serviceMarginText(800,200),'25,00 %');
});
test('Le calcul ne crée aucun objectif pour une case vide; les heures antérieures restent intactes',()=>{
 const previous={revenue:null,profit:null,hours:1200};
 const partial=objectiveValues(serviceObjectiveFields,k=>k==='profit'?'0':'');
 assert.equal(changedObjectives(serviceObjectiveFields,previous,partial),true);
 assert.deepEqual({...previous,...partial},{hours:1200,profit:0,revenue:null});
 assert.equal(changedObjectives(serviceObjectiveFields,previous,{revenue:null,profit:null}),false);
});
