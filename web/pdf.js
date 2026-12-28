/* =====================================================================
   3b. PEMBACA LAPORAN PDF
   Mengambil teks beberapa halaman pertama di browser, tanpa pustaka, lalu mencari
   nilai similarity, rincian sumber, dan jumlah kata. Admin tetap mencocokkan hasilnya.
   ===================================================================== */
async function pdfText(file, maxPages = 4) {
  const u8 = new Uint8Array(await file.arrayBuffer()), at = {}, cache = {}, packed = {};
  let raw = ''; for (let i = 0; i < u8.length; i += 32768) raw += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  for (const m of raw.matchAll(/(?:^|[\r\n\s])(\d+) (\d+) obj\b/g)) at[m[1]] = m.index + m[0].length;
  const inflate = async b => { const rd = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), out = []; try { for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); } } catch { /* sisa bita di akhir aliran diabaikan */ } return new Uint8Array(await new Blob(out).arrayBuffer()); };
  const lat = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return s; };
  /* Pengurai nilai PDF: nama → '/X', rujukan → {ref}, teks → {str}, operator → {op} */
  const parser = (s, i = 0) => {
    const ws = () => { for (;;) { while (i < s.length && /[\s\0]/.test(s[i])) i++; if (s[i] === '%') while (i < s.length && !/[\r\n]/.test(s[i])) i++; else return; } };
    const next = () => {
      ws(); if (i >= s.length) return undefined; const c = s[i];
      if (c === '<' && s[i + 1] === '<') { i += 2; const d = {}; for (;;) { ws(); if (i >= s.length) return d; if (s[i] === '>') { i += 2; return d; } const k = next(); d[k] = next(); } }
      if (c === '<') { const e = s.indexOf('>', i); let h = s.slice(i + 1, e).replace(/\s/g, ''); i = e + 1; if (h.length % 2) h += '0'; return { str: h.replace(/../g, x => String.fromCharCode(parseInt(x, 16))) }; }
      if (c === '(') { let d = 1, o = ''; i++; while (i < s.length) { const x = s[i++]; if (x === '\\') { const y = s[i++], oct = /^[0-7]{1,3}/.exec(s.slice(i - 1, i + 2)); if (oct) { o += String.fromCharCode(parseInt(oct[0], 8)); i += oct[0].length - 1; } else o += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '\n': '' }[y] ?? y; continue; } if (x === '(') d++; if (x === ')' && !--d) break; o += x; } return { str: o }; }
      if (c === '[') { i++; const a = []; for (;;) { ws(); if (i >= s.length) return a; if (s[i] === ']') { i++; return a; } a.push(next()); } }
      if (c === '/') { const m = /^\/[^\s\0()<>[\]{}/%]*/.exec(s.slice(i, i + 128))[0]; i += m.length; return m; }
      const r = /^(\d+)\s+(\d+)\s+R(?![A-Za-z])/.exec(s.slice(i, i + 24)); if (r) { i += r[0].length; return { ref: r[1] }; }
      const m = /^[^\s\0()<>[\]{}/%]+/.exec(s.slice(i, i + 256)); if (!m) { i++; return { op: c }; } i += m[0].length; return /^[+-]?[\d.]+$/.test(m[0]) ? +m[0] : { op: m[0] };
    };
    return { next, get pos() { ws(); return i; } };
  };
  const obj = async v => {
    if (!v?.ref) return v; const n = v.ref; if (n in cache) return cache[n]; cache[n] = null;
    if (!(n in at)) return cache[n] = packed[n] ?? null;
    const p = parser(raw.slice(at[n], at[n] + 60000)), d = p.next(), e = p.pos;
    if (d && raw.startsWith('stream', at[n] + e)) { let b = at[n] + e + 6; if (raw[b] === '\r') b++; if (raw[b] === '\n') b++; const L = await obj(d['/Length']); d.data = u8.subarray(b, L > 0 ? b + L : raw.indexOf('endstream', b)); }
    return cache[n] = d;
  };
  const stream = async d => { if (!d?.data) return new Uint8Array(); const f = [].concat(await obj(d['/Filter']) || []); return f.length === 0 ? d.data : f.length === 1 && f[0] === '/FlateDecode' ? inflate(d.data) : new Uint8Array(); };
  for (const n of Object.keys(at)) { // objek yang dipadatkan
    if (!raw.slice(at[n], at[n] + 400).includes('/ObjStm')) continue; const d = await obj({ ref: n }); if (d?.['/Type'] !== '/ObjStm') continue;
    const s = lat(await stream(d)), h = parser(s), first = await obj(d['/First']); const ids = []; for (let k = 0; k < d['/N']; k++) ids.push([h.next(), h.next()]);
    for (const [id, off] of ids) packed[id] = parser(s, first + off).next();
  }
  const pages = [], rootRef = raw.match(/\/Root\s+(\d+)\s+\d+\s+R/), root = rootRef ? await obj({ ref: rootRef[1] }) : null;
  const walk = async (r, inh) => { const d = await obj(r); if (!d || pages.length >= maxPages) return; const res = d['/Resources'] ? await obj(d['/Resources']) : inh; if (d['/Kids']) for (const k of await obj(d['/Kids'])) await walk(k, res); else pages.push([d, res]); };
  if (root) await walk(root['/Pages'], null);
  const fonts = new Map();
  const cmap = async f => {
    const fo = await obj(f); if (fonts.has(fo)) return fonts.get(fo); const s = fo?.['/ToUnicode'] ? lat(await stream(await obj(fo['/ToUnicode']))) : '', map = {}, uni = h => h.replace(/\s/g, '').replace(/.{4}/g, x => String.fromCharCode(parseInt(x, 16)));
    for (const b of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of b[1].matchAll(/<([^>]+)>\s*<([^>]*)>/g)) map[parseInt(m[1], 16)] = uni(m[2]);
    for (const b of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const m of b[1].matchAll(/<([^>]+)>\s*<([^>]+)>\s*(?:<([^>]+)>|\[([^\]]*)\])/g)) { const a = parseInt(m[1], 16), z = Math.min(parseInt(m[2], 16), a + 65535), arr = m[4]?.match(/[0-9A-Fa-f]+/g); for (let c = a; c <= z; c++) map[c] = arr ? uni(arr[c - a] || '') : uni(m[3].slice(0, -4)) + String.fromCharCode(parseInt(m[3].slice(-4), 16) + c - a); }
    const r = { map, wide: fo?.['/Subtype'] === '/Type0', any: !!s }; fonts.set(fo, r); return r;
  };
  const text = async (data, res, depth = 0) => {
    const p = parser(lat(data)), F = await obj(res?.['/Font']), X = await obj(res?.['/XObject']); let st = [], f = null, out = '', t;
    const show = s => { if (!f) return s; let o = ''; for (let k = 0; k < s.length; k += f.wide ? 2 : 1) { const c = f.wide ? s.charCodeAt(k) << 8 | s.charCodeAt(k + 1) : s.charCodeAt(k); o += f.map[c] ?? (f.any || f.wide ? '' : String.fromCharCode(c)); } return o; };
    while ((t = p.next()) !== undefined) {
      if (!t?.op) { st.push(t); continue; } const a = st; st = [];
      if (t.op === 'Tf') f = F?.[a[0]] ? await cmap(F[a[0]]) : null;
      else if (t.op === 'Tj' && a[0]?.str) out += show(a[0].str);
      else if ((t.op === "'" || t.op === '"') && a.at(-1)?.str) out += '\n' + show(a.at(-1).str);
      else if (t.op === 'TJ') for (const x of a[0] || []) out += x?.str !== undefined ? show(x.str) : x < -180 ? ' ' : '';
      else if (['Td', 'TD', 'T*', 'Tm', 'ET'].includes(t.op)) out += t.op === 'Td' && a[1] === 0 ? ' ' : '\n';
      else if (t.op === 'Do' && depth < 4) { const x = await obj(X?.[a[0]]); if (x?.['/Subtype'] === '/Form') out += '\n' + await text(await stream(x), await obj(x['/Resources']) || res, depth + 1) + '\n'; }
    }
    return out;
  };
  const out = []; for (const [d, res] of pages) { const c = [].concat(await obj(d['/Contents']) || []); let s = ''; for (const x of c) s += lat(await stream(await obj(x))) + '\n'; out.push((await text(Uint8Array.from(s, ch => ch.charCodeAt(0)), res)).replace(/[ \t]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n')); }
  return out;
}
/* Mengembalikan null bila berkas bukan laporan similarity yang dikenali. */
async function readReport(file) {
  let pg; try { pg = await pdfText(file); } catch { return null; }
  const t = pg.join('\n').replace(/\s+/g, ' '), num = re => { const m = re.exec(t); return m ? +m[1].replace(/[.,]/g, '') : undefined; };
  const similarity = num(/(\d{1,3})\s?%\s*(?:Overall Similarity|Similarity Index)/i); if (similarity === undefined || similarity > 100) return null;
  const parts = {}; for (const [k, re] of [['internet', /(\d{1,3})\s?%\s*Internet sources/i], ['publikasi', /(\d{1,3})\s?%\s*Publications/i], ['tugas', /(\d{1,3})\s?%\s*(?:Submitted works|Student papers)/i]]) { const n = num(re); if (n !== undefined) parts[k] = n; }
  const d = /Submission Date\s*(?:[\d.,]+ Words\s*)?(\w{3} \d{1,2}, \d{4}),? (\d{1,2}:\d{2} [AP]M) GMT([+-]\d{1,2})/i.exec(t), at = d ? Date.parse(`${d[1]} ${d[2]} GMT${d[3][0]}${d[3].slice(1).padStart(2, '0')}00`) : 0;
  const filters = [['Bibliography', 'daftar pustaka'], ['Quoted Text', 'kutipan'], ['Cited Text', 'teks bersitasi']].filter(([k]) => new RegExp('Filtered from the Report.{0,160}' + k, 'i').test(t)).map(x => x[1]);
  const flags = num(/(\d+) Integrity Flags? for Review/i) || 0;
  const sources = [...pg.join('\n').replace(/\n/g, ' ¶ ').matchAll(/(Internet|Submitted works|Publications?) ¶ (?:¶ )*([^¶]{3,90}?) ¶ (?:¶ )*(<? ?\d{1,3} ?%)/g)].map(m => ({ kind: m[1] === 'Internet' ? 'internet' : m[1][0] === 'S' ? 'tugas' : 'publikasi', name: m[2].trim(), pct: m[3].replace(/ /g, '') })).slice(0, 8);
  return { similarity, parts, pages: num(/([\d.,]+) Pages\b/i), words: num(/([\d.,]+) Words\b/i), filters, sources, flags, at: at || 0 };
}
