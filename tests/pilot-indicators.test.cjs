const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pilotIndicators}=require('../lib/pilot-indicators.js');
test('Pilot : le détail correspond aux montants de la période',()=>{
 const rows=[{type:'Recette',amount:100,date:'2026-12-01'},{type:'Dépense',amount:130,date:'2026-12-15'},{type:'Recette',amount:500,date:'2026-11-30'}];
 const data=pilotIndicators({transactions:rows},'2026-12-29','2026-12');
 assert.deepEqual(data.map(m=>m.value),[100,130,-30]);
 assert.deepEqual(data.map(m=>m.rows),[[rows[0]],[rows[1]],rows.slice(0,2)]);
});
test('Pilot : créances résiduelles et visibilité par registre',()=>{
 const data=pilotIndicators({invoices:[{status:'Partiellement payée',amount:350,paid:100},{status:'Payée',amount:100,paid:100}]},'2026-12-29','2026-12');
 assert.deepEqual(data.map(m=>[m.key,m.value,m.rows.length]),[['due',250,1]]);
 assert.deepEqual(pilotIndicators({},'2026-12-29','2026-12'),[]);
});
