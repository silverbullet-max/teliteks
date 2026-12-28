/* =====================================================================
   Backend TeliTeks untuk Vercel (Node.js) dengan basis data Turso.
   Dokumen, bukti bayar, dan laporan ikut disimpan di basis data dalam potongan 1,5 MB,
   karena Vercel membatasi satu permintaan 4,5 MB.
   Rahasia: ADMIN_PASSWORD (wajib), TURSO_* (dari integrasi Turso), MIDTRANS_SERVER_KEY (opsional)
   Harga, kuota, status, dan hak akses selalu diputuskan di sini, tidak pernah dari browser.
   ===================================================================== */
import { DEFAULT_SETTINGS, DEFAULT_TESTIMONIALS } from './defaults.js';
import { openDb } from './db.js';

const HOUR = 36e5, DAY = 864e5, PART = 1.5 * 1048576, UNPAID_HOURS = 24;
const CLOSED = ['ditolak', 'dibatalkan'], WORKING = ['dibayar', 'antrean', 'diproses'];
const LABEL = { menunggu_pembayaran: 'Menunggu Pembayaran', menunggu_verifikasi: 'Menunggu Verifikasi Pembayaran', dibayar: 'Pembayaran Diterima', antrean: 'Dalam Antrean Pengecekan', diproses: 'Sedang Diproses', selesai: 'Selesai', ditolak: 'Pesanan Ditolak', dibatalkan: 'Pesanan Dibatalkan' };
const MAGIC = { pdf: [0x25, 0x50, 0x44, 0x46], docx: [0x50, 0x4B, 3, 4], doc: [0xD0, 0xCF, 0x11, 0xE0] };
const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword' };
const isLive = o => o.status !== 'selesai' && !CLOSED.includes(o.status);
const LIVE = "status NOT IN ('ditolak','dibatalkan')";

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (x, status = 200, headers = {}) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const enc = s => new TextEncoder().encode(s);
const sha = async (s, alg = 'SHA-256') => hex(await crypto.subtle.digest(alg, enc(s)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const nameKey = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
const str = (v, min, max, what) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim() : ''; if (s.length < min || s.length > max) throw new Fail(400, `${what} harus ${min} sampai ${max} karakter.`); return s; };
const int = (v, min, max, what) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new Fail(400, `${what} harus angka ${min} sampai ${max}.`); return n; };
const body = async req => { try { const t = await req.text(); if (t.length > 1.5e6) throw 0; return t ? JSON.parse(t) : {}; } catch { throw new Fail(400, 'Data tidak terbaca.'); } };
const head = (req, k) => { try { const v = req.headers.get(k); return v ? JSON.parse(decodeURIComponent(v)) : {}; } catch { throw new Fail(400, 'Data tidak terbaca.'); } };

