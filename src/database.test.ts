import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('migration enforces read-only production, TV projection, and idempotence', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql as $$
        select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
      $$;
      grant usage on schema auth to authenticated;
      create publication supabase_realtime;
    `);
    const migrations = new URL('../supabase/migrations/',import.meta.url);
    for (const migration of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()) {
      await db.exec(await readFile(new URL(migration,migrations),'utf8'));
    }
    const reader = '10000000-0000-0000-0000-000000000001';
    const tv = '10000000-0000-0000-0000-000000000002';
    await db.exec(`insert into auth.users values ('${reader}'),('${tv}');
      insert into public.sp_usuarios values ('${reader}','LEITOR',true),('${tv}','TV',true);
      set role service_role;`);
    const record = [{id:'0001',hash:'a'.repeat(64),bucket:0,data:{N_SERIE:'0001',CLIENTE:'cliente de teste',MODELO:'modelo de teste'}}];
    const ingest = (entries: unknown, date: string) => db.query<{changed:number}>(
      "select public.sp_receber_lote($1,'SOFAS',$2) as changed", [JSON.stringify(entries),date]);
    assert.equal((await ingest(record,'2026-12-01T15:00:00Z')).rows[0].changed,1);
    assert.equal((await ingest(record,'2026-12-01T15:00:00Z')).rows[0].changed,0);
    const old = [{...record[0],hash:'b'.repeat(64),data:{N_SERIE:'0001',CLIENTE:'antigo'}}];
    assert.equal((await ingest(old,'2026-12-01T14:59:00Z')).rows[0].changed,0);
    assert.equal((await db.query('select public.sp_registrar_kpi() as n')).rows[0].n,1);
    assert.equal((await db.query('select public.sp_registrar_kpi() as n')).rows[0].n,0);
    await db.exec(`reset role; set role anon;`);
    await assert.rejects(db.query('select * from public.sp_leitura'), /permission denied/);
    await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${reader}';`);
    assert.equal((await db.query("select data->>'CLIENTE' as client from public.sp_leitura")).rows[0].client,'cliente de teste');
    await assert.rejects(db.exec("delete from public.sp_espelho"), /permission denied/);
    await assert.rejects(ingest(record,'2026-12-01T16:00:00Z'), /permission denied/);
    await assert.rejects(db.exec(`insert into public.sp_preferencias_usuario(user_id) values ('${tv}')`), /row-level security/);
    await db.exec(`set request.jwt.claim.sub='${tv}';`);
    assert.equal((await db.query("select data->>'CLIENTE' as client from public.sp_leitura")).rows[0].client,null);
    assert.equal((await db.query('select * from public.sp_kpi_diario')).rows.length,0);
    await db.exec(`reset role; update public.sp_usuarios set ativo=false where user_id='${tv}'; set role authenticated;`);
    assert.equal((await db.query('select id from public.sp_leitura')).rows.length,0);
  } finally {
    await db.close();
  }
});
