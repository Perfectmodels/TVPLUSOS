import {NextResponse} from 'next/server';
import {authorizeUser} from '@/lib/admin-api';
import {ROLE_CATALOG} from '@/lib/role-catalog';
import {MODULES,PILOT_EDITABLE,canRead,canWrite,actions} from '@/lib/pilot-model';
import {pilotAccess,scopedByRole,SERVICE_MAP} from '@/lib/pilot-access';
import {pilotSyncToken,samePilotRevision} from '@/lib/pilot-sync';
export const dynamic='force-dynamic';
const J=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
class PilotError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,msg)=>{throw new PilotError(status,msg)};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Libreville',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const parse=r=>({...r.data,id:r.id,version:r.revision,employee:r.employee_id||r.data.employee||'',service:r.service||r.data.service||'',created_at:r.created_at,updated_at:r.updated_at});
function dbError(error){if(!error)return;if(error.code==='23505')fail(409,'Cette référence ou période existe déjà.');if(error.code==='40001')fail(409,'Le dossier a été modifié. Actualisez.');fail(503,'Le registre Pilot est indisponible. Aucune réussite non confirmée.');}
async function context(req){const a=await authorizeUser(req);if('response' in a)return a;const [link,grants]=await Promise.all([a.client.from('staff_account_links').select('member_id').eq('account_id',a.userId).maybeSingle(),a.client.from('tv_pilot_access').select('business_role').eq('account_id',a.userId)]);if(link.error)dbError(link.error);
 // An undeployed migration does not fall back to demo data or permissive access.
 if(grants.error)fail(503,'Le module Pilot attend l’activation de sa migration.');
 const roster=await a.client.from('membres').select('id,nom,matricule,role,statut,email,telephone').order('nom').limit(1000);dbError(roster.error);
 const contacts=Object.fromEntries(roster.data.map(r=>[r.id,{email:r.email||'',phone:r.telephone||''}]));
 const memberServices={};const employees=roster.data.map(r=>{const service=SERVICE_MAP[ROLE_CATALOG[r.role]?.service]||'Administration';memberServices[r.id]=service;return{id:r.id,name:r.nom,service,job:ROLE_CATALOG[r.role]?.label||r.role,status:r.statut==='actif'?'Actif':r.statut==='conge'?'En congé':'Inactif',matricule:r.matricule,employee:r.id}});
 const member=employees.find(x=>x.id===link.data?.member_id&&x.status!=='Inactif');const access=pilotAccess(a.appRole,a.roleMetiers,member?.id,grants.data.map(x=>x.business_role));if(!access.roles.length)fail(403,'Aucun rôle administratif ni dossier collaborateur associé.');return {a,db:a.client,access,memberServices,employees,contacts};}
