// Runs ONLY against a new in-memory PostgreSQL database, never an existing database.
// npm install --prefix /tmp/aos-db-test @electric-sql/pglite
// PGLITE_MODULE=/tmp/aos-db-test/node_modules/@electric-sql/pglite/dist/index.js node tests/sequence-visibility-qa.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const edition='00000000-0000-4000-8000-000000000001',subject='00000000-0000-4000-8000-000000000002',actor='00000000-0000-4000-8000-000000000003',other='00000000-0000-4000-8000-000000000004';
await db.exec(`create role anon; create role authenticated; create role service_role;
 create table public.production_conductors(id uuid primary key,workflow_state text not null,updated_at timestamptz not null default now(),archived_at timestamptz);
 create table public.production_subjects(id uuid primary key,conductor_id uuid not null references production_conductors(id),live_state text not null,hidden_at timestamptz,updated_at timestamptz not null default now(),updated_by uuid, archived_at timestamptz, title text not null);
 insert into production_conductors(id,workflow_state) values ('${edition}','brouillon'),('${other}','brouillon');
 insert into production_subjects(id,conductor_id,live_state,title) values ('${subject}','${edition}','pret','Reportage réel préservé');`);
await db.exec(await fs.readFile(new URL('../supabase/migrations/20261229163500_aos_sequence_visibility.sql',import.meta.url),'utf8'));
const load=async()=> (await db.query('select *, updated_at::text as version from production_subjects where id=$1',[subject])).rows[0];
const version=(await load()).version;
const set=async(hidden,expected,ed=edition)=>db.query('select set_tv_sequence_hidden($1,$2,$3,$4,$5)',[ed,subject,hidden,expected,actor]);
await assert.rejects(set(true,version,other));await set(true,version);const hidden=await load();assert.ok(hidden.hidden_at);assert.equal(hidden.title,'Reportage réel préservé');
await assert.rejects(set(false,version));await assert.rejects(db.query("update production_subjects set live_state='antenne' where id=$1",[subject]));
await set(false,hidden.version);assert.equal((await load()).hidden_at,null);
await db.query("update production_subjects set live_state='antenne' where id=$1",[subject]);await assert.rejects(set(true,(await load()).version));
await db.query("update production_subjects set live_state='termine' where id=$1",[subject]);await assert.rejects(set(true,(await load()).version));
const auth=(await db.query("select has_function_privilege('authenticated','public.set_tv_sequence_hidden(uuid,uuid,boolean,timestamptz,uuid)','EXECUTE') as allowed")).rows[0];assert.equal(auth.allowed,false);
console.log('OK: 8 contrôles réels PostgreSQL (masquer/réintégrer, version, mauvais conducteur, direct, diffusé, privilèges, conservation).');await db.close();
