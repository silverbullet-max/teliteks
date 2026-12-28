/* =====================================================================
   8. KOMPONEN ANTARMUKA
   ===================================================================== */
const ui = { order: null, pay: {}, res: {}, set: {}, chart: '30', orders: { q: '', from: '', to: '', status: '', pay: '', sort: 'createdAt', dir: -1, page: 1 }, cust: { q: '' }, recap: { mode: 'bulanan', from: '', to: '', open: false, page: 1 }, tab: 'umum', wide: null, tools: { a: '', b: '', c: { kind: 'jurnal', authors: '', year: '', title: '', src: '', vol: '', issue: '', pages: '', url: '' } } };
try { const w = localStorage.getItem('teliteks:rail'); ui.wide = w === null ? null : w === '1'; } catch { /* abaikan */ }

const LOGO = '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><rect x="4" y="4" width="22" height="25" rx="6" fill="#8AAA98"/><rect x="14" y="11" width="22" height="25" rx="6" fill="#3B5C4B"/><path d="M14 17a6 6 0 0 1 6-6h6v12a6 6 0 0 1-6 6h-6z" fill="#1C1E22"/></svg>';
const logo = () => S().logo ? `<img src="${esc(S().logo)}" alt="">` : LOGO;
/* Tema: ikut pengaturan perangkat sampai pengguna memilih sendiri. Atribut awalnya dipasang di <head>. */
const theme = {
  get: () => document.documentElement.dataset.theme || 'light',
  set(v, keep) { document.documentElement.dataset.theme = v; $('meta[name=theme-color]').content = v === 'dark' ? '#0B0D0C' : '#1C1E22'; if (keep) try { localStorage.setItem('teliteks:tema', v); } catch { /* hanya untuk kunjungan ini */ } $$('[data-act=theme]').forEach(b => b.setAttribute('aria-label', this.label())); },
  label: () => theme.get() === 'dark' ? 'Pakai mode terang' : 'Pakai mode gelap',
  btn: () => `<button type="button" class="round" data-act="theme" aria-label="${theme.label()}" title="Mode terang atau gelap">${icon('moon', 'moon')}${icon('sun', 'sun')}</button>`
};
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', e => { let own; try { own = localStorage.getItem('teliteks:tema'); } catch { /* abaikan */ } if (!own) theme.set(e.matches ? 'dark' : 'light'); });
const chip = (m, extra = '') => `<span class="chip ${m.tone}">${icon(m.icon)}${esc(extra || m.short || m.label)}</span>`;
const stChip = o => chip(STATUS[o.status]);
const payChip = o => chip(PAY[o.payment.state]);
const demoTag = o => o.demo ? '<span class="demo-tag" title="Data demonstrasi, bukan transaksi atau pemeriksaan sungguhan">Contoh</span>' : '';
const empty = (ic, t, d, btn = '') => `<div class="empty">${icon(ic)}<b>${t}</b><p>${d}</p>${btn}</div>`;
const note = (kind, html, ic = 'info') => `<div class="note ${kind}">${icon(ic)}<div>${html}</div></div>`;
const dl = rows => `<dl class="dl">${rows.filter(Boolean).map(([a, b, c]) => `<div class="${c || ''}"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
const field = (name, label, o = {}) => {
  const a = `id="f-${name}" name="${name}" ${o.attrs || ''} aria-describedby="e-${name}"`;
  const ctl = o.options ? `<select ${a}>${o.options.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${String(v) === String(o.value ?? '') ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`
    : o.area ? `<textarea ${a} placeholder="${esc(o.ph || '')}">${esc(o.value)}</textarea>`
      : `<input type="${o.type || 'text'}" ${a} value="${esc(o.value ?? '')}" placeholder="${esc(o.ph || '')}">`;
  return `<div class="f ${o.cls || ''}"><label for="f-${name}">${label}</label>${ctl}${o.hint ? `<span class="hint">${o.hint}</span>` : ''}<span class="err" id="e-${name}" role="alert"></span></div>`;
};
const drop = (kind, title, hint, accept) => `<label class="drop" data-drop="${kind}"><input type="file" data-file="${kind}" accept="${accept}" aria-label="${esc(title)}">${icon('upload')}<b>${title}</b><span class="muted">${hint}</span></label>`;
const fileBox = (f, btns = '') => `<div class="file"><span class="ty">${esc(extOf(f.name).toUpperCase().slice(0, 4))}</span><div class="bd"><b>${esc(f.name)}</b><span class="muted small">${fSize(f.size)}</span></div>${btns}</div>`;
function fieldErr(form, name, msg) { const e = form.querySelector('#e-' + name); if (!e) return; e.textContent = msg || ''; e.closest('.f')?.classList.toggle('bad-in', !!msg); }
/* rules: {nama: [nilai => pesanError|'' ]}. Fokus ke isian pertama yang salah. */
function validate(form, rules) {
  let first = null;
  for (const [n, fn] of Object.entries(rules)) { const v = form.elements[n]?.type === 'checkbox' ? form.elements[n].checked : form.elements[n]?.value ?? ''; const m = fn(v); fieldErr(form, n, m); if (m && !first) first = n; }
  if (first) { const el = form.elements[first] || form.querySelector('#e-' + first); const t = el?.length && !el.tagName ? el[0] : el; t?.focus?.(); t?.scrollIntoView?.({ block: 'center' }); }
  return !first;
}
const V = {
  name: v => v.trim().length < 2 ? 'Isi namamu.' : '',
  email: v => validEmail(v) ? '' : 'Isi email yang valid, misalnya nama@email.com.',
  wa: v => validWa(v) ? '' : 'Isi nomor seluler Indonesia, misalnya 0812 3456 7890.'
};