/* ---------- notifikasi perangkat (Web Push, RFC 8291 dan 8292) ---------- */
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const EC = { name: 'ECDH', namedCurve: 'P-256' }, ES = { name: 'ECDSA', namedCurve: 'P-256' };
let vapidKeys;
const vapid = env => vapidKeys ||= (async () => { // pasangan kunci dibuat sekali, otomatis
  if (!await metaOf(env, 'vapid')) { const k = await crypto.subtle.generateKey(ES, true, ['sign', 'verify']); await env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('vapid', ?)").bind(JSON.stringify({ pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) })).run(); }
  const v = JSON.parse(await metaOf(env, 'vapid')); return { pub: v.pub, key: await crypto.subtle.importKey('jwk', v.jwk, ES, false, ['sign']) };
})().catch(e => { vapidKeys = null; throw e; });
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
/* Hanya layanan push resmi, supaya server tidak bisa disuruh menghubungi alamat sembarangan. */
function pushHost(env, url) { let u; try { u = new URL(url); } catch { return false; } if (env.PUSH_TEST_ORIGIN && u.origin === env.PUSH_TEST_ORIGIN) return true; return u.protocol === 'https:' && !u.port && (['fcm.googleapis.com', 'jmt17.google.com', 'web.push.apple.com'].includes(u.hostname) || /\.(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname)); }
async function sendPush(env, sub, data, contact) {
  const v = await vapid(env), part = x => b64(enc(JSON.stringify(x))), jwt = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: contact })}`;
  const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc(jwt))), ua = unb64(sub.p256dh), me = await crypto.subtle.generateKey(EC, true, ['deriveBits']), mine = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, EC, false, []) }, me.privateKey, 256)), ikm = await hkdf(unb64(sub.auth), shared, join(enc('WebPush: info\0'), ua, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, enc('Content-Encoding: nonce\0'), 12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc(JSON.stringify(data)), new Uint8Array([2]))));
  return fetch(sub.endpoint, { method: 'POST', redirect: 'manual', headers: { authorization: `vapid t=${jwt}.${sig}, k=${v.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high' }, body: join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, ct) });
}
async function notifyCustomer(env, id, text) {
  const subs = (await env.DB.prepare('SELECT * FROM push WHERE order_id = ?').bind(id).all()).results; if (!subs.length) return; const s = await settingsOf(env);
  await Promise.all(subs.map(async x => { try { const r = await sendPush(env, x, { title: s.siteName, body: `${text} (${id})`, url: '/#/pesanan/' + id, tag: id }, s.email ? 'mailto:' + s.email : 'https://wa.me/' + s.wa); if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM push WHERE endpoint = ?').bind(x.endpoint).run(); else if (r.status >= 400) console.error('push', r.status); } catch (e) { console.error('push', e.message); } }));
}

/* ---------- basis data ---------- */
let ready;
const setup = env => ready ||= (async () => {
  try { if (await metaOf(env, 'skema') === '1') return; } catch { /* tabel belum ada */ }
  await env.DB.batch([
    'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, token TEXT NOT NULL, name_key TEXT NOT NULL, status TEXT NOT NULL, offer INTEGER NOT NULL, price INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS orders_name ON orders (name_key)',
    'CREATE INDEX IF NOT EXISTS orders_status ON orders (status)',
    'CREATE TABLE IF NOT EXISTS testimonials (id TEXT PRIMARY KEY, order_id TEXT UNIQUE, approved INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS notices (id TEXT PRIMARY KEY, dest TEXT NOT NULL, order_id TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS notices_dest ON notices (dest, at)',
    'CREATE TABLE IF NOT EXISTS push (order_id TEXT NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (order_id, endpoint))',
    'CREATE TABLE IF NOT EXISTS files (k TEXT PRIMARY KEY, up TEXT NOT NULL UNIQUE, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, parts INTEGER NOT NULL, exp INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS parts (up TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (up, n))',
    'CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)'
  ].map(q => env.DB.prepare(q)));
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('secret', ?)").bind(rand(32)),
    env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('sapu', '0')"),
    env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('rev', '1')"),
    env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('settings', ?)").bind(JSON.stringify(DEFAULT_SETTINGS)),
    ...DEFAULT_TESTIMONIALS.map(t => env.DB.prepare("INSERT OR IGNORE INTO testimonials (id, approved, at, data) SELECT ?, 1, ?, ? WHERE NOT EXISTS (SELECT 1 FROM meta WHERE k = 'skema')").bind(t.id, t.at, JSON.stringify(t))),
    env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('skema', '1')")
  ]);
})().catch(e => { ready = null; throw e; });
const metaOf = async (env, k) => (await env.DB.prepare('SELECT v FROM meta WHERE k = ?').bind(k).first())?.v;
let secretMemo; const secretOf = async env => secretMemo ||= await metaOf(env, 'secret');
const settingsOf = async env => ({ ...DEFAULT_SETTINGS, ...JSON.parse(await metaOf(env, 'settings') || '{}') });
const bump = env => env.DB.prepare("UPDATE meta SET v = CAST(v AS INTEGER) + 1 WHERE k = 'rev'");
const notice = (env, dest, id, text) => env.DB.prepare('INSERT INTO notices (id, dest, order_id, text, at) VALUES (?, ?, ?, ?, ?)').bind(rand(8), dest, id, text.slice(0, 400), Date.now());

const toOrder = r => { const d = JSON.parse(r.data); return { ...d, id: r.id, token: r.token, status: r.status, offer: !!r.offer, price: r.price, discount: d.subtotal - r.price, createdAt: r.created_at, updatedAt: r.updated_at, rev: r.rev }; };
const orderOf = async (env, id) => { const r = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(String(id)).first(); return r && toOrder(r); };
/* Simpan dengan penjaga versi, sehingga dua perubahan bersamaan tidak saling menimpa. */
async function save(env, o, extra = [], tell = '') { // tell: kabar untuk pelanggan pesanan ini
  const { id, token, status, offer, price, discount, createdAt, updatedAt, rev, ...data } = o, t = Date.now();
  const r = await env.DB.prepare('UPDATE orders SET status = ?, updated_at = ?, rev = rev + 1, data = ? WHERE id = ? AND rev = ?').bind(status, t, JSON.stringify(data), id, rev).run();
  if (!r.meta.changes) throw new Fail(409, 'Pesanan ini baru saja berubah. Muat ulang, lalu coba lagi.');
  await env.DB.batch([bump(env), ...extra, ...(tell ? [notice(env, o.id, o.id, tell)] : [])]); o.rev++; o.updatedAt = t;
  if (tell) env.ctx.waitUntil(notifyCustomer(env, o.id, tell)); return o;
}
const log = (o, by, text, internal) => o.log.push({ at: Date.now(), by, text, ...(internal && { internal: true }) });
const move = (o, status, by, text) => { o.status = status; if (status !== 'selesai') o.doneAt = null; log(o, by, text || LABEL[status]); };

/* Yang boleh dilihat pelanggan: tanpa catatan internal dan data tagihan gateway. */
async function forCustomer(env, o) {
  const { rev, ...v } = o, p = { ...o.payment }; p.proof = p.proof ? { name: p.proof.name } : null; delete p.charges;
  const out = { ...v, payment: p, charged: !!o.payment.charges?.length, log: o.log.filter(l => !l.internal), result: o.status === 'selesai' ? o.result : null };
  if (WORKING.includes(o.status)) { const q = await env.DB.prepare("SELECT COUNT(*) total, SUM(json_extract(data, '$.dueAt') <= ?) pos FROM orders WHERE status IN ('dibayar','antrean','diproses')").bind(o.dueAt).first(); out.queue = { pos: q.pos || 1, total: q.total }; }
  return out;
}

/* ---------- keamanan ---------- */
async function limit(env, req, name, max, seconds, key) {
  const now = Date.now(), who = key ?? await sha((req.headers.get('x-real-ip') || 'lokal') + await secretOf(env));
  const r = await env.DB.prepare('INSERT INTO hits (k, n, exp) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN exp < ?3 THEN 1 ELSE n + 1 END, exp = CASE WHEN exp < ?3 THEN ?2 ELSE exp END RETURNING n').bind(`${name}:${who}`, now + seconds * 1000, now).first();
  if (r.n > max) throw new Fail(429, 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.');
}
const sign = async (env, exp) => sha(`${exp}.${await secretOf(env)}.${env.ADMIN_PASSWORD}`); // ganti password = semua sesi berakhir
const COOKIE = '__Host-teliteks';
async function isAdmin(env, req) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]{64})`).exec(req.headers.get('cookie') || '');
  return !!m && !!env.ADMIN_PASSWORD && +m[1] > Date.now() && same(m[2], await sign(env, m[1]));
}
const needAdmin = async (env, req) => { if (!await isAdmin(env, req)) throw new Fail(401, 'Sesi admin berakhir. Masuk lagi.'); };
async function owned(env, req, id) { // pelanggan: harus memegang token pesanan
  const o = await orderOf(env, id), t = req.headers.get('x-order-token') || ''; if (!o || !same(o.token, t)) throw new Fail(404, 'Pesanan tidak ditemukan.'); return o;
}

/* ---------- berkas ---------- */
/* Unggahan berpotongan: browser mengirim tiap potongan ke /api/uploads/{kode acak}/{nomor},
   lalu kodenya disebut saat membuat pesanan atau menyimpan hasil. Sisa yang tidak dipakai dihapus dalam 2 jam. */
async function rawBody(req, max, label) {
  if (+req.headers.get('content-length') > max) throw new Fail(413, `Ukuran ${label} terlalu besar.`);
  const b = await req.arrayBuffer(); if (!b.byteLength) throw new Fail(400, 'Berkas kosong.'); if (b.byteLength > max) throw new Fail(413, `Ukuran ${label} terlalu besar.`); return b;
}
async function putPart(env, req, up, n) {
  if (!/^[0-9a-f]{32}$/.test(up) || !/^\d{1,2}$/.test(n || '')) throw new Fail(400, 'Unggahan tidak valid.'); if (!await isAdmin(env, req)) await limit(env, req, 'unggah', 150, 3600);
  if (await env.DB.prepare('SELECT 1 x FROM files WHERE up = ?').bind(up).first()) throw new Fail(409, 'Unggahan ini sudah dipakai.');
  const b = await rawBody(req, PART, 'potongan'); await env.DB.prepare('INSERT OR REPLACE INTO parts (up, n, at, data) VALUES (?, ?, ?, ?)').bind(up, +n, Date.now(), new Uint8Array(b)).run(); return json({ ok: true });
}
async function takeUpload(env, up, maxMB) {
  if (!/^[0-9a-f]{32}$/.test(String(up))) throw new Fail(400, 'Berkas belum diunggah.');
  const l = (await env.DB.prepare('SELECT n, length(data) len FROM parts WHERE up = ? ORDER BY n').bind(up).all()).results, size = l.reduce((a, x) => a + x.len, 0);
  if (!l.length || l.some((x, i) => x.n !== i) || await env.DB.prepare('SELECT 1 x FROM files WHERE up = ?').bind(up).first()) throw new Fail(400, 'Unggahan belum lengkap. Coba unggah lagi.'); if (size > maxMB * 1048576) throw new Fail(413, `Ukuran berkas melebihi ${maxMB} MB.`);
  return { up, size, parts: l.length, head: new Uint8Array((await env.DB.prepare('SELECT substr(data, 1, 16) h FROM parts WHERE up = ? AND n = 0').bind(up).first()).h) };
}
const starts = (u, m) => m.every((x, i) => u[i] === x);
const imageType = b => { const u = new Uint8Array(b, 0, Math.min(12, b.byteLength)), a = String.fromCharCode(...u); return starts(u, [0x89, 0x50, 0x4E, 0x47]) ? 'image/png' : starts(u, [0xFF, 0xD8, 0xFF]) ? 'image/jpeg' : a.startsWith('RIFF') && a.slice(8) === 'WEBP' ? 'image/webp' : ''; };
const fileName = v => str(String(v || '').replace(/[\\/:*?"<>|]/g, '-'), 1, 180, 'Nama berkas');
/* Berkas dicatat dengan masa simpan. Mengganti berkas menghapus potongan yang lama. */
const attach = (env, kind, id, u, name, type, days) => { const k = `${kind}:${id}`; return [
  env.DB.prepare('DELETE FROM parts WHERE up IN (SELECT up FROM files WHERE k = ?)').bind(k),
  env.DB.prepare('INSERT OR REPLACE INTO files (k, up, name, type, size, parts, exp) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(k, u.up, name, type, u.size, u.parts, Date.now() + days * DAY)]; };
const detach = (env, id, kinds) => kinds.flatMap(x => { const k = `${x}:${id}`; return [env.DB.prepare('DELETE FROM parts WHERE up IN (SELECT up FROM files WHERE k = ?)').bind(k), env.DB.prepare('DELETE FROM files WHERE k = ?').bind(k)]; });
const dropFiles = async (env, id, kinds) => { if (kinds.length) await env.DB.batch(detach(env, id, kinds)); };
async function sendFile(env, req, kind, id) {
  const f = await env.DB.prepare('SELECT * FROM files WHERE k = ? AND exp > ?').bind(`${kind}:${id}`, Date.now()).first(), n = +(new URL(req.url).searchParams.get('part') || 0), p = f && await env.DB.prepare('SELECT data FROM parts WHERE up = ? AND n = ?').bind(f.up, n).first(); if (!p) throw new Fail(404, 'Berkas sudah tidak tersedia.');
  return new Response(new Uint8Array(p.data), { headers: { 'content-type': f.parts > 1 ? 'application/octet-stream' : f.type, 'x-parts': String(f.parts), 'x-type': f.type, 'content-disposition': `${kind === 'proof' ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}

/* ---------- harga dan kuota pelanggan baru ---------- */
const quotaLeft = async (env, s) => { const f = s.offer; if (!f.on || f.price >= s.packages[0].price) return 0; const r = await env.DB.prepare(`SELECT COUNT(DISTINCT name_key) n FROM orders WHERE offer = 1 AND ${LIVE}`).first(); return Math.max(0, f.quota - r.n); };
async function quote(env, name) {
  const s = await settingsOf(env), f = s.offer, base = s.packages[0].price, k = nameKey(name), left = await quotaLeft(env, s), on = f.on && f.price < base;
  const m = await env.DB.prepare(`SELECT COUNT(*) n, COALESCE(SUM(offer), 0) used FROM orders WHERE name_key = ? AND ${LIVE}`).bind(k).first();
  const ok = on && (m.used ? m.used < f.times : left > 0 && !m.n);
  return { ok, left, used: m.used, base, price: ok ? f.price : base, times: f.times, quota: f.quota, chance: m.used + 1 };
}

async function createOrder(env, req) {
  await limit(env, req, 'pesan', 20, 3600);
  const s = await settingsOf(env), h = await body(req), name = str(String(h.name || '').replace(/\s+/g, ' '), 2, 60, 'Nama pemesan'), fn = fileName(h.fileName), ext = fn.split('.').pop().toLowerCase();
  if (h.consent !== true) throw new Fail(400, 'Persetujuan diperlukan sebelum dokumen diproses.');
  if (!s.formats.includes(ext)) throw new Fail(400, `Format .${ext.slice(0, 8)} tidak diterima.`);
  const u = await takeUpload(env, h.upload, s.maxMB); if (!starts(u.head, MAGIC[ext])) throw new Fail(400, 'Isi berkas tidak sesuai formatnya. Simpan ulang dokumen lalu coba lagi.');
  const p = s.packages[0], f = s.offer, t = Date.now(), d = new Date(t + 7 * HOUR), A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const id = `TT-${d.toISOString().slice(2, 10).replace(/-/g, '')}-` + [...crypto.getRandomValues(new Uint8Array(6))].map(b => A[b % 32]).join('');
  const data = { name, docName: fn.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Dokumen', packageId: p.id, packageName: p.name, subtotal: p.price, eta: p.eta, dueAt: null, note: '', file: { name: fn, size: u.size, deletedAt: null }, consentAt: t, payment: { state: 'unpaid', methodId: '', method: '', amount: 0, proof: null, submittedAt: null, verifiedAt: null, note: '' }, result: null, doneAt: null, log: [{ at: t, by: 'Pelanggan', text: 'Pesanan dibuat' }] };
  /* Kuota diperiksa di dalam satu perintah INSERT, jadi dua pesanan bersamaan tidak bisa melewati batas. */
  const mine = `(SELECT COUNT(*) FROM orders WHERE name_key = ?3 AND offer = 1 AND ${LIVE})`;
  await env.DB.batch([env.DB.prepare(`INSERT INTO orders (id, token, name_key, status, offer, price, created_at, updated_at, rev, data)
    SELECT ?1, ?2, ?3, 'menunggu_pembayaran', o, CASE o WHEN 1 THEN ?4 ELSE ?5 END, ?6, ?6, 1, ?7 FROM (SELECT CASE WHEN ?8 = 1 AND (
      (${mine} > 0 AND ${mine} < ?9) OR (NOT EXISTS (SELECT 1 FROM orders WHERE name_key = ?3 AND ${LIVE}) AND (SELECT COUNT(DISTINCT name_key) FROM orders WHERE offer = 1 AND ${LIVE}) < ?10)
    ) THEN 1 ELSE 0 END AS o)`).bind(id, rand(24), nameKey(name), f.price, p.price, t, JSON.stringify(data), f.on && f.price < p.price ? 1 : 0, f.times, f.quota), ...attach(env, 'doc', id, u, fn, MIME[ext], 60), bump(env), notice(env, 'admin', id, `Pesanan baru dari ${name}.`)]);
  return json(await forCustomer(env, await orderOf(env, id)), 201);
}

async function submitProof(env, req, o) {
  if (o.status !== 'menunggu_pembayaran') throw new Fail(409, 'Pesanan ini tidak sedang menunggu pembayaran.');
  await limit(env, req, 'bukti', 10, 3600, o.id);
  const h = head(req, 'x-proof'), m = (await settingsOf(env)).methods.find(x => x.active && x.id === h.methodId); if (!m) throw new Fail(400, 'Metode pembayaran tidak tersedia.');
  const amount = int(h.amount, 1, 1e9, 'Nominal'), buf = await rawBody(req, PART, 'gambar'), type = imageType(buf); if (!type) throw new Fail(400, 'Gunakan gambar PNG, JPG, atau WEBP.');
  const up = rand(16); await env.DB.batch([env.DB.prepare('INSERT INTO parts (up, n, at, data) VALUES (?, 0, ?, ?)').bind(up, Date.now(), new Uint8Array(buf)), ...attach(env, 'proof', o.id, { up, size: buf.byteLength, parts: 1 }, 'bukti-' + o.id + '.' + type.slice(6), type, 365)]);
  Object.assign(o.payment, { state: 'pending', methodId: m.id, method: m.name, amount, proof: { name: 'bukti-' + o.id }, submittedAt: Date.now(), note: '' });
  move(o, 'menunggu_verifikasi', 'Pelanggan', 'Bukti pembayaran diunggah');
  return save(env, o, [notice(env, 'admin', o.id, `${o.name} mengunggah bukti pembayaran.`)]);
}

/* ---------- Midtrans Snap ---------- */
const mid = env => { const live = String(env.MIDTRANS_PRODUCTION) === 'true', sub = live ? '' : 'sandbox.'; return { live, snap: env.MIDTRANS_SNAP_URL || `https://app.${sub}midtrans.com/snap/v1`, api: env.MIDTRANS_API_URL || `https://api.${sub}midtrans.com/v2`, headers: { authorization: 'Basic ' + btoa(env.MIDTRANS_SERVER_KEY + ':'), 'content-type': 'application/json', accept: 'application/json' } }; };
const gatewayOf = (env, s) => ({ ready: !!env.MIDTRANS_SERVER_KEY && s.gateway.on, connected: !!env.MIDTRANS_SERVER_KEY, production: String(env.MIDTRANS_PRODUCTION) === 'true', name: s.gateway.name });
async function createCharge(env, req, o) {
  const s = await settingsOf(env); if (!gatewayOf(env, s).ready) throw new Fail(503, 'Pembayaran otomatis belum aktif. Pakai QRIS dan unggah bukti.');
  if (o.status !== 'menunggu_pembayaran') throw new Fail(409, 'Pesanan ini tidak sedang menunggu pembayaran.');
  await limit(env, req, 'bayar', 10, 3600, o.id);
  const list = o.payment.charges || [], last = list.at(-1); if (last && Date.now() - last.at < 50 * 6e4) return { checkoutUrl: last.url };
  const m = mid(env), origin = new URL(req.url).origin, oid = `${o.id}-${list.length + 1}`, pay = String(env.MIDTRANS_PAYMENTS ?? 'other_qris,gopay').split(',').map(x => x.trim()).filter(Boolean);
  const r = await fetch(m.snap + '/transactions', { method: 'POST', headers: { ...m.headers, ...(origin.startsWith('https:') && { 'x-override-notification': origin + '/api/webhooks/midtrans' }) }, body: JSON.stringify({
    transaction_details: { order_id: oid, gross_amount: o.price }, item_details: [{ id: o.packageId, name: o.packageName.slice(0, 50), price: o.price, quantity: 1 }], customer_details: { first_name: o.name },
    ...(pay.length && { enabled_payments: pay }), expiry: { unit: 'minutes', duration: 60 }, callbacks: { finish: `${origin}/#/bayar/${o.id}` } }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !/^https:\/\//.test(j.redirect_url || '')) { console.error('Midtrans', r.status, JSON.stringify(j.error_messages || '')); throw new Fail(502, 'Midtrans belum bisa membuat tagihan. Pakai QRIS dan unggah bukti.'); }
  o.payment.charges = [...list, { oid, url: j.redirect_url, at: Date.now() }]; log(o, 'Sistem', 'Tagihan Midtrans dibuat', true); await save(env, o); return { checkoutUrl: j.redirect_url };
}
/* Status diambil langsung dari Midtrans, jadi isi webhook saja tidak pernah cukup untuk melunasi pesanan. */
async function settle(env, oid) {
  const m = mid(env), r = await fetch(`${m.api}/${encodeURIComponent(oid)}/status`, { headers: m.headers }), tx = await r.json().catch(() => ({}));
  if (tx.order_id !== oid || !(tx.transaction_status === 'settlement' || (tx.transaction_status === 'capture' && tx.fraud_status === 'accept'))) return false;
  for (let i = 0; i < 3; i++) {
    const o = await orderOf(env, oid.replace(/-\d+$/, '')); if (!o || !o.payment.charges?.some(c => c.oid === oid)) return false;
    if (o.payment.charges.some(c => c.oid === oid && c.paid)) return true;
    const paid = Math.round(+tx.gross_amount), t = Date.now(), how = `Midtrans${tx.payment_type ? ' · ' + String(tx.payment_type).slice(0, 24) : ''}`; o.payment.charges.find(c => c.oid === oid).paid = t;
    const msg = CLOSED.includes(o.status) ? `${o.name} membayar pesanan yang sudah ditutup. Kembalikan dananya atau buka lagi pesanannya.` : o.payment.state === 'verified' ? `${o.name} membayar dua kali. Kembalikan salah satunya.` : paid !== o.price ? `Nominal Midtrans untuk ${o.name} tidak sama dengan tagihan.` : '';
    if (msg) log(o, 'Sistem', msg, true);
    else { Object.assign(o.payment, { state: 'verified', methodId: 'gateway', method: how, amount: paid, submittedAt: t, verifiedAt: t, note: '' }); o.dueAt = t + o.eta * HOUR; move(o, 'dibayar', 'Sistem', 'Pembayaran lunas lewat ' + how); }
    try { await save(env, o, [notice(env, 'admin', o.id, msg || `${o.name} membayar lewat ${how}.`)], msg ? '' : 'Pembayaranmu diterima. Dokumen akan masuk antrean.'); return !msg; } catch (e) { if (e.status !== 409) throw e; }
  }
  throw new Fail(503, 'Coba lagi.');
}
async function webhook(env, req) {
  if (!env.MIDTRANS_SERVER_KEY) throw new Fail(404, 'Tidak ditemukan.');
  const n = await body(req), ok = await sha(`${n.order_id}${n.status_code}${n.gross_amount}${env.MIDTRANS_SERVER_KEY}`, 'SHA-512');
  if (!same(ok, String(n.signature_key || ''))) throw new Fail(403, 'Tanda tangan tidak cocok.');
  if (/^TT-\d{6}-[A-Z2-9]{6}-\d+$/.test(n.order_id)) await settle(env, n.order_id);
  return json({ ok: true });
}

/* ---------- admin ---------- */
const PARTS = ['internet', 'publikasi', 'tugas'];
const partsOf = p => { const o = {}; for (const k of PARTS) if (p?.[k] !== undefined && p[k] !== null && p[k] !== '') o[k] = int(p[k], 0, 100, 'Rincian sumber'); return Object.keys(o).length ? o : null; };
const metaOfReport = m => m ? { pages: m.pages ? int(m.pages, 1, 1e5, 'Halaman') : undefined, words: m.words ? int(m.words, 1, 1e8, 'Kata') : undefined, flags: int(m.flags || 0, 0, 999, 'Tanda'), filters: (m.filters || []).slice(0, 5).map(x => String(x).slice(0, 40)), sources: (m.sources || []).slice(0, 8).filter(x => PARTS.includes(x.kind)).map(x => ({ kind: x.kind, name: String(x.name).slice(0, 120), pct: String(x.pct).slice(0, 6) })) } : null;
function allowed(o) {
  const out = []; if (o.payment.state === 'verified') { out.push('dibayar', 'antrean', 'diproses'); if (o.result?.report && !o.result.report.deletedAt) out.push('selesai'); } else { out.push('menunggu_pembayaran'); if (o.payment.proof) out.push('menunggu_verifikasi'); }
  return [...out, ...CLOSED].filter(s => s !== o.status);
}
const orderActions = {
  async approve(env, o, b) {
    if (o.payment.state !== 'pending' || CLOSED.includes(o.status)) throw new Fail(409, 'Tidak ada bukti yang menunggu verifikasi.'); const note = str(b.note || '', 0, 300, 'Catatan');
    Object.assign(o.payment, { state: 'verified', verifiedAt: Date.now(), note }); o.dueAt = Date.now() + o.eta * HOUR; move(o, 'dibayar', 'Admin', 'Pembayaran disetujui' + (note ? ': ' + note : '')); return 'Pembayaranmu diterima. Dokumen akan masuk antrean.';
  },
  async reject(env, o, b) { if (o.payment.state !== 'pending' || CLOSED.includes(o.status)) throw new Fail(409, 'Tidak ada bukti yang menunggu verifikasi.'); const note = str(b.note, 1, 300, 'Alasan'); Object.assign(o.payment, { state: 'rejected', note }); move(o, 'menunggu_pembayaran', 'Admin', 'Bukti pembayaran ditolak: ' + note); return 'Bukti pembayaran belum sesuai: ' + note; },
  async status(env, o, b) {
    if (!allowed(o).includes(b.status)) throw new Fail(400, 'Perubahan status ini tidak diizinkan.'); const note = str(b.note || '', CLOSED.includes(b.status) ? 1 : 0, 300, 'Catatan');
    if (b.status === 'menunggu_verifikasi') o.payment.state = 'pending'; if (CLOSED.includes(b.status)) o.closedNote = note;
    move(o, b.status, 'Admin', LABEL[b.status] + (note ? ': ' + note : '')); if (b.status === 'selesai') o.doneAt = Date.now(); return `Status pesanan: ${LABEL[b.status]}.` + (note ? ' ' + note : '');
  },
  async due(env, o, b) { const t = int(b.at, Date.now(), Date.now() + 366 * DAY, 'Estimasi'); o.dueAt = t; log(o, 'Admin', 'Estimasi selesai diubah'); return 'Estimasi selesai pesananmu diperbarui.'; },
  async log(env, o, b) { log(o, 'Admin', str(b.text, 1, 120, 'Catatan'), true); return ''; }
};
async function saveResult(env, req, o) {
  if (o.payment.state !== 'verified' || CLOSED.includes(o.status)) throw new Fail(409, 'Pembayaran belum diverifikasi.');
  const h = await body(req), s = await settingsOf(env), similarity = int(h.similarity, 0, 100, 'Similarity'), checkedAt = int(h.checkedAt, 1, Date.now() + 6e4, 'Tanggal pemeriksaan'), note = str(h.note || '', 0, 1000, 'Catatan'), parts = partsOf(h.parts);
  let report = o.result?.report, meta = o.result?.meta || null;
  let files = []; if (h.fileName) { const u = await takeUpload(env, h.upload, 24); if (!starts(u.head, MAGIC.pdf)) throw new Fail(400, 'Laporan harus PDF.'); report = { name: fileName(h.fileName), size: u.size }; meta = metaOfReport(h.meta); files = attach(env, 'report', o.id, u, report.name, MIME.pdf, s.retentionReport + 1); }
  if (!report || report.deletedAt) throw new Fail(400, 'Laporan PDF belum diunggah.');
  o.result = { similarity, parts, meta, checkedAt, note, report }; let msg = '';
  if (h.finish) { move(o, 'selesai', 'Admin', 'Laporan diunggah dan pesanan selesai'); o.doneAt = Date.now(); msg = 'Laporan pemeriksaan sudah bisa diunduh.'; } else log(o, 'Admin', 'Draf hasil disimpan', true);
  return save(env, o, files, msg);
}

/* Setiap pengaturan diperiksa satu per satu. Kunci yang tidak dikenal diabaikan. */
const image = v => { if (!v) return ''; if (typeof v !== 'string' || v.length > 6e5 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) throw new Fail(400, 'Gambar tidak valid atau terlalu besar.'); return v; };
const time = v => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Fail(400, 'Jam tidak valid.'); return v; };
const CLEAN = {
  siteName: v => str(v, 1, 40, 'Nama website'), tagline: v => str(v, 1, 120, 'Tagline'), infoText: v => str(v, 1, 400, 'Teks informasi'), logo: image,
  wa: v => { if (!/^628\d{7,12}$/.test(v)) throw new Fail(400, 'Nomor WhatsApp tidak valid.'); return v; }, email: v => { const s = str(v, 0, 120, 'Email'); if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw new Fail(400, 'Email tidak valid.'); return s; }, address: v => str(v, 0, 160, 'Alamat'), open: time, close: time,
  bar: v => ({ on: !!v.on, ...Object.fromEntries(['claim', 'claimSub', 'plusA', 'plusASub', 'plusB', 'plusBSub'].map(k => [k, str(v[k] || '', 0, 80, 'Teks bar')])) }),
  offer: v => ({ on: !!v.on, price: int(v.price, 0, 1e8, 'Harga pelanggan baru'), quota: int(v.quota, 1, 9999, 'Jumlah pelanggan'), times: int(v.times, 1, 99, 'Kali pesan') }),
  methods: v => { if (!Array.isArray(v) || !v.length || v.length > 8 || !v.some(m => m.active)) throw new Fail(400, 'Aktifkan minimal satu metode pembayaran.'); return v.map(m => ({ id: str(m.id, 1, 40, 'ID metode'), type: ['bank', 'qris', 'other'].includes(m.type) ? m.type : 'other', name: str(m.name, 1, 40, 'Nama metode'), bank: str(m.bank || '', 0, 60, 'Bank'), number: str(m.number || '', 0, 40, 'Nomor'), holder: str(m.holder || '', 0, 60, 'Nama penerima'), nmid: str(m.nmid || '', 0, 30, 'NMID'), note: str(m.note || '', 0, 200, 'Petunjuk'), image: image(m.image), active: !!m.active })); },
  gateway: v => ({ on: !!v.on, name: 'Midtrans', url: '' }),
  packages: v => { const p = v?.[0] || {}; return [{ id: 'cek', name: str(p.name, 1, 40, 'Nama layanan'), price: int(p.price, 1, 1e8, 'Harga'), eta: int(p.eta, 1, 720, 'Estimasi'), desc: str(p.desc || '', 0, 120, 'Keterangan'), features: (p.features || []).slice(0, 8).map(x => str(x, 1, 120, 'Isi layanan')), active: true }]; },
  maxMB: v => int(v, 1, 24, 'Batas ukuran'), formats: v => { const f = [...new Set(v)].filter(x => MAGIC[x]); if (!f.length) throw new Fail(400, 'Pilih minimal satu format.'); return f; },
  retentionDoc: v => int(v, 1, 365, 'Masa simpan dokumen'), retentionReport: v => int(v, 1, 730, 'Masa simpan laporan'), csvSep: v => v === ',' ? ',' : ';'
};
async function saveSettings(env, b) {
  const s = await settingsOf(env); for (const [k, v] of Object.entries(b)) if (Object.hasOwn(CLEAN, k)) s[k] = CLEAN[k](v);
  if (s.offer.on && s.offer.price >= s.packages[0].price) throw new Fail(400, 'Harga pelanggan baru harus di bawah harga normal.');
  await env.DB.batch([env.DB.prepare("UPDATE meta SET v = ? WHERE k = 'settings'").bind(JSON.stringify(s)), bump(env)]); return s;
}
const samples = async (env, all) => (await env.DB.prepare(`SELECT * FROM testimonials ${all ? '' : 'WHERE approved = 1'} ORDER BY at DESC LIMIT 60`).all()).results.map(r => { const t = { ...JSON.parse(r.data), id: r.id, approved: !!r.approved, at: r.at }; return all ? { ...t, orderId: r.order_id || undefined } : t; });
const noticesFor = async (env, dest, n) => (await env.DB.prepare(`SELECT id, dest AS "to", order_id AS orderId, text, at FROM notices WHERE dest IN (${dest.map(() => '?').join(',')}) ORDER BY at DESC LIMIT ${n}`).bind(...dest).all()).results;

async function admin(env, req, method, p) {
  await needAdmin(env, req); const [what, id, act] = p;
  if (method === 'GET' && what === 'rev') return json({ rev: +await metaOf(env, 'rev') });
  if (method === 'GET' && what === 'state') { const s = await settingsOf(env), rev = +await metaOf(env, 'rev'); return json({ rev, settings: s, gateway: gatewayOf(env, s), left: await quotaLeft(env, s), orders: (await env.DB.prepare('SELECT * FROM orders ORDER BY created_at').all()).results.map(r => { const o = toOrder(r); delete o.payment.charges; return o; }), notices: await noticesFor(env, ['admin'], 60), testimonials: await samples(env, true) }); }
  if (method === 'PUT' && what === 'settings') return json(await saveSettings(env, await body(req)));
  if (what === 'testimonials') {
    if (method === 'POST') { const b = await body(req), t = { label: str(b.label, 3, 40, 'Jenis dokumen'), similarity: int(b.similarity, 0, 100, 'Similarity'), parts: partsOf(b.parts), pages: b.pages ? int(b.pages, 1, 1e5, 'Halaman') : undefined, words: b.words ? int(b.words, 1, 1e8, 'Kata') : undefined }; await env.DB.batch([env.DB.prepare('INSERT INTO testimonials (id, approved, at, data) VALUES (?, 1, ?, ?)').bind('t-' + rand(8), int(b.at, 1, Date.now() + 6e4, 'Tanggal'), JSON.stringify(t)), bump(env)]); }
    else if (method === 'PATCH') await env.DB.batch([env.DB.prepare('UPDATE testimonials SET approved = ? WHERE id = ?').bind((await body(req)).approved ? 1 : 0, id), bump(env)]);
    else if (method === 'DELETE') await env.DB.batch([env.DB.prepare('DELETE FROM testimonials WHERE id = ?').bind(id), bump(env)]); else throw new Fail(405, 'Metode salah.');
    return json(await samples(env, true));
  }
  if (what === 'orders') {
    const o = await orderOf(env, id); if (!o) throw new Fail(404, 'Pesanan tidak ditemukan.');
    if (method === 'GET' && act === 'files') { if (!['doc', 'proof', 'report'].includes(p[3])) throw new Fail(404, 'Tidak ditemukan.'); return sendFile(env, req, p[3], o.id); }
    if (method === 'DELETE' && !act) { await env.DB.batch([env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(o.id), env.DB.prepare('DELETE FROM notices WHERE order_id = ?').bind(o.id), env.DB.prepare('DELETE FROM testimonials WHERE order_id = ?').bind(o.id), env.DB.prepare('DELETE FROM push WHERE order_id = ?').bind(o.id), bump(env)]); await dropFiles(env, o.id, ['doc', 'proof', 'report']); return json({ ok: true }); }
    let r; if (method === 'PUT' && act === 'result') r = await saveResult(env, req, o);
    else if (method === 'POST' && Object.hasOwn(orderActions, act)) { const msg = await orderActions[act](env, o, await body(req)); r = await save(env, o, [], msg); }
    else throw new Fail(404, 'Tidak ditemukan.');
    delete r.payment.charges; return json(r);
  }
  throw new Fail(404, 'Tidak ditemukan.');
}

/* ---------- rute ---------- */
async function route(env, req) {
  const u = new URL(req.url), method = req.method, p = u.pathname.slice(5).split('/').map(decodeURIComponent), [a, id, act, kind] = p;
  if (a === 'webhooks' && id === 'midtrans' && method === 'POST') return webhook(env, req);
  if (method !== 'GET') { const o = req.headers.get('origin'); if (o && new URL(o).host !== (req.headers.get('x-forwarded-host') || u.host)) throw new Fail(403, 'Asal permintaan ditolak.'); }
  if (a === 'uploads' && method === 'PUT') return putPart(env, req, String(id), act);
  if (a === 'sapu' && method === 'GET') return json({ ok: true }); // dipanggil cron; pembersihan dijalankan di handle()
  if (a === 'config' && method === 'GET') { const s = await settingsOf(env), { csvSep, ...pub } = s; return json({ settings: { ...pub, methods: s.methods.filter(m => m.active) }, gateway: { ready: gatewayOf(env, s).ready, name: s.gateway.name }, push: (await vapid(env)).pub, left: await quotaLeft(env, s), testimonials: await samples(env) }); }
  if (a === 'quote' && method === 'POST') { await limit(env, req, 'harga', 120, 600); return json(await quote(env, str((await body(req)).name, 1, 60, 'Nama'))); }
  if (a === 'lookup' && method === 'POST') {
    await limit(env, req, 'lacak', 10, 300); const b = await body(req), oid = String(b.id || '').trim().toUpperCase().slice(0, 24); await limit(env, req, 'lacak-id', 20, 3600, oid);
    const o = await orderOf(env, oid); if (!o || nameKey(o.name) !== nameKey(b.name)) throw new Fail(404, 'Nomor pesanan dan nama pemesan tidak cocok.'); return json(await forCustomer(env, o));
  }
  if (a === 'admin' && id === 'login' && method === 'POST') {
    if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10) throw new Fail(503, 'ADMIN_PASSWORD belum dipasang di server, atau kurang dari 10 karakter.');
    await limit(env, req, 'masuk', 6, 900); const b = await body(req); if (!same(await sha(String(b.password || '')), await sha(env.ADMIN_PASSWORD))) throw new Fail(401, 'Password salah.');
    const exp = Date.now() + 12 * HOUR; return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${exp}.${await sign(env, exp)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200` });
  }
  if (a === 'admin' && id === 'logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0` });
  if (a === 'admin') return admin(env, req, method, p.slice(1));
  if (a === 'orders') {
    if (!id && method === 'POST') return createOrder(env, req);
    if (id === 'mine' && method === 'POST') { // pesanan yang tokennya dipegang perangkat ini
      const g = Object.entries((await body(req)).grants || {}).slice(-30), out = []; for (const [k, t] of g) { const o = await orderOf(env, k); if (o && same(o.token, String(t))) out.push(await forCustomer(env, o)); }
      return json({ orders: out, notices: out.length ? await noticesFor(env, out.map(o => o.id), 30) : [] });
    }
    const o = await owned(env, req, id);
    if (method === 'GET' && act === 'files') { if (kind === 'report' && o.status !== 'selesai') throw new Fail(404, 'Laporan belum tersedia.'); if (!['doc', 'proof', 'report'].includes(kind)) throw new Fail(404, 'Tidak ditemukan.'); return sendFile(env, req, kind, o.id); }
    if (method !== 'POST') throw new Fail(405, 'Metode salah.');
    if (act === 'pay') return json(await createCharge(env, req, o));
    if (act === 'check') { await limit(env, req, 'cek', 40, 120, o.id); const c = o.payment.charges || []; if (o.payment.state !== 'verified' && env.MIDTRANS_SERVER_KEY) for (const x of c.slice(-2)) if (!x.paid) await settle(env, x.oid); return json(await forCustomer(env, await orderOf(env, o.id))); }
    if (act === 'push') {
      const b = await body(req), k = b.keys || {}, e = str(b.endpoint, 10, 1000, 'Alamat notifikasi'); if (!pushHost(env, e) || !/^[\w-]{87}=?$/.test(k.p256dh) || !/^[\w-]{22}(==)?$/.test(k.auth)) throw new Fail(400, 'Langganan notifikasi tidak valid.');
      if (!isLive(o)) return json({ ok: true }); const n = await env.DB.prepare('SELECT COUNT(*) n FROM push WHERE order_id = ? AND endpoint <> ?').bind(o.id, e).first(); if (n.n >= 5) throw new Fail(409, 'Notifikasi pesanan ini sudah aktif di 5 perangkat.');
      await env.DB.prepare('INSERT INTO push (order_id, endpoint, p256dh, auth, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (order_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth').bind(o.id, e, k.p256dh, k.auth, Date.now()).run(); return json({ ok: true });
    }
    if (act === 'push-off') { await env.DB.prepare('DELETE FROM push WHERE order_id = ? AND endpoint = ?').bind(o.id, String((await body(req)).endpoint || '')).run(); return json({ ok: true }); }
    if (act === 'proof') await submitProof(env, req, o);
    else if (act === 'cancel') { if (o.status !== 'menunggu_pembayaran') throw new Fail(409, 'Pesanan hanya bisa dibatalkan sebelum bukti pembayaran dikirim.'); o.closedNote = 'Dibatalkan oleh pelanggan'; o.file.deletedAt = Date.now(); move(o, 'dibatalkan', 'Pelanggan', 'Pesanan dibatalkan oleh pelanggan'); await save(env, o); await dropFiles(env, o.id, ['doc']); }
    else if (act === 'drop-doc') { if (o.status !== 'selesai' && !CLOSED.includes(o.status)) throw new Fail(409, 'Dokumen masih dipakai untuk pemeriksaan.'); if (!o.file.deletedAt) { o.file.deletedAt = Date.now(); log(o, 'Pelanggan', 'Dokumen dihapus dari sistem'); await save(env, o); await dropFiles(env, o.id, ['doc']); } }
    else if (act === 'wa') { if (o.log.length < 60) { log(o, 'Pelanggan', 'Tautan WhatsApp dibuka'); await save(env, o); } }
    else if (act === 'sample') {
      if (o.status !== 'selesai') throw new Fail(409, 'Hanya untuk pesanan yang sudah selesai.'); const r = o.result;
      await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO testimonials (id, order_id, approved, at, data) VALUES (?, ?, 0, ?, ?)').bind('t-' + rand(8), o.id, r.checkedAt, JSON.stringify({ label: 'Dokumen pelanggan', similarity: r.similarity, parts: r.parts, pages: r.meta?.pages, words: r.meta?.words })), notice(env, 'admin', o.id, `${o.name} mengizinkan hasilnya ditampilkan.`)]); o.sampled = true; await save(env, o);
    } else throw new Fail(404, 'Tidak ditemukan.');
    return json(await forCustomer(env, await orderOf(env, o.id)));
  }
  throw new Fail(404, 'Tidak ditemukan.');
}

/* ---------- pembersihan berkala ---------- */
export async function cleanup(env) {
  const now = Date.now(), s = await settingsOf(env);
  const late = (await env.DB.prepare("SELECT * FROM orders WHERE status = 'menunggu_pembayaran' AND updated_at < ? LIMIT 100").bind(now - UNPAID_HOURS * HOUR).all()).results.map(toOrder);
  for (const o of late) try { // tidak dibayar: tutup, lepaskan kuota, hapus dokumen
    if (env.MIDTRANS_SERVER_KEY) { let paid = false; for (const c of o.payment.charges || []) paid ||= await settle(env, c.oid); if (paid) continue; }
    o.closedNote = `Tidak dibayar dalam ${UNPAID_HOURS} jam`; o.file.deletedAt = now; move(o, 'dibatalkan', 'Sistem', 'Ditutup otomatis karena tidak dibayar'); await save(env, o, [], 'Pesanan ditutup karena belum dibayar.'); await dropFiles(env, o.id, ['doc']);
  } catch (e) { console.error('tutup', o.id, e.message); }
  const end = "COALESCE(json_extract(data, '$.doneAt'), updated_at)", old = (await env.DB.prepare(`SELECT * FROM orders WHERE status IN ('selesai','ditolak','dibatalkan') AND ((json_extract(data, '$.file.deletedAt') IS NULL AND ${end} < ?1) OR (json_extract(data, '$.result.report') IS NOT NULL AND json_extract(data, '$.result.report.deletedAt') IS NULL AND ${end} < ?2)) LIMIT 100`).bind(now - s.retentionDoc * DAY, now - s.retentionReport * DAY).all()).results.map(toOrder);
  for (const o of old) try {
    const t = o.doneAt || o.updatedAt, gone = [];
    if (!o.file.deletedAt && t < now - s.retentionDoc * DAY) { o.file.deletedAt = now; log(o, 'Sistem', 'Dokumen dihapus otomatis sesuai masa simpan'); gone.push('doc'); }
    if (o.result?.report && !o.result.report.deletedAt && t < now - s.retentionReport * DAY) { o.result.report.deletedAt = now; gone.push('report'); }
    await save(env, o); await dropFiles(env, o.id, gone);
  } catch (e) { console.error('hapus', o.id, e.message); }
  await env.DB.batch([env.DB.prepare('DELETE FROM hits WHERE exp < ?').bind(now), env.DB.prepare('DELETE FROM notices WHERE at < ?').bind(now - 90 * DAY), env.DB.prepare("DELETE FROM push WHERE order_id NOT IN (SELECT id FROM orders WHERE status NOT IN ('selesai','ditolak','dibatalkan') OR updated_at > ?)").bind(now - DAY)]);
  await env.DB.batch([env.DB.prepare('DELETE FROM files WHERE exp < ?').bind(now), env.DB.prepare('DELETE FROM parts WHERE at < ? AND up NOT IN (SELECT up FROM files)').bind(now - 2 * HOUR)]);
  return { closed: late.length, cleaned: old.length };
}

/* Pembersihan menumpang permintaan biasa, paling sering sekali sejam. Cron harian di vercel.json hanya jaring pengaman. */
async function maybeSweep(env) { const now = Date.now(); if (await env.DB.prepare("UPDATE meta SET v = ? WHERE k = 'sapu' AND CAST(v AS INTEGER) < ? RETURNING k").bind(String(now), now - HOUR).first()) await cleanup(env); }

export async function handle(req, { waitUntil }) {
  try {
    const env = { ...process.env, DB: openDb(), ctx: { waitUntil } }; if (!env.DB) throw new Fail(503, 'Basis data belum terhubung. Hubungkan Turso ke proyek ini di Vercel, lalu deploy ulang.');
    await setup(env); const r = await route(env, req); if (/^\/api\/(config|sapu)$/.test(new URL(req.url).pathname)) waitUntil(maybeSweep(env).catch(e => console.error('sapu', e.message))); return r;
  } catch (e) { if (e instanceof Fail) return json({ message: e.message }, e.status); console.error(e.stack || e); return json({ message: 'Server sedang bermasalah. Coba lagi sebentar lagi.' }, 500); }
}