const can=(c,k,r,mode='read')=>c.access.roles.some(role=>(mode==='write'?canWrite(role,k):canRead(role,k))&&scopedByRole(role,k,r,c.access,c.memberServices));
const rolesFor=(c,k,r,mode='read')=>c.access.roles.filter(role=>(mode==='write'?canWrite(role,k):canRead(role,k))&&scopedByRole(role,k,r,c.access,c.memberServices));
function redact(c,k,r){const out={...r};if(k==='contracts'&&!rolesFor(c,k,r).some(x=>['pdg','finance','commercial'].includes(x))){delete out.amount;delete out.notes;}return out;}
async function find(c,k,id){if(!UUID.test(id||''))fail(400,'Identifiant invalide.');const {data,error}=await c.db.from('tv_pilot_records').select('*').eq('kind',k).eq('id',id).maybeSingle();dbError(error);if(!data||!can(c,k,parse(data)))fail(404,'Dossier introuvable ou inaccessible.');return data;}
function queryScope(c,k){const broad=c.access.roles.some(r=>canRead(r,k)&&!['employee','manager'].includes(r));if(broad)return null;const manager=c.access.roles.includes('manager')&&canRead('manager',k),employee=c.access.roles.includes('employee')&&canRead('employee',k);const ids=c.employees.filter(e=>manager&&c.access.services.includes(e.service)||employee&&e.id===c.access.memberId).map(e=>e.id);return {ids,services:manager?c.access.services:[]};}
async function listRecords(c,k){let query=c.db.from('tv_pilot_records').select('*').eq('kind',k).order('created_at',{ascending:false}).limit(1001);const scope=queryScope(c,k);if(scope){if(!scope.ids.length&&!scope.services.length)return [];const clauses=[];if(scope.ids.length)clauses.push(`employee_id.in.(${scope.ids.join(',')})`);if(scope.services.length)clauses.push(`and(employee_id.is.null,service.in.(${scope.services.map(s=>`"${s}"`).join(',')}))`);query=query.or(clauses.join(','));}const {data,error}=await query;dbError(error);return data.map(raw=>({...parse(raw),...(k==='opening_balances'?{canValidate:c.access.roles.includes('pdg')&&raw.created_by!==c.a.userId}: {})})).filter(r=>can(c,k,r)).map(r=>redact(c,k,r));}
async function getState(c){const sets={},limits=[];const allowed=Object.keys(MODULES).filter(k=>c.access.roles.some(r=>canRead(r,k)));
 // Coordonnées : RH et direction seulement.
 const hr=c.access.roles.some(r=>['pdg','rh'].includes(r));
 if(allowed.includes('employees'))sets.employees=c.employees.filter(r=>can(c,'employees',r)).map(r=>hr?{...r,...c.contacts[r.id]}:r);
 if(allowed.includes('attendance')){const people=c.employees.filter(r=>can(c,'attendance',r));const ids=people.map(e=>e.id);let rows=[];if(ids.length){const {data,error}=await c.db.from('pointages').select('id,membre_id,jour,arrivee,depart').in('membre_id',ids).order('jour',{ascending:false}).limit(1001);dbError(error);const activeIds=data.filter(r=>r.arrivee&&!r.depart).map(r=>r.id),away=new Set();for(let i=0;i<activeIds.length;i+=150){const movement=await c.db.from('attendance_movements').select('pointage_id').in('pointage_id',activeIds.slice(i,i+150)).is('return_at',null);dbError(movement.error);for(const m of movement.data)away.add(m.pointage_id);}rows=data.map(r=>({id:r.id,employee:r.membre_id,date:r.jour,arrival:r.arrivee?.slice(0,5),departure:r.depart?.slice(0,5),service:c.memberServices[r.membre_id],status:r.depart?'Validé':away.has(r.id)?'Sortie temporaire':r.arrivee?'Présent':'À justifier'}));}if(rows.length>1000){limits.push('attendance');rows.length=1000}sets.attendance=rows;}
 const kinds=allowed.filter(k=>PILOT_EDITABLE.includes(k));for(let i=0;i<kinds.length;i+=4){const batch=await Promise.all(kinds.slice(i,i+4).map(async k=>[k,await listRecords(c,k)]));for(const [k,rows] of batch){if(rows.length>1000){limits.push(k);rows.length=1000}sets[k]=rows;}}
 let accounts=[],grants=[],history=[];if(c.access.roles.includes('pdg')||c.access.roles.includes('admin')){const [p,g]=await Promise.all([c.db.from('profiles').select('id,nom,role,role_metier,role_metiers').order('nom').limit(1000),c.db.from('tv_pilot_access').select('account_id,business_role')]);dbError(p.error);dbError(g.error);accounts=p.data;grants=g.data;}if(c.access.roles.includes('pdg')){const h=await c.db.from('tv_pilot_audit').select('id,action,kind,detail,created_at').order('created_at',{ascending:false}).limit(100);dbError(h.error);history=h.data;}
 return {sets,limits,hireRoles:c.access.roles.some(r=>['pdg','rh'].includes(r))?Object.entries(ROLE_CATALOG).map(([value,r])=>({value,label:r.label,service:SERVICE_MAP[r.service]})):undefined,profile:{roles:c.access.roles,services:c.access.services,memberId:c.access.memberId},accounts,grants,history,date:day()};}