function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.setAttribute('role', bad ? 'alert' : 'status');
  t.innerHTML = icon(bad ? 'circle-alert' : 'check') + `<span>${esc(msg)}</span>`; $('#toasts').replaceChildren(...[...$('#toasts').children].slice(-1), t); setTimeout(() => t.remove(), bad ? 6500 : 4000);
}
let dlgDone = null, dlgUrls = [];
function modal(title, body, { lg, onClose } = {}) {
  const d = $('#dlg'); if (d.open) d.close();
  d.className = lg ? 'lg' : ''; d.innerHTML = `<div class="dlg-h"><h2 id="dlg-t">${title}</h2><button class="icbtn" data-act="closeModal" aria-label="Tutup">${icon('x')}</button></div><div class="dlg-b">${body}</div>`;
  dlgDone = onClose || null; d.showModal(); return d;
}
function closeModal(v) { const d = $('#dlg'), f = dlgDone; dlgDone = null; if (d.open) d.close(); dlgUrls.forEach(URL.revokeObjectURL); dlgUrls = []; f?.(v); }
function ask(title, text, { ok = 'Lanjutkan', danger, input, inputHint } = {}) {
  return new Promise(res => {
    modal(title, `<form data-form="ask" class="form" novalidate><p class="muted">${text}</p>${input ? field('reason', input, { area: true, hint: inputHint }) : ''}<div class="dlg-f"><button type="button" class="btn btn-s" data-act="closeModal">Kembali</button><button class="btn ${danger ? 'btn-d' : 'btn-p'}">${ok}</button></div></form>`, { onClose: v => res(v ?? null) });
  });
}

const isoDocs = () => { const l = (...w) => w.map(x => x === 't' ? '<i class="t" style="--w:62%"></i>' : `<i class="${x < 0 ? 'm' : ''}" style="--w:${Math.abs(x)}%"></i>`).join('');
  return `<div class="iso" role="img" aria-label="Ilustrasi tiga lembar dokumen dengan beberapa baris ditandai"><div class="iso-in"><div class="sheet a">${l('t', 100, 92, 97, -70, 100, 84, 95, 60)}</div><div class="sheet b">${l('t', 96, 100, -82, 100, 90, -64, 97, 72)}</div><div class="sheet c">${l('t', 100, -88, 95, 100, 78, 98, -58, 92, 45)}</div></div></div>`; };

