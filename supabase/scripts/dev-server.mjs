// Máy chủ thử trên máy: nói cùng giao thức với Supabase nhưng chạy PostgreSQL trong bộ nhớ, tắt là mất dữ liệu.
// Dùng để thử app với đúng các hàm SQL mà không cần tài khoản Supabase. KHÔNG dùng cho người dùng thật.
//   npm run backend:dev        → http://127.0.0.1:54321, OTP luôn là 123456
//   0900000000 là quản trị viên. Không có cập nhật tức thì (Realtime), app tự tải lại mỗi phút.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { start } from '../tests/harness.mjs';

const PORT = 54321;
const OTP = '123456';
const ADMIN = '84900000000';
const t = await start();
const files = new Map();
// Kho ảnh trên máy chỉ có http, nên riêng ở đây nới điều kiện https của private.media
const { def } = await t.one(`select pg_get_functiondef('private.media(text)'::regprocedure) as def`);
await t.db.exec(def.replace('^https://', '^https?://'));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (id, phone) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated' })}.dev`,
    refresh_token: id, token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id, phone, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
};
const userOf = (req) => {
  try {
    return JSON.parse(Buffer.from((req.headers.authorization ?? '').split('.')[1], 'base64url').toString()).sub ?? null;
  } catch {
    return null;
  }
};

async function handle(req, url, body) {
  const json = () => JSON.parse(body.toString() || '{}');
  if (url.pathname === '/auth/v1/otp') return [200, {}];
  if (url.pathname === '/auth/v1/verify') {
    const { phone, token } = json();
    if (token !== OTP) return [403, { code: 'otp_expired', msg: 'Token has expired or is invalid' }];
    const p = String(phone).replace('+', '');
    let u = await t.one('select id from auth.users where phone = $1', [p]);
    if (!u) {
      u = { id: randomUUID() };
      await t.db.query('insert into auth.users values ($1, $2)', [u.id, p]);
      if (p === ADMIN) await t.db.query('update profiles set is_admin = true where id = $1', [u.id]);
    }
    return [200, session(u.id, p)];
  }
  if (url.pathname === '/auth/v1/token') {
    const u = await t.one('select id, phone from auth.users where id::text = $1', [json().refresh_token]);
    return u ? [200, session(u.id, u.phone)] : [400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }];
  }
  if (url.pathname === '/auth/v1/logout') return [204];
  const fn = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
  if (fn) {
    try {
      return [200, (await t.rpc(userOf(req), fn, json())) ?? null];
    } catch (e) {
      console.log(`${fn}: ${e.code} ${e.message}`);
      return [e.code === '42501' ? 401 : 400, { code: e.code, message: e.message }];
    }
  }
  const path = url.pathname.match(/^\/storage\/v1\/object\/media\/(.+)$/)?.[1];
  if (path && req.method === 'POST') {
    try {
      await t.as(userOf(req), `insert into storage.objects (bucket_id, name) values ('media', $1)`, [path]);
    } catch (e) {
      return [403, { statusCode: '403', message: e.message }];
    }
    files.set(path, { body, type: req.headers['content-type'] });
    return [200, { Id: randomUUID(), Key: `media/${path}` }];
  }
  // Liệt kê và xóa ảnh của mình (khi xóa tài khoản), theo đúng quyền trên storage.objects
  if (url.pathname === '/storage/v1/object/list/media') {
    const rows = await t.as(userOf(req), `select name from storage.objects where bucket_id = 'media' and name like $1`, [`${json().prefix}/%`]);
    return [200, rows.map((r) => ({ name: r.name.split('/').pop() }))];
  }
  if (url.pathname === '/storage/v1/object/media' && req.method === 'DELETE') {
    const rows = await t.as(userOf(req), `delete from storage.objects where bucket_id = 'media' and name = any ($1) returning name`, [json().prefixes]);
    for (const r of rows) files.delete(r.name);
    return [200, rows];
  }
  return [404, { message: 'not found' }];
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] ?? '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  const file = files.get(url.pathname.replace('/storage/v1/object/public/media/', ''));
  if (file) return res.writeHead(200, { 'Content-Type': file.type }).end(file.body);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try {
    const [status, data] = await handle(req, url, Buffer.concat(chunks));
    if (status === 204) return res.writeHead(204).end();
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: 'server error' }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Máy chủ thử: http://127.0.0.1:${PORT} · OTP ${OTP}`));
setInterval(() => t.db.exec('select private.run_due_jobs()').catch(console.error), 60_000);
