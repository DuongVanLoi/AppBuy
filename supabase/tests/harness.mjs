// Dựng một PostgreSQL ngay trong Node (PGlite) kèm bản giả của phần auth/storage/cron mà Supabase có sẵn.
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const file = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const PLATFORM = `
  create role anon nologin; create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  -- Supabase cấp sẵn mọi quyền trên bảng mới cho app: mô phỏng để chắc chắn migration đã thu hồi
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, phone text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated; grant select, insert, update, delete on storage.objects to authenticated;
  create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
  create publication supabase_realtime;
  create schema net;
  create table net.sent (id bigint generated always as identity, url text, body jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$
    insert into net.sent (url, body) values (url, body) returning id $$;
  create schema cron;
  create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(a text, b text, c text) returns bigint language sql as $$
    insert into cron.job values (a, b, c) on conflict (jobname) do update set command = excluded.command; select 1::bigint $$;
`;

export async function start() {
  const db = await PGlite.create();
  await db.exec(PLATFORM);
  // PGlite không có pg_cron nên và pg_net nên bỏ đúng hai dòng cài tiện ích; mọi thứ khác chạy nguyên văn
  const setup = file('setup.sql').replace(/create extension if not exists pg_(cron|net);/g, '');
  await db.exec(setup).catch((e) => {
    const at = Number(e.position ?? 0);
    throw new Error(`setup.sql: ${e.message} ở gần: …${setup.slice(Math.max(0, at - 160), at + 60)}`);
  });
  await db.exec(setup); // chạy lại lần hai không được lỗi

  /** Chạy với tư cách một người dùng thật của app (vai trò authenticated / anon). */
  const as = (uid, sql, params = []) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? '']);
      await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
      return (await tx.query(sql, params)).rows;
    });
  const rpc = async (uid, fn, args = {}) => {
    const keys = Object.keys(args);
    const vals = keys.map((k) => args[k]);
    const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
    const rows = await as(uid, `select public.${fn}(${list}) as r`, vals);
    return rows[0]?.r;
  };
  const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  let n = 0;
  const user = async ({ admin = false, address = 'Hà Nội' } = {}) => {
    const id = randomUUID();
    n += 1;
    const num = String(n).padStart(3, '0');
    await db.query('insert into auth.users values ($1, $2)', [id, `84900000${num}`]);
    if (admin) await db.query('update profiles set is_admin = true where id = $1', [id]);
    const addressId = `A${n}`;
    if (address) {
      await rpc(id, 'save_address', { p: { id: addressId, name: `Khach ${n}`, phone: '0900000001', detail: 'So 1', ward: 'Phuong 1', province: address, isDefault: true } });
    }
    return { id, addressId, phone: `0900000${num}` };
  };
  return { db, as, rpc, one, user };
}
