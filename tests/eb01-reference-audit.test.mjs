import test from 'node:test';
import assert from 'node:assert/strict';
import {professionalStaticCases} from '../src/validation/professionalStaticReferences.js';
import {runReferenceAudit} from './fixtures/eb01-independent-straight-frame.mjs';
test('independent dense stiffness reference vs analytical equations, six cases',()=>{const rows=runReferenceAudit(professionalStaticCases);for(const b of rows){assert.equal(b.matched,b.total,b.id);assert.ok(b.mutations.every(m=>m.passed),b.id);}});