function validValue(f,v){if(f.type==='integer'||f.type==='signed_integer'){if(v===''||v==null){if(f.type==='signed_integer')fail(400,'Solde obligatoire.');return 0;}let n=Number(v);if(!Number.isSafeInteger(n)||n<(f.type==='signed_integer'?-1000000000000:0)||n>1000000000000)fail(400,'Montant ou nombre invalide.');return n;}if(typeof v!=='string')fail(400,'Champ invalide.');v=v.trim();if(v.length>(f.type==='textarea'?3000:220))fail(400,'Champ trop long.');if(!v)return '';if(f.options&&!f.options.includes(v))fail(400,'Valeur non autorisée.');if(f.type==='date'&&!dateOK(v))fail(400,'Date invalide.');if(f.type==='month'&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(v))fail(400,'Période invalide.');if(f.type==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))fail(400,'Heure invalide.');if(f.type==='email'&&!/^\S+@\S+\.\S+$/.test(v))fail(400,'Courriel invalide.');return v;}
async function save(c,b){const k=b.kind;if(!PILOT_EDITABLE.includes(k)||!b.data||typeof b.data!=='object'||Array.isArray(b.data))fail(400,'Registre invalide.');const schema=MODULES[k],old=b.id?await find(c,k,b.id):null,prior=old?parse(old):{};if(old&&old.revision!==b.version)fail(409,'Version modifiée.');if(old&&!can(c,k,prior,'write'))fail(403,'Modification refusée.');if(old&&k==='quotes'&&prior.invoice_id)fail(409,'Devis déjà converti : document d’origine conservé.');if(old&&['transactions','leaves','requests'].includes(k))fail(409,'Utilisez le circuit de traitement ou une écriture correctrice.');if(old&&['expenses','payroll','invoices','opening_balances'].includes(k)&&prior.status!==schema.defaultStatus)fail(409,'Dossier déjà engagé dans son circuit.');
 let d={};for(const f of schema.fields)d[f.key]=f.key==='status'&&schema.locked?(prior.status||schema.defaultStatus):validValue(f,b.data[f.key]??prior[f.key]??(f.key==='status'?schema.defaultStatus:''));
 const broad=c.access.roles.some(x=>!['employee','manager'].includes(x)&&canWrite(x,k));if(!broad&&c.access.roles.includes('employee')&&!c.access.roles.includes('manager')&&['leaves','requests'].includes(k))d.employee=c.access.memberId;if(!broad&&c.access.roles.includes('manager')&&k==='expenses'&&!c.access.services.includes(d.service))fail(403,'Service hors périmètre.');
 if(b.newEmployee!==undefined){if(k!=='hrcontracts'||old||d.employee||!c.access.roles.some(r=>['pdg','rh'].includes(r)))fail(403,'Création d’un nouveau salarié non autorisée.');return createHireContract(c,b.newEmployee,d);}
 for(const f of schema.required)if(d[f]===''||d[f]===null||d[f]===undefined||(typeof d[f]==='number'&&['amount','target'].includes(f)&&k!=='opening_balances'&&d[f]<=0))fail(400,'Champ obligatoire : '+(schema.fields.find(x=>x.key===f)?.label||f));
 if(d.employee){if(!UUID.test(d.employee)||!c.memberServices[d.employee])fail(400,'Collaborateur non reconnu dans l’annuaire AOS.');d.service=c.memberServices[d.employee];}if(!can(c,k,d,'write'))fail(403,'Modification hors périmètre.');if((d.end&&d.start&&d.end<d.start)||(d.to&&d.from&&d.to<d.from))fail(400,'Échéance antérieure au début.');if(k==='opening_balances'&&(d.date>day()||d.account!=='Banque'&&d.amount<0))fail(400,'Date future ou solde négatif incompatible avec ce compte.');if(k==='payroll'&&d.deductions>d.base+d.bonus)fail(400,'Retenues supérieures au brut.');if(d.client){await find(c,'clients',d.client);}if(d.contract){const contract=await find(c,'contracts',d.contract);if(contract.data.client!==d.client)fail(400,'Contrat non lié au client.');}
 if(k==='invoices'){d.paid=prior.paid||0;if(prior.source_quote){d.source_quote=prior.source_quote;if(d.client!==prior.client||d.amount!==prior.amount)fail(409,'Client et montant liés au devis accepté.');}}const unique=k==='payroll'?d.employee+'|'+d.period:k==='transactions'?d.account+'|'+d.proof:k==='opening_balances'?d.account+'|'+d.date:old?.unique_key||null;return commit(c,k,old,d,unique,old?'Modification':'Création','Dossier enregistré');}
