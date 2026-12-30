import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanDailyRows,unresolvedRows} from '../lib/editorial-daily.ts';
const row={memberId:'b08d9c6a-29a6-4f1e-9124-9b4bf9372ca1',name:'Test',assignment:'Reportages',target:2,unit:'reportages',titles:['Premier reportage'],conformity:'no',note:''};
test('row validates actual count from titles and rejects duplicates and fabricated ids',()=>{
 assert.equal(cleanDailyRows([row, row]),null);
 assert.equal(cleanDailyRows([{...row,memberId:'fake'}]),null);
 assert.equal(cleanDailyRows([{...row,titles:['']}]),null);
 assert.equal(cleanDailyRows([row])[0].titles.length,1);
});
test('evaluation requires human review and reason for shortfalls/exclusions',()=>{
 assert.equal(unresolvedRows([row]).length,1);
 assert.equal(unresolvedRows([{...row,note:'Matériel indisponible'}]).length,0);
 assert.equal(unresolvedRows([{...row,conformity:'pending',note:'Motif'}]).length,1);
 assert.equal(unresolvedRows([{...row,conformity:'not_applicable'}]).length,1);
});