function gauge(v, label) {
  const p = Math.max(0, Math.min(100, v)) / 100, a = Math.PI * (1 - p), x = r => 110 + r * Math.cos(a), y = r => 110 - r * Math.sin(a);
  return `<div class="gauge"><svg viewBox="0 0 220 118" role="img" aria-label="${esc(label)}: ${v}%"><defs><linearGradient id="gg"><stop stop-color="var(--g-400)"/><stop offset="1" stop-color="var(--g-700)"/></linearGradient></defs><path d="M26 110a84 84 0 0 1 168 0" fill="none" stroke="var(--g-100)" stroke-width="30"/>${p > 0 ? `<path d="M26 110A84 84 0 0 1 ${x(84)} ${y(84)}" fill="none" stroke="url(#gg)" stroke-width="30"/>` : ''}<path d="M${x(62)} ${y(62)}L${x(106)} ${y(106)}" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/></svg><div class="g num">${v}%</div></div>`;
}
const miniBars = b => { const m = Math.max(1, ...b.map(x => x.n)); return `<svg width="58" height="38" viewBox="0 0 58 38" aria-hidden="true">${b.slice(-6).map((x, i) => `<rect x="${i * 10}" width="4" height="38" rx="2" fill="var(--g-100)"/><rect x="${i * 10}" y="${38 - Math.max(4, 38 * x.n / m)}" width="4" height="${Math.max(4, 38 * x.n / m)}" rx="2" fill="var(--g-700)"/>`).join('')}</svg>`; };
function smooth(p) { // kurva monoton sederhana: titik kendali di tengah-x, tidak pernah melampaui data
  return p.map((q, i) => { if (!i) return `M${q[0]} ${q[1]}`; const o = p[i - 1], m = (o[0] + q[0]) / 2; return `C${m} ${o[1]} ${m} ${q[1]} ${q[0]} ${q[1]}`; }).join('');
}
const spark = vals => { const m = Math.max(1, ...vals), p = vals.map((v, i) => [+(2 + i * 66 / (vals.length - 1)).toFixed(1), +(34 - 30 * v / m).toFixed(1)]); return `<svg width="70" height="38" viewBox="0 0 70 38" fill="none" aria-hidden="true"><path d="${smooth(p)}" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`; };

function tracker(o) {
  const closed = CLOSED.includes(o.status), paid = o.payment.state === 'verified';
  const seen = closed ? (paid ? (o.log.some(l => /Pemeriksaan dimulai|Sedang Diproses/.test(l.text)) ? 4 : 2) : o.payment.proof ? 1 : 0) : FLOW.indexOf(o.status);
  return `<ol class="track">${FLOW.map((s, i) => { const done = s === 'selesai' && o.status === s, c = closed ? (i < seen ? 'past' : '') : i < seen || done ? 'past' : i === seen ? 'now' : ''; return `<li class="${c}" ${i === seen && !closed ? 'aria-current="step"' : ''}><span class="n">${icon(c === 'past' ? 'check' : STATUS[s].icon)}</span><span>${STATUS[s].label}</span></li>`; }).join('')}</ol>${closed ? `<div style="margin-top:16px">${note('bad', `<b>${STATUS[o.status].label}.</b> ${esc(o.closedNote || '')}${paid ? ' Pembayaran sudah diterima; hubungi admin untuk pengembalian dana.' : ''}`, 'ban')}</div>` : ''}`;
}
const logView = (o, admin) => `<ul class="log">${o.log.filter(l => admin || !l.internal).slice().reverse().map(l => `<li><div>${esc(l.text)}<span>${fTime(l.at)} · ${esc(l.by)}</span></div></li>`).join('')}</ul>`;

