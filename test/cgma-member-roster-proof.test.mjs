import test from 'node:test';
import assert from 'node:assert/strict';
import {createRosterProof,normalizeRosterInput} from '../cgma-member-roster-proof.mjs';
const sample={store:'시험 상가',name:'시험 회원',phone:'010-0000-1234'};
const key=new Uint8Array(32).fill(27);
test('canonical input normalization',()=>assert.deepEqual(normalizeRosterInput({...sample,store:' 시험  상가 ',phone:'+82 10 0000 1234'}),{...sample,phone:'01000001234'}));
test('keyed proof deterministic, normalized, and not plain text',async()=>{const proof=await createRosterProof(key);const a=await proof(sample);assert.match(a,/^v1:[a-f0-9]{64}$/);assert.equal(a,await proof({...sample,phone:'01000001234'}));assert.notEqual(a,await proof({...sample,name:'다른 회원'}));assert.ok(!a.includes('01000001234'));});
test('different keys and invalid inputs fail closed',async()=>{const one=await createRosterProof(key),two=await createRosterProof(new Uint8Array(32).fill(28));assert.notEqual(await one(sample),await two(sample));await assert.rejects(()=>createRosterProof(new Uint8Array(16)));await assert.rejects(()=>one({...sample,phone:'123'}));});
