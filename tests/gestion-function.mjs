import {pilotAccess} from '../lib/pilot-access.js';
import assert from 'node:assert/strict';
for(const [app,jobs,id,extra,role] of [
 ['user',[],'a',['finance'],'finance'],['user',[],'a',['commercial'],'commercial'],
 ['admin',['president_directeur_general'],'a',['finance'],'pdg'],
 ['admin',[],'a',[],'admin'],['rh',[],'a',[],'rh'],['user',['secretariat'],'a',[],'secretariat'],
 ['user',['chef_service_web'],'a',[],'manager'],['user',[],'a',[],'employee'],
 ['en_attente',[],'a',['finance'],null],['user',[],null,[],null],
 ['user',[],'a',['commercial','finance'],'finance'],['user',[],'a',['finance','commercial'],'finance']
]){
 const result=pilotAccess(app,jobs,id,extra);
 assert.deepEqual(result.roles,role?[role]:[]);
 assert.deepEqual(result.services,role==='manager'?['Web & digital']:[]);
}