import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveMaterialTableKey,resolveExpansionTableKey,interpolateMaterialTable,resolveMaterialProperties} from '../src/engine/props/materialProps.js';
import {MATERIAL_MODULUS,MATERIAL_EXPANSION} from '../src/engine/props/materialCurves.js';

test('Main table compatibility preserves explicit identities and unavailable alloy data',()=>{
 assert.equal(resolveMaterialTableKey(' CS '),'Carbon steels, C ≤ 0.3%');
 assert.equal(resolveExpansionTableKey('TP316'),'Austenitic Stainless Steels 18Cr-8Ni');
 assert.equal(resolveMaterialTableKey('not a known alloy'),null);
 assert.equal(resolveExpansionTableKey('not a known alloy'),null);
 for(const key of Object.keys(MATERIAL_MODULUS.values))assert.equal(resolveMaterialTableKey(key),key);
 assert.equal(interpolateMaterialTable(MATERIAL_EXPANSION,resolveExpansionTableKey('CS'),-9999),null);
 const p=resolveMaterialProperties('not a known alloy',100,70,{modulusPsi:29000000,expansionInPer100ft:0});
 assert.equal(p.E_psi,29000000);
 assert.equal(p.thermalStrain,0);
});