async function createHireContract(c,person,d){
 if(!person||typeof person!=='object'||Array.isArray(person)||Object.keys(person).some(k=>!['name','role','email','phone'].includes(k)))fail(400,'Informations du salarié invalides.');
 const name=typeof person.name==='string'?person.name.trim():'',role=typeof person.role==='string'?person.role:'',email=typeof person.email==='string'?person.email.trim().toLowerCase():'',phone=typeof person.phone==='string'?person.phone.trim():'';
 if(name.length<2||name.length>120||!Object.hasOwn(ROLE_CATALOG,role)||email.length>220||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone.length>40)fail(400,'Nom, fonction ou coordonnées invalides.');
 if(!d.type||!d.start||!d.status||d.end&&d.end<d.start||d.type==='CDD'&&!d.end)fail(400,'Type, date de début et échéance CDD nécessaires.');
 const service=SERVICE_MAP[ROLE_CATALOG[role].service];
 if(!service)fail(400,'Fonction non reconnue.');
 const r=await c.db.rpc('tv_pilot_create_hire_contract',{p_actor:c.a.userId,p_name:name,p_role:role,p_email:email||null,p_phone:phone,p_service:service,p_data:d});
 if(r.error?.code==='23505')fail(409,'Une fiche porte déjà ce nom ou cette adresse. Sélectionnez le collaborateur existant.');dbError(r.error);return{id:r.data};
}
async function commit(c,k,old,d,unique,action,detail,ledger=null){const r=await c.db.rpc('tv_pilot_commit',{p_actor:c.a.userId,p_id:old?.id??null,p_kind:k,p_revision:old?.revision??0,p_employee:d.employee||null,p_service:d.service||'',p_data:d,p_unique:unique,p_action:action,p_detail:detail,p_ledger:ledger});dbError(r.error);return{id:r.data};}
async function change(c,b){const k=b.kind;if(!PILOT_EDITABLE.includes(k))fail(400,'Registre invalide.');const old=await find(c,k,b.id),r=parse(old);if(old.revision!==b.version)fail(409,'Version modifiée.');if(k==='opening_balances'&&b.next==='Validé'&&old.created_by===c.a.userId)fail(403,'Le solde doit être validé par un autre compte de direction.');if(!rolesFor(c,k,r).some(role=>actions(role,k,r).includes(b.next)&&!(k==='leaves'&&role==='manager'&&r.employee===c.access.memberId))||b.next==='Payée')fail(403,'Transition non autorisée.');if(['Rejetée','Écart relevé'].includes(b.next)&&!(typeof b.reason==='string'&&b.reason.trim().length>=3))fail(400,'Observation requise.');let d={...old.data,status:b.next};if(b.reason)d.notes=(d.notes?d.notes+'\n':'')+String(b.reason).slice(0,1000);return commit(c,k,old,d,old.unique_key,'Transition',r.status+' → '+b.next);}
async function settle(c,b){if(!c.access.roles.includes('finance'))fail(403,'Comptabilité uniquement.');const k=b.kind;if(!['expenses','invoices'].includes(k))fail(400,'Nature invalide.');const old=await find(c,k,b.id),r=parse(old);if(old.revision!==b.version)fail(409,'Version modifiée.');if(k==='expenses'&&r.status!=='Approuvée'||k==='invoices'&&!['Émise','Partiellement payée'].includes(r.status))fail(409,'Dossier non éligible au règlement.');let amount=k==='expenses'?r.amount:Number(b.amount);if(!Number.isSafeInteger(amount)||amount<=0||k==='invoices'&&amount>r.amount-(r.paid||0))fail(400,'Montant invalide.');const account=b.account,proof=String(b.proof||'').trim(),payer=String(b.payer||'').trim();if(!['Banque','Caisse','Mobile Money'].includes(account)||!dateOK(b.date)||!proof||proof.length>200||!payer||payer.length>200)fail(400,'Date, compte, pièce et payeur requis.');const d={...old.data};if(k==='expenses')d.status='Payée';else{d.paid=(d.paid||0)+amount;d.status=d.paid===d.amount?'Payée':'Partiellement payée';}const ledger={type:k==='expenses'?'Dépense':'Recette',title:r.title,service:r.service||'Commercial',amount,date:b.date,account,payer,proof,status:'À rapprocher',source_id:r.id,source_kind:k,unique_key:account+'|'+proof};return commit(c,k,old,d,old.unique_key,'Règlement enregistré',`${amount} FCFA · ${proof}`,ledger);}
async function convertQuote(c,b){
 if(!c.access.roles.some(r=>['pdg','commercial'].includes(r)))fail(403,'Conversion réservée à la direction ou au commercial.');
 const quote=await find(c,'quotes',b.id),row=parse(quote);
 if(!can(c,'quotes',row,'write'))fail(403,'Devis hors périmètre.');
 if(quote.revision!==b.version)fail(409,'Version modifiée. Actualisez.');
 if(row.status!=='Accepté'||row.invoice_id)fail(409,'Seul un devis accepté et non converti est éligible.');
 if(!dateOK(b.due)||b.due<day())fail(400,'Échéance de facture invalide.');
 const result=await c.db.rpc('tv_pilot_quote_invoice',{p_actor:c.a.userId,p_quote:quote.id,p_revision:quote.revision,p_due:b.due});
 dbError(result.error);return{id:result.data};
}
async function grant(c,b){if(!c.access.roles.includes('pdg')||!UUID.test(b.accountId||'')||!['finance','commercial'].includes(b.role)||typeof b.enabled!=='boolean')fail(403,'Habilitation réservée à la direction générale.');if(b.enabled){
 const existing=await c.db.from('tv_pilot_access').select('business_role').eq('account_id',b.accountId);
 if(existing.error)dbError(existing.error);
 if(existing.data.some(x=>x.business_role!==b.role))fail(409,'Retirez la fonction actuelle avant d’en attribuer une autre.');
 }
 const {error}=await c.db.rpc('tv_pilot_grant',{p_actor:c.a.userId,p_account:b.accountId,p_role:b.role,p_enable:b.enabled});dbError(error);return {ok:true};}
