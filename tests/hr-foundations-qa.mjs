// Base PostgreSQL en mémoire, personnes et montants fictifs. Jamais la base réelle.
// npm install --prefix /tmp/pg @electric-sql/pglite@0.6.4
// PGLITE_MODULE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node tests/hr-foundations-qa.mjs
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js');
const db=new PGlite(),sql=f=>readFileSync(new URL('../supabase/migrations/'+f,import.meta.url),'utf8');
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [PDG,RH,RH2,FIN,CHEF,EMP,TECH,WAIT,SECR]=[1,2,3,4,5,6,7,8,9].map(U),[mRH,mFIN,mCHEF,mEMP,mWEB,mOLD,mSECR]=[21,22,23,24,25,26,27].map(U);
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create table public.profiles(id uuid primary key,nom text,role text,role_metier text,role_metiers text[]);
create table public.membres(id uuid primary key,nom text,role text,statut text default 'actif');
create table public.staff_account_links(member_id uuid primary key references public.membres,account_id uuid unique references public.profiles,linked_at timestamptz default now());
create table public.pointages(id uuid primary key default gen_random_uuid(),membre_id uuid);create table public.attendance_movements(id uuid primary key default gen_random_uuid());
grant select on public.profiles,public.staff_account_links to service_role;grant select,update on public.membres to service_role;`);
await db.exec(sql('20261229115852_tvplus_pilot.sql'));await db.exec(sql('20261229171830_pilot_sync_revision.sql'));
await db.query(`insert into profiles values($1,'PDG','pointeur','president_directeur_general',null),($2,'RH habilité','rh',null,'{}'),($3,'RH sans accès','pointeur',null,array['responsable_rh']),($4,'Comptable','pointeur',null,'{}'),($5,'Chef','pointeur','redacteur_en_chef',array['redacteur_en_chef']),($6,'Employé','pointeur','journaliste','{}'),($7,'Technique','admin',null,'{}'),($8,'En attente','en_attente','president_directeur_general','{}'),($9,'Secrétaire','pointeur','secretariat','{}')`,[PDG,RH,RH2,FIN,CHEF,EMP,TECH,WAIT,SECR]);
await db.query(`insert into membres values($1,'RH','responsable_rh'),($2,'Comptable','pole_innovation_tech'),($3,'Chef','redacteur_en_chef'),($4,'Employé','journaliste'),($5,'Web','community_manager'),($6,'Ancien','journaliste'),($7,'Secrétaire','secretariat')`,[mRH,mFIN,mCHEF,mEMP,mWEB,mOLD,mSECR]);
await db.query("update membres set statut='inactif' where id=$1",[mOLD]);
await db.query('insert into staff_account_links(member_id,account_id) values($1,$2),($3,$4),($5,$6),($7,$8),($9,$10)',[mRH,RH,mFIN,FIN,mCHEF,CHEF,mEMP,EMP,mSECR,SECR]);
await db.query("insert into tv_pilot_access(account_id,business_role) values($1,'finance')",[FIN]);
const contract=(m,start,gross,status,type='CDI')=>db.query("insert into tv_pilot_records(kind,employee_id,data) values('hrcontracts',$1,$2)",[m,JSON.stringify({start,gross,status,type})]);
await contract(mEMP,'2025-03-01',111000,'Terminé');await contract(mEMP,'2026-03-01',222000,'Actif');await contract(mWEB,'2026-05-01',0,'Actif');await contract(mCHEF,'2026-06-01',333000,'Brouillon');
const before=(await db.query('select count(*)::int n,md5(string_agg(t::text,\'\' order by id)) h from tv_pilot_records t')).rows[0];
await db.exec(sql('20270102170000_hr_foundations.sql'));
assert.deepEqual((await db.query('select count(*)::int n,md5(string_agg(t::text,\'\' order by id)) h from tv_pilot_records t')).rows[0],before,'aucune donnée existante modifiée');

// Reprise
const one=async(q,a=[])=>(await db.query(q,a)).rows[0];
assert.equal((await one('select count(*)::int n from hr_profiles')).n,7);
assert.equal((await one('select hired_on::text d from hr_profiles where member_id=$1',[mEMP])).d,'2025-03-01');
assert.equal((await one('select hired_on d from hr_profiles where member_id=$1',[mCHEF])).d,null,'un brouillon n’est pas une embauche');
assert.equal((await one('select count(*)::int n from hr_compensation')).n,1);

// Le navigateur n’atteint jamais ces tables ni ces fonctions
for(const role of ['anon','authenticated']){await db.exec('set role '+role);for(const t of ['hr_profiles','hr_compensation','hr_salary_access','hr_audit'])await assert.rejects(db.query('select * from '+t),/permission denied/);await assert.rejects(db.query('select hr_staff($1)',[PDG]),/permission denied/);await db.exec('reset role')}
await db.exec('set role service_role');
const staff=async a=>(await one('select hr_staff($1) x',[a])).x,row=(s,m)=>s.staff.find(x=>x.id===m),seen=s=>s.staff.filter(x=>'salary'in x||'salary_history'in x||'can_salary_write'in x).map(x=>x.id);
const salary=(a,m,d,b,al=0)=>db.query('select hr_set_salary($1,$2,$3,$4,$5,$6)',[a,m,d,b,al,'Motif de test']);
const save=(a,m,rev,dep=null,man=null)=>db.query('select hr_save_profile($1,$2,$3,$4,$5,$6,$7)',[a,m,rev,dep,man,null,'']);
const grant=(a,t,on)=>db.query('select hr_grant_salary_access($1,$2,$3)',[a,t,on]);

// Direction : tout. RH et comptabilité sans habilitation : dossiers, jamais de salaire.
let s=await staff(PDG);assert.equal(s.staff.length,7);assert.equal(seen(s).length,7);assert.equal(row(s,mEMP).salary.base,222000);
for(const a of [RH,RH2,FIN]){s=await staff(a);assert.equal(s.staff.length,7);assert.ok(seen(s).every(id=>id===(a===RH?mRH:mFIN)));assert.doesNotMatch(JSON.stringify(s.staff.filter(x=>x.id===mEMP)),/222000|salary/)}
for(const a of [RH,RH2,FIN,CHEF,EMP,TECH,WAIT])await assert.rejects(grant(a,RH,true),/direction générale/);
await assert.rejects(grant(PDG,CHEF,true),/Seuls les RH/);await grant(PDG,RH,true);await grant(PDG,FIN,true);
assert.equal(row(await staff(RH),mEMP).salary.base,222000);assert.equal(row(await staff(FIN),mEMP).salary.base,222000);
// Responsable : son équipe, sans salaire sauf le sien. Employé : lui seul.
s=await staff(CHEF);assert.deepEqual(s.staff.map(x=>x.id).sort(),[mCHEF,mEMP,mOLD].sort());assert.deepEqual(seen(s),[mCHEF]);assert.doesNotMatch(JSON.stringify(s),/222000/);
s=await staff(EMP);assert.deepEqual(s.staff.map(x=>x.id),[mEMP]);assert.equal(s.staff[0].salary.base,222000);
s=await staff(SECR);assert.deepEqual(s.staff.map(x=>x.id),[mSECR]);
assert.deepEqual((await staff(TECH)).staff,[]);await assert.rejects(staff(WAIT),/non autorisé/);

// Écriture du salaire
await salary(RH,mEMP,'2026-12-01',250000,10000);s=await staff(RH);assert.equal(row(s,mEMP).salary.base,250000);assert.equal(row(s,mEMP).salary_history.length,2);
await salary(PDG,mEMP,'2099-01-01',900000);assert.equal(row(await staff(PDG),mEMP).salary.base,250000,'une date future ne s’applique pas encore');
await assert.rejects(salary(RH,mEMP,'2026-12-01',260000),/duplicate key/);await assert.rejects(salary(RH,mRH,'2026-12-01',999000),/non autorisée/);
for(const a of [RH2,FIN,CHEF,EMP,TECH])await assert.rejects(salary(a,mWEB,'2026-12-01',1),/non autorisée/);
await assert.rejects(salary(PDG,mWEB,'2026-12-01',-1),/check constraint/);
await grant(PDG,RH,false);assert.ok(!('salary'in row(await staff(RH),mEMP)),'retrait immédiat');

// Dossier : droits, version, hiérarchie
const dep=(await one("select id from hr_departments where key='web'")).id;
await save(RH2,mEMP,1,dep,mCHEF);await assert.rejects(save(RH2,mEMP,1,dep,mCHEF),/Actualisez/);
await assert.rejects(save(RH2,mCHEF,1,null,mEMP),/dépend déjà/);await assert.rejects(save(RH2,mCHEF,1,null,mCHEF),/dépend déjà/);await assert.rejects(save(RH2,mWEB,1,null,mOLD),/inactif/);
for(const a of [FIN,CHEF,EMP,TECH])await assert.rejects(save(a,mWEB,1,dep),/non autorisée/);
assert.ok(row(await staff(CHEF),mEMP),'rattachement direct conservé hors du service');

// Historique : ajout seul, aucun montant
const log=(await db.query('select * from hr_audit')).rows;assert.ok(log.some(x=>x.entity==='profile'&&x.before&&x.after));assert.doesNotMatch(JSON.stringify(log),/222000|250000|900000|10000"/);
await assert.rejects(db.query('delete from hr_audit'),/permission denied/);await db.exec('reset role');await assert.rejects(db.query("update hr_audit set action='x'"),/ne peut pas être modifié/);
console.log('OK : reprise, droits par profil, salaires masqués, habilitations, versions, hiérarchie et historique.');await db.close();
