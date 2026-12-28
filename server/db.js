/* Pembungkus kecil untuk Turso (libSQL): prepare().bind().first()/all()/run() dan batch() yang berjalan sebagai satu transaksi. */
import { createClient } from '@libsql/client/web';

const plain = r => r.rows.map(x => Object.fromEntries(r.columns.map((c, i) => [c, x[i]])));
/* Integrasi Vercel bisa memberi awalan pada nama variabel, misalnya TOKO_TURSO_DATABASE_URL. */
const envOf = name => process.env[name] || Object.entries(process.env).find(([k, v]) => k.endsWith('_' + name) && v)?.[1];

let db;
export function openDb() {
  if (db) return db; const url = envOf('TURSO_DATABASE_URL'); if (!url) return null;
  const c = createClient({ url, authToken: envOf('TURSO_AUTH_TOKEN') || undefined });
  const statement = (sql, args = []) => ({
    sql, args, bind: (...a) => statement(sql, a),
    first: async () => plain(await c.execute({ sql, args }))[0] ?? null,
    all: async () => ({ results: plain(await c.execute({ sql, args })) }),
    run: async () => ({ meta: { changes: (await c.execute({ sql, args })).rowsAffected } })
  });
  return db = { prepare: sql => statement(sql), batch: list => c.batch(list.map(({ sql, args }) => ({ sql, args })), 'write') };
}
