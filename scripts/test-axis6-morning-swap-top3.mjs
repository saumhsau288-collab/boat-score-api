import assert from 'node:assert/strict';
import {applyMorningSwapTop3,applyMorningSwapNext} from './axis6-mixed-selection.mjs';
const parse=s=>s.split(' ').map(t=>t.split('-').map(Number));
const original=parse('2-1-3 2-1-4 4-5-1 3-1-4 3-1-2 4-2-5 4-1-5 4-1-2 4-1-6 2-3-1');
const expected=parse('2-1-3 2-1-4 4-5-1 3-1-4 3-1-2 4-2-5 4-1-5 1-2-3 1-2-4 5-4-1');
assert.deepEqual(applyMorningSwapTop3(original),expected);
assert.deepEqual(original.slice(7),parse('4-1-2 4-1-6 2-3-1'));
const collision=original.map(x=>x.slice());collision[3]=[1,2,3];
const out=applyMorningSwapTop3(collision);
assert.deepEqual(out.slice(0,7),collision.slice(0,7));
assert.equal(out.length,10);assert.equal(new Set(out.map(x=>x.join('-'))).size,10);
assert.deepEqual(out.slice(7),parse('1-2-4 5-4-1 4-1-2'));
for(const n of [4,6])assert.deepEqual(applyMorningSwapTop3(original.slice(0,n)),original.slice(0,n));
// New rule preserves rank order and skips the existing 1-2-3, then uses rank 5.
assert.deepEqual(applyMorningSwapNext(original),expected);
assert.deepEqual(applyMorningSwapNext(collision).slice(7),parse('1-2-4 5-4-1 1-3-2'));
// A swapped candidate already present in the bottom three is also skipped.
const bottom=original.map(x=>x.slice());bottom[7]=[1,2,3];
assert.deepEqual(applyMorningSwapNext(bottom).slice(7),parse('1-2-4 5-4-1 1-3-4'));
// All swaps already present: no replacement, and no duplicate or missing ticket.
const closed=parse('1-2-3 2-1-3 1-3-4 3-1-4 2-3-5 3-2-5 4-5-6 5-4-6 1-5-2 5-1-2');
assert.deepEqual(applyMorningSwapNext(closed),closed);
const partial=closed.map(x=>x.slice());partial[8]=[6,2,4];
assert.deepEqual(applyMorningSwapNext(partial).slice(7),parse('2-6-4 1-5-2 5-4-6'));
for(const input of [original,collision,bottom,closed,partial]){
 const output=applyMorningSwapNext(input);
 assert.deepEqual(output.slice(0,7),input.slice(0,7));
 assert.equal(output.length,10);assert.equal(new Set(output.map(x=>x.join('-'))).size,10);
}
for(const n of [4,6])assert.deepEqual(applyMorningSwapNext(original.slice(0,n)),original.slice(0,n));
console.log('Morning swap legacy and next-candidate tests passed');