function errorResponse(e){if(e instanceof PilotError)return J({error:e.message},e.status);console.error('Pilot failure',e?.name);return J({error:'TV+ Pilot indisponible. Aucune action confirmée.'},503);}
async function readRevision(db){const r=await db.from('tv_pilot_sync_revision').select('revision').eq('singleton',true).single();dbError(r.error);if(!UUID.test(r.data?.revision||''))fail(503,'Synchronisation Pilot indisponible.');return r.data.revision;}
export async function GET(req){try{
 const first=await authorizeUser(req);if('response' in first)return first.response;
 const known=new URL(req.url).searchParams.get('revision')||'';
 for(let attempt=0;attempt<3;attempt++){
  const before=await readRevision(first.client),date=day(),revision=pilotSyncToken(before,first.userId,date);
  // Unchanged requests still verify the current session. Access changes touch the marker.
  if(known===revision)return J({unchanged:true,revision,date});
  // Re-read the access scope after taking the marker: never reuse an older role snapshot.
  const c=await context(req);if('response' in c)return c.response;
  if(c.a.userId!==first.userId)fail(403,'Session modifiée.');
  const state=await getState(c),after=await readRevision(c.db);
  if(samePilotRevision(before,after)&&state.date===date)return J({...state,revision});
 }
 fail(503,'Des écritures sont en cours. Réessayez dans un instant.');
}catch(e){return errorResponse(e)}}
export async function POST(req){try{const c=await context(req);if('response' in c)return c.response;const raw=await req.text();if(raw.length>32768)fail(413,'Requête volumineuse.');let b;try{b=JSON.parse(raw)}catch{fail(400,'Requête invalide.');}const f={workforce,save,transition:change,settle,grant,convert_quote:convertQuote}[b?.action];if(!f)fail(400,'Action inconnue.');return J(await f(c,b));}catch(e){return errorResponse(e)}}

