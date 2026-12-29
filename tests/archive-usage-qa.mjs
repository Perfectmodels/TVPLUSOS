// Never connect this QA fixture to production. Fresh in-memory PostgreSQL only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const archive='00000000-0000-4000-8000-000000000001',subject='00000000-0000-4000-8000-000000000002',actor='00000000-0000-4000-8000-000000000003',unknown='00000000-0000-4000-8000-000000000004';
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key);
create table editorial_archives(id uuid primary key,rights text not null, archived_at timestamptz);create table production_subjects(id uuid primary key,archived_at timestamptz);
insert into auth.users values ('${actor}');insert into editorial_archives values ('${archive}','Usage antenne seulement',null);insert into production_subjects values ('${subject}',null);`);
await db.exec(await fs.readFile(new URL('../supabase/migrations/20261229165000_editorial_archive_usage.sql',import.meta.url),'utf8'));
const link=(a=archive,s=subject,p='Dossier de préparation')=>db.query('select link_editorial_archive_usage($1,$2,$3,$4)',[a,s,p,actor]);
await assert.rejects(link(archive,unknown));await assert.rejects(link(archive,subject,''));await link();
const stored=(await db.query('select * from editorial_archive_usage')).rows[0];assert.equal(stored.rights_snapshot,'Usage antenne seulement');assert.equal(stored.subject_id,subject);await assert.rejects(link());
await db.query("update editorial_archives set rights='' where id=$1",[archive]);await assert.rejects(link());
assert.equal((await db.query("select has_table_privilege('authenticated','public.editorial_archive_usage','SELECT') as allowed")).rows[0].allowed,false);
assert.equal((await db.query("select has_function_privilege('anon','public.link_editorial_archive_usage(uuid,uuid,text,uuid)','EXECUTE') as allowed")).rows[0].allowed,false);
console.log('OK: association documentaire, droits, non-duplication et privilèges testés sur PostgreSQL isolé.');await db.close();