/* Grafik: dua panel bertumpuk dengan sumbu waktu yang sama (bukan sumbu ganda). */
const niceMax = m => { if (m <= 4) return 4; const e = 10 ** Math.floor(Math.log10(m)); return [1, 2, 4, 5, 8, 10].map(k => k * e).find(k => k >= m); };
const compact = n => n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : n >= 1e3 ? (n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' rb' : nf(n);
function drawChart() {
  const el = $('#chart'); if (!el) return;
  const b = buckets(Service.all(), ui.chart), W = Math.max(260, el.clientWidth), L = 46, R = 10, H1 = 122, H2 = 58, top2 = H1 + 54, H = top2 + H2 + 26, bw = (W - L - R) / b.length;
  const mr = niceMax(Math.max(...b.map(x => x.r))), mn = niceMax(Math.max(...b.map(x => x.n))), cx = i => L + bw * (i + .5), y1 = v => 10 + (H1 - 10) * (1 - v / mr), y2 = v => top2 + H2 * (1 - v / mn);
  const pts = b.map((x, i) => [+cx(i).toFixed(1), +y1(x.r).toFixed(1)]), line = smooth(pts), every = Math.ceil(b.length / Math.max(2, Math.floor((W - L) / 62))), wbar = Math.min(18, Math.max(3, bw - 3));
  const grid = (y, t) => `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="${L - 8}" y="${y + 4}" text-anchor="end">${t}</text>`;
  el.innerHTML = `<div class="chart-t"><b>${rp(sum(b, x => x.r))}</b> pendapatan terverifikasi</div>
  <svg height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Pendapatan ${rp(sum(b, x => x.r))} dan ${sum(b, x => x.n)} pesanan pada periode ini. Gunakan panah kiri dan kanan untuk membaca tiap titik; rincian tabel ada di Rekap Transaksi.">
  <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--g-600)" stop-opacity=".2"/><stop offset="1" stop-color="var(--g-600)" stop-opacity=".05"/></linearGradient></defs>
  ${[0, .5, 1].map(k => grid(y1(mr * k), compact(mr * k))).join('')}
  <path d="${line}L${pts.at(-1)[0]} ${H1}L${pts[0][0]} ${H1}Z" fill="url(#ga)"/><path d="${line}" fill="none" stroke="var(--g-600)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="${L}" y="${top2 - 18}" style="font-size:13px"><tspan style="font-weight:600;font-size:15px;fill:var(--ink)">${nf(sum(b, x => x.n))}</tspan> pesanan masuk</text>
  ${[0, .5, 1].map(k => grid(y2(mn * k), nf(mn * k))).join('')}
  ${b.map((x, i) => { if (!x.n) return ''; const h = H2 * x.n / mn, r = Math.min(4, h, wbar / 2), X = cx(i) - wbar / 2, Y = y2(x.n); return `<path d="M${X} ${top2 + H2}V${Y + r}q0 ${-r} ${r} ${-r}h${wbar - 2 * r}q${r} 0 ${r} ${r}V${top2 + H2}Z" fill="var(--g-400)" data-b="${i}"/>`; }).join('')}
  ${b.map((x, i) => (b.length - 1 - i) % every ? '' : `<text x="${cx(i)}" y="${H - 4}" text-anchor="middle">${x.label}</text>`).join('')}
  <g class="hv" hidden><line stroke="var(--ink)" stroke-opacity=".35" y1="10" y2="${top2 + H2}"/><circle r="5" fill="var(--g-700)" stroke="var(--surface)" stroke-width="2"/></g>
  <rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent" class="hit"/></svg><div class="tipbox" hidden></div>`;
  const svg = $('svg', el), tip = $('.tipbox', el), hv = $('.hv', el); let cur = -1;
  const show = i => { cur = i = Math.max(0, Math.min(b.length - 1, i)); const x = b[i]; hv.removeAttribute('hidden'); const ln = $('line', hv), c = $('circle', hv); ln.setAttribute('x1', cx(i)); ln.setAttribute('x2', cx(i)); c.setAttribute('cx', cx(i)); c.setAttribute('cy', y1(x.r)); tip.hidden = false; tip.innerHTML = `<b>${x.full}</b><span>${rp(x.r)} pendapatan</span><span>${nf(x.n)} pesanan</span>`; const w = tip.offsetWidth; tip.style.transform = `translate(${cx(i) + 14 + w > W ? cx(i) - w - 14 : cx(i) + 14}px,34px)`; };
  const hide = () => { hv.setAttribute('hidden', ''); tip.hidden = true; cur = -1; };
  svg.onpointermove = e => { const r = svg.getBoundingClientRect(); show(Math.floor((e.clientX - r.left - L) / bw)); }; svg.onpointerleave = hide; svg.onblur = hide;
  svg.onkeydown = e => { if (e.key === 'ArrowLeft') { show(cur < 0 ? b.length - 1 : cur - 1); e.preventDefault(); } if (e.key === 'ArrowRight') { show(cur + 1); e.preventDefault(); } };
}

