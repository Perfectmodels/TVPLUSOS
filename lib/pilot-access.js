/** Pilot rights are business rights, NOT the legacy technical administrator entitlement. */
export const HEADS={redacteur_en_chef:'Rédaction',responsable_production:'Production / régie',chef_service_web:'Web & digital'};
export const SERVICE_MAP={direction:'Direction',redaction:'Rédaction',production:'Production / régie',web:'Web & digital',support:'Administration'};
export function pilotAccess(appRole,jobs,memberId,extra=[]){
 if(!appRole||appRole==='en_attente')return {roles:[],services:[],memberId:null};
 const roles=new Set(),services=new Set();
 // Admin access to Pilot is technical only; MODULES never grant this role business records.
 if(appRole==='admin')roles.add('admin');
 if(jobs.includes('president_directeur_general'))roles.add('pdg');
 if(appRole==='rh'||jobs.includes('responsable_rh'))roles.add('rh');
 if(jobs.includes('secretariat'))roles.add('secretariat');
 for(const [job,service] of Object.entries(HEADS))if(jobs.includes(job)){roles.add('manager');services.add(service)}
 if(memberId)roles.add('employee');
 for(const r of extra)if(['finance','commercial'].includes(r))roles.add(r);
 // Select one effective Gestion function. Never depend on database row order.
 const primary=['pdg','admin','rh','secretariat','finance','commercial','manager','employee'].find(r=>roles.has(r));
 return {roles:primary?[primary]:[],services:primary==='manager'?[...services]:[],memberId:memberId||null};
}
export function scopedByRole(role,kind,record,access,memberServices={}){
 if(role==='pdg'||role==='rh'||role==='finance'||role==='commercial'||role==='secretariat')return true;
 if(role==='employee')return record.employee===access.memberId&&(kind!=='payroll'||record.status==='Publié');
 if(role==='manager')return access.services.includes(record.employee?memberServices[record.employee]:record.service);
 return false;
}