async function workforce(c,b){
 if(!c.access.roles.some(r=>['rh','pdg'].includes(r)))fail(403,'Accès réservé aux RH et à la direction.');
 const db=c.db,actor=c.a.userId;
 const read=async q=>{const r=await q;dbError(r.error);return r.data};
 const staff=db.from('gestion_roster'),log=db.from('gestion_journal');
 const text=(v,max=150)=>typeof v==='string'?v.trim().slice(0,max):'';
 const number=v=>{if(!Number.isSafeInteger(v)||v<0||v>1e10)fail(400,'Nombre invalide.');return v};
 const date=b.date;
 if(!dateOK(date))fail(400,'Date invalide.');
 if(b.op==='read'){
  const shift=n=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
  const from=[date.slice(0,8)+'01',shift(-6)].sort()[0],to=shift(6);
  async function all(factory){const rows=[];for(let i=0;i<50000;i+=500){
    const batch=await read(factory().range(i,i+499));rows.push(...batch);if(batch.length<500)return rows;
  }fail(413,'Trop de lignes pour cette période.')}
  const [people,entries,clocks]=await Promise.all([
   read(staff.select('*').order('name')),
   all(()=>db.from('gestion_journal').select('id,staff,day,kind,body').gte('day',from).lte('day',to).order('id')),
   all(()=>db.from('pointages').select('membre_id,jour,arrivee,depart,attendance_movements(out_at,return_at,note,reason)').gte('jour',from).lte('jour',to).order('id'))]);
  return {people,entries,clocks,today:day()};
 }
 if(b.op==='add'){
  const name=text(b.name,120),role=text(b.role),email=text(b.email,221).toLowerCase(),phone=text(b.phone,41);
  if(email.length>220||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone.length>40)fail(400,'Téléphone ou adresse e-mail incorrects.');
  if(name.length<2||!Object.hasOwn(ROLE_CATALOG,role))fail(400,'Nom ou fonction incorrect.');
  if(c.employees.some(e=>e.name.trim().toLowerCase()===name.toLowerCase()))fail(409,'Cette personne existe déjà.');
  if(email&&Object.values(c.contacts).some(x=>x.email.trim().toLowerCase()===email))fail(409,'Une autre fiche utilise déjà cette adresse e-mail.');
  return await read(db.from('membres').insert({nom:name,role,email:email||null,telephone:phone}).select('id,email,telephone').single());
 }
 const member=c.employees.find(e=>e.id===b.member&&e.status!=='Inactif');
 const row=UUID.test(b.staff||'')?await read(staff.select('*').eq('id',b.staff).maybeSingle()):null;
 if(b.op==='schedule'){
  const time=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  if(!time(b.start)||b.end&&!time(b.end)||number(b.rest)>6||!row&&!member||b.member&&!member)fail(400,'Vérifiez les horaires et la fiche.');
  const patch={start:b.start,end:b.end||null,rest:b.rest,member:row?.member||member?.id||null};
  if(!row)return read(staff.insert({...patch,name:member.name,team:member.service,job:member.job}).select('id').single());
  const result=await read(staff.update({...patch,version:row.version+1}).eq('id',row.id).eq('version',b.version).select('id'));
  if(!result.length)fail(409,'Planning modifié. Actualisez.');
  await read(log.insert({staff:row.id,kind:'schedule',actor,day:day(),body:{before:row,after:patch}}));
  return {ok:true};
 }
 if(!row)fail(404,'Fiche absente.');
 if(b.op==='clock'){
  if(date!==day()||!['in','back','out','depart'].includes(b.event)||b.event==='out'&&!text(b.reason))fail(400,'Vérifiez la date et le motif.');
  const r=await db.rpc('gestion_clock',{p_staff:row.id,p_actor:actor,p_event:b.event,p_reason:text(b.reason)});
  if(r.error)fail(409,'Pointage non enregistré. Actualisez et vérifiez la dernière action.');
  return {ok:true};
 }
 let body;
 if(b.op==='terms'){
  if(!Array.isArray(b.rules)||b.rules.length>15)fail(400,'Vérifiez les conditions.');
  body={gross:number(b.gross),advance:number(b.advance),deductions:number(b.deductions),days:number(b.days),obligations:text(b.obligations,2000),
    rules:b.rules.map(x=>{if(!['production','presence','retard','productivite'].includes(x.mode)||!text(x.label))fail(400,'Condition incomplète.');
    return {label:text(x.label),mode:x.mode,min:number(x.min),amount:number(x.amount)}})};
  if(body.days>24)fail(400,'24 jours maximum.');
 }else if(b.op==='daily'&&date<=day()){
  body={actual:number(b.actual),target:number(b.target),detail:text(b.detail,800),status:text(b.status,50)};
 }else fail(400,'Action indisponible.');
 return read(log.insert({day:b.op==='terms'?date.slice(0,8)+'01':date,kind:b.op,actor,staff:row.id,body}).select('id').single());
}
