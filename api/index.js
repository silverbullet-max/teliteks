/* Pintu masuk Vercel. Semua alamat /api/* diarahkan ke sini oleh vercel.json, dengan alamat aslinya di parameter _p. */
import { waitUntil } from '@vercel/functions';
import { handle } from '../server/app.js';

function original(request) {
  const u = new URL(request.url), p = u.searchParams.get('_p'); if (p === null || !/^\/api(\/index(\.js)?)?\/?$/.test(u.pathname)) return request;
  u.searchParams.delete('_p'); u.pathname = '/api/' + p; return new Request(u, request);
}
export default { fetch: request => handle(original(request), { waitUntil }) };
