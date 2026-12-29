import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PILOT_PGLITE||'/tmp/pilot-db-test/node_modules/@electric-sql/pglite/dist/index.js');
const db=new PGlite(),tables=['tv_pilot_records','tv_pilot_access','tv_pilot_audit','membres','profiles','staff_account_links','pointages','attendance_movements'];
await db.exec('create role anon;create role authenticated;create role service_role bypassrls;'+tables.map(t=>'create table public.'+t+'(id int primary key, data text);grant select,insert,update,delete on public.'+t+' to service_role;').join(''));
await db.exec(readFileSync(new URL('../supabase/migrations/20261229171830_pilot_sync_revision.sql',import.meta.url),'utf8'));
const revision=async()=> (await db.query('select revision from public.tv_pilot_sync_revision where singleton')).rows[0].revision;
await db.exec('set role service_role');let prior=await revision();
for(const table of tables){await db.exec('insert into public.'+table+' values(1,\'fixture\')');assert.notEqual(await revision(),prior,table);prior=await revision();}
await db.exec('begin;update public.tv_pilot_records set data=\'changed\' where id=1');assert.notEqual(await revision(),prior);await db.exec('rollback');assert.equal(await revision(),prior,'marker rolls back with data');
await db.exec('reset role;set role authenticated');await assert.rejects(db.query('select revision from public.tv_pilot_sync_revision'),/permission denied/);await assert.rejects(db.query("update public.tv_pilot_sync_revision set revision=gen_random_uuid()"),/permission denied/);
await db.exec('reset role;set role anon');await assert.rejects(db.query('select revision from public.tv_pilot_sync_revision'),/permission denied/);
await db.close();console.log('PASS: private revision, all eight sources, atomic rollback, anon/auth blocked.');
