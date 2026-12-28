/* =====================================================================
   1. KONFIGURASI
   Nilai awal. Setelah aplikasi berjalan, admin mengubahnya lewat
   halaman Pengaturan Website. JANGAN menaruh API key, password, atau
   rahasia apa pun di berkas ini: semua yang ada di sini dapat dibaca
   pengunjung.
   ===================================================================== */
const CONFIG = {
  MODE: 'demo',                         // produksi: 'live' + ganti isi objek Integrations & Service
  ADMIN_WHATSAPP: '6282282998018',      // <- SATU variabel nomor WhatsApp admin
  API_BASE_URL: '/api',                 // titik masuk backend produksi
  STORAGE_KEY: 'teliteks:demo:v3',
  OLD_KEY: 'teliteks:demo:v2',          // pengaturan dari versi sebelumnya ikut dibawa
  SESSION_KEY: 'teliteks:admin',
  ACCESS_KEY: 'teliteks:akses',
  PROOF_MAX_MB: 5,
  REPORT_MAX_MB: 24
};
const LIVE = CONFIG.MODE === 'live';

/* =====================================================================
   2. STATUS PESANAN (satu sumber untuk customer dan admin)
   ===================================================================== */
const STATUS = {
  menunggu_pembayaran: { label: 'Menunggu Pembayaran', short: 'Menunggu bayar', tone: 'wait', icon: 'wallet' },
  menunggu_verifikasi: { label: 'Menunggu Verifikasi Pembayaran', short: 'Menunggu verifikasi', tone: 'wait', icon: 'hourglass' },
  dibayar:             { label: 'Pembayaran Diterima', short: 'Pembayaran diterima', tone: 'ok', icon: 'badge-check' },
  antrean:             { label: 'Dalam Antrean Pengecekan', short: 'Dalam antrean', tone: '', icon: 'list-ordered' },
  diproses:            { label: 'Sedang Diproses', short: 'Sedang diproses', tone: 'run', icon: 'loader' },
  selesai:             { label: 'Selesai', short: 'Selesai', tone: 'done', icon: 'check' },
  ditolak:             { label: 'Pesanan Ditolak', short: 'Ditolak', tone: 'bad', icon: 'x' },
  dibatalkan:          { label: 'Pesanan Dibatalkan', short: 'Dibatalkan', tone: 'bad', icon: 'ban' }
};
const FLOW = ['menunggu_pembayaran', 'menunggu_verifikasi', 'dibayar', 'antrean', 'diproses', 'selesai'];
const CLOSED = ['ditolak', 'dibatalkan'];
const WORKING = ['dibayar', 'antrean', 'diproses'];
const PAY = {
  unpaid:   { label: 'Belum bayar', tone: 'wait', icon: 'clock' },
  pending:  { label: 'Perlu verifikasi', tone: 'wait', icon: 'hourglass' },
  verified: { label: 'Terverifikasi', tone: 'ok', icon: 'check' },
  rejected: { label: 'Bukti ditolak', tone: 'bad', icon: 'x' }
};
const FORMATS = {
  pdf:  { label: 'PDF', mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  docx: { label: 'DOCX', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [0x50, 0x4B, 0x03, 0x04] },
  doc:  { label: 'DOC', mime: 'application/msword', magic: [0xD0, 0xCF, 0x11, 0xE0] }
};


/* =====================================================================
   3. UTILITAS
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const rp = n => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
const nf = n => (n || 0).toLocaleString('id-ID');
const fDate = t => t ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(t) : '–';
const fTime = t => t ? fDate(t) + ', ' + new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(t) : '–';
const fSize = b => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB';
const pad = n => String(n).padStart(2, '0');
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const uid = p => p + '-' + [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const etaText = h => h % 24 === 0 && h > 24 ? `maks. ${h / 24} hari` : `maks. ${h} jam`;
const extOf = n => (String(n).split('.').pop() || '').toLowerCase();
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const HOUR = 36e5, DAY = 864e5;

function normalizeWa(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
}
const validWa = v => /^628\d{7,12}$/.test(normalizeWa(v));
const showWa = v => { const d = normalizeWa(v); return '+62 ' + d.slice(2).replace(/(\d{3})(\d{4})(\d+)/, '$1-$2-$3'); };
const localWa = v => showWa(v).replace('+62 ', '0');
const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());

/* PDF teks sederhana untuk berkas contoh (dibuat di browser, tanpa pustaka). */
function makePdf(name, title, lines, stamp) {
  const cl = s => String(s).replace(/[^\x20-\x7E]/g, '-').replace(/([\\()])/g, '\\$1');
  let c = `0.93 0.96 0.94 rg 0 742 595 100 re f 0.16 0.25 0.2 rg BT /F2 19 Tf 50 785 Td (${cl(title)}) Tj ET\n`;
  c += `0.62 0.22 0.18 rg BT /F2 11 Tf 50 762 Td (${cl(stamp)}) Tj ET\n0.15 0.17 0.16 rg\n`;
  let y = 705;
  for (const l of lines) { c += `BT /F1 11.5 Tf 50 ${y} Td (${cl(l)}) Tj ET\n`; y -= 21; }
  c += `q 0.9 0.92 0.9 rg BT /F2 74 Tf 0.77 0.64 -0.64 0.77 150 130 Tm (CONTOH) Tj ET Q`;
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${c.length} >>\nstream\n${c}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  let out = '%PDF-1.4\n'; const at = [];
  o.forEach((b, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new File([out], name, { type: 'application/pdf' });
}
const sampleDoc = (name = 'dokumen-contoh.pdf') => makePdf(name, 'Dokumen contoh', [
  'Berkas ini dibuat otomatis oleh mode demo TeliTeks.', 'Isinya hanya pengganti, bukan dokumen pelanggan.', '',
  'Gunakan berkas ini untuk mencoba alur unggah, pembayaran,', 'pemeriksaan, dan pengiriman laporan.'], 'MODE DEMO - BUKAN DOKUMEN ASLI');
const sampleReport = (o) => makePdf(`laporan-contoh-${o.id}.pdf`, 'Laporan contoh', [
  'Berkas ini BUKAN laporan Turnitin dan bukan hasil pemeriksaan.', 'Dibuat otomatis untuk menguji unggah dan unduh laporan.', '',
  'Nomor pesanan : ' + o.id, 'Nama dokumen  : ' + o.docName.slice(0, 60), '',
  'Pada layanan sesungguhnya, admin mengunggah laporan PDF', 'dari pemeriksaan yang benar-benar dilakukan.'], 'MODE DEMO - BUKAN HASIL PEMERIKSAAN');

/* Bukti transfer contoh: gambar yang jelas bertanda CONTOH. */
function sampleProofCanvas(o) {
  const c = document.createElement('canvas'); c.width = 540; c.height = 720;
  const x = c.getContext('2d');
  x.fillStyle = '#F5F5F1'; x.fillRect(0, 0, 540, 720); x.fillStyle = '#fff'; x.fillRect(36, 36, 468, 648);
  x.save(); x.translate(270, 480); x.rotate(-.5); x.fillStyle = 'rgba(162,57,47,.13)'; x.font = '700 92px sans-serif'; x.textAlign = 'center'; x.fillText('CONTOH', 0, 30); x.restore();
  x.fillStyle = '#3B5C4B'; x.font = '600 24px sans-serif'; x.fillText('Bukti transfer contoh', 66, 100);
  x.fillStyle = '#A2392F'; x.font = '500 16px sans-serif'; x.fillText('Bukan bukti pembayaran asli', 66, 128);
  const rows = [['Nominal', rp(o.payment?.amount || o.price)], ['Berita', o.id], ['Pengirim', o.name], ['Tanggal', fTime(o.payment?.submittedAt || Date.now())]];
  rows.forEach(([a, b], i) => { x.fillStyle = '#626862'; x.font = '400 17px sans-serif'; x.fillText(a, 66, 200 + i * 72); x.fillStyle = '#1B1E1C'; x.font = '600 23px sans-serif'; x.fillText(b.slice(0, 32), 66, 230 + i * 72); });
  return c;
}
const proofCache = {};
let proofSrc = o => o.payment.proof?.data || (o.payment.proof?.demo ? (proofCache[o.id] ||= sampleProofCanvas(o).toDataURL('image/jpeg', .8)) : '');

/* Perkecil gambar sebelum disimpan agar localStorage tidak penuh. */
function shrinkImage(file, max = 900, type = 'image/jpeg', q = .72) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      const g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL(type, q));
    };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('Gambar tidak dapat dibaca. Gunakan PNG, JPG, atau WEBP.')); };
    im.src = url;
  });
}

/* Validasi ekstensi, ukuran, dan tanda tangan isi berkas (bukan hanya nama). */
async function checkFile(file, exts, maxMB) {
  const e = extOf(file.name);
  if (!exts.includes(e)) throw new Error(`Format .${e} tidak diterima. Gunakan ${exts.map(x => FORMATS[x].label).join(' atau ')}.`);
  if (file.size > maxMB * 1048576) throw new Error(`Ukuran ${fSize(file.size)} melebihi batas ${maxMB} MB.`);
  if (!file.size) throw new Error('Berkas kosong.');
  const h = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!FORMATS[e].magic.every((b, i) => h[i] === b)) throw new Error(`Isi berkas bukan ${FORMATS[e].label} yang valid. Simpan ulang dokumen lalu coba lagi.`);
  return e;
}

/* Ambil teks awal DOCX (ZIP) untuk pratinjau, seluruhnya di browser. */
async function docxText(file) {
  const buf = await file.arrayBuffer(), dv = new DataView(buf), u8 = new Uint8Array(buf);
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return '';
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), td = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const m = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    if (td.decode(u8.subarray(p + 46, p + 46 + nl)) === 'word/document.xml') {
      const s = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u8.slice(s, s + cs);
      const xml = m === 0 ? td.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\n{2,}/g, '\n').trim();
    }
    p += 46 + nl + xl + cl;
  }
  return '';
}

function saveBlob(blob, name) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
/* CSV untuk Excel: BOM UTF-8, pemisah sesuai pengaturan, sel rumus dinetralkan. */
function exportCsv(name, head, rows) {
  const sep = S().csvSep;
  const cell = v => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /["\n\r;,]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  saveBlob(new Blob(['\uFEFF' + [head, ...rows].map(r => r.map(cell).join(sep)).join('\r\n')], { type: 'text/csv;charset=utf-8' }), name);
}

/* =====================================================================
   4. PENYIMPANAN DEMO (localStorage)
   Hanya metadata pesanan dan gambar bukti yang sudah diperkecil.
   Dokumen dan laporan TIDAK pernah ditulis ke localStorage.
   ===================================================================== */
const Store = {
  db: null, mem: null,
  load() {
    let raw = null;
    try { raw = localStorage.getItem(CONFIG.STORAGE_KEY); } catch { raw = this.mem; }
    try { this.db = raw ? JSON.parse(raw) : null; } catch { this.db = null; }
    if (!this.db?.orders) {
      this.db = seed();
      try { const o = JSON.parse(localStorage.getItem(CONFIG.OLD_KEY))?.settings; if (o) for (const k of ['siteName', 'logo', 'maxMB', 'formats', 'retentionDoc', 'retentionReport', 'csvSep']) if (o[k] !== undefined) this.db.settings[k] = o[k]; } catch { /* tidak ada data lama */ }
      this.save();
    }
  },
  save() {
    const raw = JSON.stringify(this.db);
    try { localStorage.setItem(CONFIG.STORAGE_KEY, raw); return true; }
    catch (e) { this.mem = raw; if (e?.name === 'QuotaExceededError') toast('Penyimpanan browser penuh. Perubahan terakhir hanya bertahan sampai halaman ditutup.', true); return false; }
  },
  reset() { this.db = seed(); this.save(); }
};
const S = () => Store.db.settings;

function defaultSettings() {
  return {
    siteName: 'TeliTeks', tagline: 'Cek Similarity Dokumen, Praktis dan Terpercaya.', logo: '',
    infoText: 'Unggah dokumen, tulis namamu, lalu bayar pakai QRIS. Laporan PDF-nya bisa diunduh di sini tanpa membuat akun.',
    wa: CONFIG.ADMIN_WHATSAPP, email: '', address: '', open: '09:00', close: '23:00', // jam WIB, setiap hari
    bar: { on: true, claim: 'Dicek langsung di turnitin.com', claimSub: 'Memakai akses langganan kampus', plusA: 'Laporan PDF lengkap', plusASub: 'Unduh langsung di web', plusB: 'Tanpa bikin akun', plusBSub: 'Cukup tulis nama pemesan' },
    /* Harga pelanggan baru: untuk sejumlah pelanggan pertama (quota), masing-masing beberapa kali pesan (times). */
    offer: { on: true, price: 10000, quota: 20, times: 3 },
    methods: [
      { id: 'qris', type: 'qris', name: 'QRIS', holder: 'Warung Serba Ada', nmid: 'ID1025463652962', image: QRIS_IMG, note: 'Pindai dengan aplikasi bank atau dompet digital apa pun.', active: true }
    ],
    /* Payment gateway: hanya alamat backend. Server key TIDAK boleh ditaruh di sini. */
    gateway: { on: false, name: 'Midtrans', url: '' },
    packages: [
      { id: 'cek', name: 'Cek Similarity', price: 12000, eta: 24, desc: 'Satu harga untuk semua jenis dokumen', features: ['1 dokumen, 1 kali pemeriksaan', 'Laporan PDF dengan bagian yang ditandai', 'Rincian sumber internet, publikasi, dan tugas mahasiswa'], active: true }
    ],
    maxMB: 20, formats: ['pdf', 'docx'], retentionDoc: 14, retentionReport: 90, csvSep: ';'
  };
}

/* Data demonstrasi. Semua nama, nomor, dan nilai adalah rekaan dan ditandai "Contoh" di antarmuka. */
function seed() {
  const now = Date.now(), settings = defaultSettings();
  let r = 20260; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const people = ['Rara Anindya', 'Bagas Wicaksono', 'Hilmi Fathoni', 'Theresia Lumban', 'Yosua Manullang', 'Dewi Larasati', 'Galih Prakoso', 'Salma Azzahra'];
  const users = people.map((name, i) => ({ id: 'u' + i, name }));
  const docs = [['Skripsi Pengaruh Media Sosial terhadap Minat Baca', 'Skripsi'], ['Artikel Mitigasi Banjir Perkotaan', 'Jurnal / Artikel'], ['Makalah Etika Bisnis Digital', 'Makalah'], ['Laporan PKL Dinas Perhubungan', 'Laporan'], ['Tesis Strategi Pemasaran UMKM Kuliner', 'Tesis'],
    ['Proposal Penelitian Literasi Keuangan', 'Proposal'], ['Skripsi Analisis Rasio Keuangan BUMD', 'Skripsi'], ['Artikel Pemodelan Arus Lalu Lintas', 'Jurnal / Artikel'], ['Makalah Sosiologi Pedesaan', 'Makalah'], ['Laporan Praktikum Mikrobiologi', 'Laporan'], ['Bab 1-3 Skripsi Hukum Agraria', 'Skripsi'], ['Artikel Gizi Balita di Wilayah Pesisir', 'Jurnal / Artikel']];
  const orders = [], notices = [];
  const add = (u, hoursAgo, status, di, pi, extra = {}) => {
    const t0 = now - hoursAgo * HOUR, el = now - t0, at = (ms, k) => Math.round(t0 + Math.min(ms, el * k));
    const usr = users.find(x => x.id === u), pk = settings.packages[0], [docName, docType] = docs[di % docs.length], ix = FLOW.indexOf(status);
    const paidOn = at((.6 + rnd()) * HOUR, .3), sentOn = at(.4 * HOUR, .15), d = new Date(t0);
    const o = { id: `TT-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${(1000 + orders.length * 37).toString(36).toUpperCase().padStart(4, 'X')}`, token: 'contoh-' + orders.length, demo: true,
      name: usr.name, docName, docType, packageId: pk.id, packageName: pk.name, subtotal: pk.price, discount: 0, price: pk.price, eta: pk.eta, dueAt: null, note: '',
      file: { name: docName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + (di % 3 ? '.pdf' : '.docx'), size: Math.round((.4 + rnd() * 5) * 1048576), deletedAt: null },
      createdAt: t0, updatedAt: t0, status, payment: { state: 'unpaid', methodId: '', method: '', amount: 0, proof: null, submittedAt: null, verifiedAt: null, note: '' }, result: null, doneAt: null, log: [{ at: t0, by: 'Pelanggan', text: 'Pesanan dibuat' }] };
    const log = (t, by, text) => { o.log.push({ at: t, by, text }); o.updatedAt = t; };
    if (ix >= 1 || extra.paid) { const m = settings.methods[0]; Object.assign(o.payment, { state: 'pending', methodId: m.id, method: m.name, amount: extra.amount || o.price, proof: { name: 'bukti-contoh.jpg', demo: true }, submittedAt: sentOn }); log(sentOn, 'Pelanggan', 'Bukti pembayaran diunggah'); }
    if (ix >= 2 || extra.paid === 'ok') { o.payment.state = 'verified'; o.payment.verifiedAt = paidOn; o.dueAt = paidOn + pk.eta * HOUR; log(paidOn, 'Admin', 'Pembayaran disetujui'); }
    if (ix >= 3) log(at(1.9 * HOUR, .5), 'Admin', 'Masuk antrean pengecekan');
    if (ix >= 4) log(at(3 * HOUR, .65), 'Admin', 'Pemeriksaan dimulai');
    if (ix >= 5) { const t = at((4 + rnd() * pk.eta * .5) * HOUR, .9); o.doneAt = t; const sim = 8 + Math.floor(rnd() * 22); o.result = { similarity: sim, parts: { internet: Math.round(sim * .8), publikasi: Math.round(sim * .45), tugas: Math.round(sim * .55) }, report: { name: `laporan-contoh-${o.id}.pdf`, size: 1180, demo: true }, meta: { pages: 12 + Math.floor(rnd() * 80), words: 3100 + Math.floor(rnd() * 14000), filters: ['daftar pustaka'], sources: [], flags: 0 }, note: di % 2 ? 'Kutipan langsung dan daftar pustaka ikut terhitung. Cek kembali bagian yang ditandai.' : '', checkedAt: t }; log(t, 'Admin', 'Laporan diunggah dan pesanan selesai'); }
    if (extra.rejected) { o.payment.state = 'rejected'; o.payment.note = extra.rejected; log(at(1.5 * HOUR, .4), 'Admin', 'Bukti pembayaran ditolak: ' + extra.rejected); }
    if (CLOSED.includes(status)) { o.closedNote = extra.closed; log(at(2 * HOUR, .6), extra.by || 'Admin', STATUS[status].label + ': ' + extra.closed); }
    orders.push(o); return o;
  };
  let k = 0;
  for (let d = 172; d >= 4; d -= (d > 60 ? 4 : 1) + Math.floor(rnd() * (d > 60 ? 4 : 2.6))) { const u = k % 5 === 0 ? 'u0' : 'u' + (1 + (k * 3) % 7); add(u, d * 24 - Math.floor(rnd() * 7), 'selesai', k * 5 + 1, Math.floor(rnd() * 3)); k++; }
  add('u3', 60, 'selesai', 3, 1); add('u5', 47, 'dibatalkan', 8, 0, { closed: 'Pelanggan salah unggah dokumen', by: 'Pelanggan' });
  add('u6', 33, 'ditolak', 9, 0, { closed: 'Dokumen terkunci kata sandi' }); add('u7', 30, 'selesai', 4, 2);
  add('u0', 26, 'selesai', 5, 1); add('u2', 23, 'diproses', 6, 2); add('u0', 9, 'diproses', 0, 2); add('u4', 5, 'antrean', 7, 1); add('u5', 22, 'antrean', 1, 0); add('u1', 24, 'dibayar', 10, 2);
  add('u7', 21, 'menunggu_verifikasi', 11, 1); add('u6', 17, 'menunggu_verifikasi', 2, 0, { amount: 5000 }); add('u3', 1.6, 'menunggu_verifikasi', 4, 2);
  add('u2', 28, 'menunggu_pembayaran', 8, 1, { paid: 'x', rejected: 'Nomor pesanan pada bukti tidak terbaca' }); add('u4', .7, 'menunggu_pembayaran', 9, 0);
  const mine = orders.filter(o => o.name === people[0]).at(-1);
  notices.push({ id: 'n1', to: mine.id, orderId: mine.id, text: 'Dokumenmu sedang diperiksa admin.', at: mine.updatedAt, read: false });
  orders.filter(o => o.status === 'menunggu_verifikasi').forEach((o, i) => notices.push({ id: 'na' + i, to: 'admin', orderId: o.id, text: `${o.name} mengunggah bukti pembayaran.`, at: o.updatedAt, read: false }));
  /* Testimoni berupa hasil pengecekan. Dua yang pertama potongan laporan asli dari pemilik situs;
     nama penulis, judul, dan nomor kiriman tidak ikut ditampilkan. */
  const testimonials = [
    { id: 't-a', label: 'Esai lomba mahasiswa', similarity: 10, parts: { internet: 9, publikasi: 5, tugas: 8 }, pages: 37, words: 7964, at: Date.UTC(2026, 11, 13, 6, 45), img: 'a', approved: true },
    { id: 't-b', label: 'Esai lomba mahasiswa', similarity: 2, parts: { internet: 1, publikasi: 0, tugas: 2 }, pages: 10, words: 2417, at: Date.UTC(2026, 10, 29, 13, 51), img: 'b', approved: true }
  ];
  return { version: 3, settings, orders, notices, testimonials };
}

/* =====================================================================
   5. TITIK INTEGRASI PRODUKSI
   Setiap metode di bawah berisi perilaku demo + catatan penggantinya.
   ===================================================================== */
const Backend = {
  /* Pakai ini di produksi. Sesi disimpan di cookie HttpOnly + SameSite, bukan di JavaScript. */
  async request(method, path, body) {
    const res = await fetch(CONFIG.API_BASE_URL + path, { method, credentials: 'include', headers: body instanceof FormData ? {} : { 'Content-Type': 'application/json' }, body: body instanceof FormData ? body : body && JSON.stringify(body) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Permintaan gagal');
    return res.json();
  }
};

const Integrations = {
  /* Dokumen & laporan. Demo: hanya di memori tab, hilang saat dimuat ulang.
     PRODUKSI: unggah ke bucket privat lewat backend; unduh memakai signed URL berumur pendek
     yang baru diterbitkan setelah server memeriksa pemilik pesanan. Pindai malware sebelum disimpan. */
  files: {
    map: new Map(), ch: null, wait: new Map(),
    init() {
      try {
        this.ch = new BroadcastChannel('teliteks-files'); // antartab di browser yang sama, tanpa menyimpan ke disk
        this.ch.onmessage = ({ data: m }) => {
          if (m.ask && this.map.has(m.ask)) this.ch.postMessage({ rid: m.rid, file: this.map.get(m.ask) });
          if (m.file && this.wait.has(m.rid)) { this.wait.get(m.rid)(m.file); this.wait.delete(m.rid); }
        };
      } catch { this.ch = null; }
    },
    put(kind, id, file) { this.map.set(kind + ':' + id, file); },
    drop(kind, id) { this.map.delete(kind + ':' + id); },
    get(kind, id) {
      const key = kind + ':' + id;
      if (this.map.has(key)) return Promise.resolve(this.map.get(key));
      if (!this.ch) return Promise.resolve(null);
      return new Promise(ok => { const rid = uid('r'); this.wait.set(rid, f => { this.map.set(key, f); ok(f); }); this.ch.postMessage({ ask: key, rid }); setTimeout(() => { this.wait.delete(rid); ok(null); }, 350); });
    }
  },
  /* Payment gateway (Midtrans, Xendit, Tripay, dan sejenisnya). Halaman ini hanya bicara dengan backend milikmu:
       POST {url}/payments              {orderId, token, name, returnUrl}  ->  {checkoutUrl}
       GET  {url}/payments/{orderId}    header X-Order-Token               ->  {status: 'paid'|'pending'|'expired', amount, method, paidAt}
     Backend menghitung sendiri harganya, menyimpan server key, dan mengubah status HANYA dari webhook gateway
     yang tanda tangannya sudah diverifikasi. Jawaban ke halaman ini cuma untuk tampilan. */
  payment: {
    ready: () => S().gateway.on && /^https:\/\/\S+$/.test(S().gateway.url),
    async call(path, opt) { const r = await fetch(S().gateway.url.replace(/\/+$/, '') + path, opt), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || 'Payment gateway belum bisa dihubungi. Pakai QRIS dan unggah bukti.'); return j; },
    async createCharge(o) { const r = await this.call('/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: o.id, token: o.token, name: o.name, returnUrl: location.href }) }); if (!/^https:\/\//.test(r.checkoutUrl || '')) throw new Error('Alamat pembayaran dari gateway tidak valid.'); return r; },
    status(o) { return this.call('/payments/' + encodeURIComponent(o.id), { headers: { 'X-Order-Token': o.token } }); }
  },
  /* wa.me hanya membuka percakapan berisi teks. PRODUKSI (opsional): kirim template lewat
     WhatsApp Business API dari server; token tidak boleh ada di sisi klien. */
  whatsapp: {
    message: o => `Halo Admin ${S().siteName}, saya ingin mengonfirmasi pembayaran.\n\nNomor Pesanan: ${o.id}\nNama: ${o.name}\nDokumen: ${o.docName}\nPaket: ${o.packageName}\nTotal Pembayaran: ${rp(o.price)}\n\nBukti pembayaran telah saya unggah di website. Saya juga akan melampirkan ${LIVE ? '' : 'dokumen dan '}bukti transfer melalui WhatsApp.`,
    link: text => `https://wa.me/${normalizeWa(S().wa)}${text ? '?text=' + encodeURIComponent(text) : ''}`,
    result: o => `Halo ${o.name}, hasil pengecekan dokumenmu di ${S().siteName} sudah selesai.\n\nNomor Pesanan: ${o.id}\nDokumen: ${o.docName}\nSimilarity: ${o.result.similarity}%${o.result.note ? '\nCatatan: ' + o.result.note : ''}\n\nUnduh laporan PDF:\n${Service.privateLink(o)}`,
    /* Tanpa nomor pelanggan: WhatsApp meminta pengirim memilih chat tujuannya. */
    shareLink: text => `https://wa.me/?text=${encodeURIComponent(text)}`,
    isPlaceholder: () => /^620*$|^6280+$/.test(normalizeWa(S().wa)),
    async sendTemplate() { throw new Error('WhatsApp Business API belum terhubung.'); }
  },
  /* Pengiriman hasil. Di ponsel, share() membuka menu Bagikan dengan PDF sudah terlampir. Selebihnya WhatsApp
     dibuka dengan pesan terisi. PRODUKSI: POST /orders/:id/deliver mengirim PDF dari server. */
  delivery: {
    canShare: f => { try { return !!f && !!navigator.canShare?.({ files: [f] }); } catch { return false; } },
    async share(o, f) { const file = new File([f], o.result.report.name, { type: 'application/pdf' }); try { await navigator.share({ files: [file], text: Integrations.whatsapp.result(o) }); return true; } catch (e) { if (e.name === 'AbortError') return false; throw new Error('Berkas tidak bisa dibagikan dari browser ini. Unduh PDF lalu lampirkan manual.'); } },
    whatsapp: o => window.open(Integrations.whatsapp.shareLink(Integrations.whatsapp.result(o)), '_blank', 'noopener')
  },
  /* PRODUKSI: antrekan email / push / WhatsApp dari server setiap kali status berubah. */
  notify: { push(to, orderId, text) { Store.db.notices.unshift({ id: uid('n'), to, orderId, text, at: Date.now(), read: false }); Store.db.notices.length = Math.min(Store.db.notices.length, 120); } },
  /* Tidak ada API Turnitin yang diasumsikan. Admin memeriksa dengan akses resmi miliknya, lalu
     mengunggah laporan. Bila kelak ada API resmi, submit() dipanggil dari server. */
  similarity: { available: false, async submit() { throw new Error('Pemeriksaan otomatis belum tersedia. Unggah laporan secara manual.'); } }
};

/* =====================================================================
   6. LAYANAN (aturan bisnis)
   UI hanya memanggil Service. Pemeriksaan hak akses di sini meniru
   server; di produksi aturan yang sama WAJIB ditegakkan di backend.
   ===================================================================== */
const Session = { // hanya untuk admin
  mem: null,
  admin() { try { return sessionStorage.getItem(CONFIG.SESSION_KEY) === '1'; } catch { return this.mem; } },
  set(v) { this.mem = v; try { v ? sessionStorage.setItem(CONFIG.SESSION_KEY, '1') : sessionStorage.removeItem(CONFIG.SESSION_KEY); } catch { /* memori saja */ } }
};
/* Pelanggan tidak punya akun. Setiap pesanan punya token acak; perangkat yang memegang token boleh membukanya.
   Token diperoleh saat memesan, lewat tautan pribadi, atau dengan mencocokkan nomor pesanan + nama pemesan.
   PRODUKSI: token diperiksa di server, dan pencocokan nomor dibatasi jumlahnya (rate limit). */
const Access = {
  mem: {},
  all() { try { return JSON.parse(localStorage.getItem(CONFIG.ACCESS_KEY)) || {}; } catch { return this.mem; } },
  save(m) { this.mem = m; try { localStorage.setItem(CONFIG.ACCESS_KEY, JSON.stringify(m)); } catch { /* memori saja */ } },
  grant(o) { this.save({ ...this.all(), [o.id]: o.token }); },
  drop(id) { const { [id]: _, ...rest } = this.all(); this.save(rest); },
  has(o) { return !!o.token && this.all()[o.id] === o.token; }
};
const adminView = () => location.hash.startsWith('#/admin/');
const needAdmin = () => { if (!Session.admin()) throw new Error('Khusus admin.'); };
const nameKey = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
const service = () => S().packages[0];
/* Harga untuk nama ini. Kuota dihitung dari pesanan nyata yang tidak batal, data contoh tidak dihitung.
   PRODUKSI: hitung di server. Nama mudah diganti, jadi server perlu penanda lain bila kuota ingin ketat. */
function quoteFor(name) {
  const f = S().offer, base = service().price, k = nameKey(name), live = Store.db.orders.filter(o => !o.demo && !CLOSED.includes(o.status)), mine = live.filter(o => nameKey(o.name) === k);
  const takers = new Set(live.filter(o => o.offer).map(o => nameKey(o.name))), used = mine.filter(o => o.offer).length, on = f.on && f.price < base, left = on ? Math.max(0, f.quota - takers.size) : 0;
  const ok = on && (!k ? left > 0 : takers.has(k) ? used < f.times : left > 0 && !mine.length);
  return { ok, left, used, base, price: ok ? f.price : base, times: f.times, quota: f.quota, chance: used + 1 };
}
const wibNow = () => { const d = new Date(Date.now() + 7 * HOUR); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const openNow = () => { const a = mins(S().open), b = mins(S().close), n = wibNow(); return a === b || (a < b ? n >= a && n < b : n >= a || n < b); };
const hoursText = () => S().open === S().close ? 'Setiap hari, 24 jam' : `Setiap hari, ${S().open.replace(':', '.')}–${S().close.replace(':', '.')} WIB`;

const Service = {
  /* --- Admin --- PRODUKSI: POST /auth/admin/login di server, dengan verifikasi dua langkah. */
  loginAdminDemo() { if (CONFIG.MODE !== 'demo') throw new Error('Akses demo dinonaktifkan.'); Session.set(true); },
  logout() { Session.set(null); },

  /* --- Pesanan: pelanggan tanpa akun --- PRODUKSI: POST /orders, GET /orders/:id?token=... */
  mine() { return Store.db.orders.filter(o => Access.has(o)).sort((a, b) => b.createdAt - a.createdAt); },
  get(id) { // satu pintu akses: admin di halaman admin, atau perangkat yang memegang token pesanan
    const o = Store.db.orders.find(x => x.id === id);
    return o && ((adminView() && Session.admin()) || Access.has(o)) ? o : null;
  },
  tries: [],
  lookup(id, name) {
    const now = Date.now(); this.tries = this.tries.filter(t => now - t < 6e4);
    if (this.tries.length >= 5) throw new Error('Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.');
    const o = Store.db.orders.find(x => x.id === String(id).trim().toUpperCase() && nameKey(x.name) === nameKey(name));
    if (!o) { this.tries.push(now); throw new Error('Nomor pesanan dan nama pemesan tidak cocok.'); }
    Access.grant(o); return o;
  },
  openLink(id, token) { const o = Store.db.orders.find(x => x.id === id); if (o && token && o.token === token) { Access.grant(o); return true; } return false; },
  privateLink: o => location.href.split('#')[0] + `#/p/${o.id}/${o.token}`,
  openSamples() { const name = 'Rara Anindya'; Store.db.orders.filter(o => o.demo && o.name === name).slice(-4).forEach(o => Access.grant(o)); return this.mine().length; },
  newId() {
    const d = new Date(), A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let id;
    do { id = `TT-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` + [...crypto.getRandomValues(new Uint8Array(6))].map(b => A[b % 32]).join(''); } while (Store.db.orders.some(o => o.id === id));
    return id;
  },
  create(d) {
    const p = service(), q = quoteFor(d.name), t = Date.now(), id = this.newId();
    const o = { id, token: uid('k') + uid('').slice(1), name: d.name.trim().replace(/\s+/g, ' '), docName: d.docName.trim(), packageId: p.id, packageName: p.name, subtotal: q.base, discount: q.base - q.price, offer: q.ok, price: q.price, eta: p.eta, dueAt: null, note: '',
      file: { name: d.file.name, size: d.file.size, deletedAt: null }, consentAt: t, createdAt: t, updatedAt: t, status: 'menunggu_pembayaran',
      payment: { state: 'unpaid', methodId: '', method: '', amount: 0, proof: null, submittedAt: null, verifiedAt: null, note: '' }, result: null, doneAt: null, log: [{ at: t, by: 'Pelanggan', text: 'Pesanan dibuat' }] };
    Store.db.orders.push(o); Access.grant(o); Integrations.files.put('doc', id, d.file);
    Integrations.notify.push('admin', id, `Pesanan baru dari ${o.name}.`); Store.save(); return o;
  },
  submitProof(id, { method, amount, proof }) {
    const o = this.get(id);
    if (!o || o.status !== 'menunggu_pembayaran') throw new Error('Pesanan ini tidak sedang menunggu pembayaran.');
    Object.assign(o.payment, { state: 'pending', methodId: method.id, method: method.name, amount, proof, submittedAt: Date.now(), note: '' });
    this.move(o, 'menunggu_verifikasi', 'Pelanggan', 'Bukti pembayaran diunggah');
    Integrations.notify.push('admin', id, `${o.name} mengunggah bukti pembayaran.`); Store.save(); return o;
  },
  /* Dipanggil setelah gateway menyatakan lunas. Nominal harus sama persis dengan tagihan. */
  gatewayPaid(id, r) {
    const o = this.get(id); if (!o || o.status !== 'menunggu_pembayaran' || r.status !== 'paid') return false;
    if (+r.amount !== o.price) throw new Error('Nominal dari gateway tidak sama dengan tagihan. Hubungi admin.');
    const t = Date.now(), m = `${S().gateway.name}${r.method ? ' · ' + r.method : ''}`;
    Object.assign(o.payment, { state: 'verified', methodId: 'gateway', method: m, amount: +r.amount, submittedAt: t, verifiedAt: t, note: '' }); o.dueAt = t + o.eta * HOUR;
    this.move(o, 'dibayar', 'Sistem', 'Pembayaran lunas lewat ' + m); Integrations.notify.push('admin', id, `${o.name} membayar lewat ${m}.`); Store.save(); return true;
  },
  logWa(id) { const o = this.get(id); if (o) { o.log.push({ at: Date.now(), by: 'Pelanggan', text: 'Tautan WhatsApp dibuka (terkirim atau tidaknya tidak diketahui sistem)' }); Store.save(); } },
  cancelMine(id) {
    const o = this.get(id); if (!o || o.status !== 'menunggu_pembayaran') throw new Error('Pesanan hanya bisa dibatalkan sebelum bukti pembayaran dikirim.');
    o.closedNote = 'Dibatalkan oleh pelanggan'; this.move(o, 'dibatalkan', 'Pelanggan', 'Pesanan dibatalkan oleh pelanggan'); this.dropDoc(o); Store.save();
  },
  deleteDoc(id) { const o = this.get(id); if (!o || !(o.status === 'selesai' || CLOSED.includes(o.status))) throw new Error('Dokumen masih dipakai untuk pemeriksaan.'); this.dropDoc(o); o.log.push({ at: Date.now(), by: adminView() ? 'Admin' : 'Pelanggan', text: 'Dokumen dihapus dari sistem' }); Store.save(); },
  dropDoc(o) { Integrations.files.drop('doc', o.id); o.file.deletedAt = Date.now(); },

  /* --- Pesanan: admin --- PRODUKSI: /admin/orders..., wajib peran admin di server */
  all() { needAdmin(); return Store.db.orders; },
  move(o, status, by, text) { o.status = status; o.updatedAt = Date.now(); o.log.push({ at: o.updatedAt, by, text: text || STATUS[status].label }); if (status !== 'selesai') o.doneAt = null; },
  tell(o, text) { Integrations.notify.push(o.id, o.id, text); },
  approve(id, note) {
    needAdmin(); const o = this.get(id); if (o.payment.state !== 'pending') throw new Error('Tidak ada bukti yang menunggu verifikasi.');
    o.payment.state = 'verified'; o.payment.verifiedAt = Date.now(); o.payment.note = note || ''; o.dueAt = Date.now() + o.eta * HOUR;
    this.move(o, 'dibayar', 'Admin', 'Pembayaran disetujui' + (note ? ': ' + note : '')); this.tell(o, 'Pembayaranmu diterima. Dokumen akan masuk antrean.'); Store.save();
  },
  reject(id, note) {
    needAdmin(); const o = this.get(id); o.payment.state = 'rejected'; o.payment.note = note;
    this.move(o, 'menunggu_pembayaran', 'Admin', 'Bukti pembayaran ditolak: ' + note); this.tell(o, 'Bukti pembayaran belum sesuai: ' + note); Store.save();
  },
  /* Status yang boleh dipilih admin untuk pesanan ini. */
  allowed(o) {
    const paid = o.payment.state === 'verified', out = [];
    if (paid) { out.push('dibayar', 'antrean', 'diproses'); if (o.result?.report) out.push('selesai'); }
    else { out.push('menunggu_pembayaran'); if (o.payment.proof) out.push('menunggu_verifikasi'); }
    return [...out, 'ditolak', 'dibatalkan'].filter(s => s !== o.status);
  },
  setStatus(id, status, note) {
    needAdmin(); const o = this.get(id); if (!this.allowed(o).includes(status)) throw new Error('Perubahan status ini tidak diizinkan.');
    if (status === 'menunggu_verifikasi') o.payment.state = 'pending';
    if (CLOSED.includes(status)) o.closedNote = note;
    this.move(o, status, 'Admin', STATUS[status].label + (note ? ': ' + note : ''));
    if (status === 'selesai') o.doneAt = Date.now();
    this.tell(o, `Status pesanan: ${STATUS[status].label}.` + (note ? ' ' + note : '')); Store.save();
  },
  setDue(id, ts) { needAdmin(); const o = this.get(id); o.dueAt = ts; o.updatedAt = Date.now(); o.log.push({ at: o.updatedAt, by: 'Admin', text: 'Estimasi selesai diubah ke ' + fTime(ts) }); this.tell(o, 'Estimasi selesai: ' + fTime(ts)); Store.save(); },
  saveResult(id, { similarity, parts, meta, checkedAt, note, file }, finish) {
    needAdmin(); const o = this.get(id); if (o.payment.state !== 'verified') throw new Error('Pembayaran belum diverifikasi.');
    if (file) Integrations.files.put('report', id, file);
    const report = file ? { name: file.name, size: file.size, demo: !!file.sample } : o.result?.report;
    if (!report) throw new Error('Laporan PDF belum diunggah.');
    o.result = { similarity, parts, meta: file ? meta : o.result?.meta, checkedAt, note, report };
    if (finish) { this.move(o, 'selesai', 'Admin', 'Laporan diunggah dan pesanan selesai'); o.doneAt = Date.now(); this.tell(o, 'Laporan pemeriksaan sudah bisa diunduh.'); }
    else { o.updatedAt = Date.now(); o.log.push({ at: o.updatedAt, by: 'Admin', text: 'Draf hasil disimpan', internal: true }); }
    Store.save();
  },
  remove(id) { needAdmin(); Store.db.orders = Store.db.orders.filter(o => o.id !== id); Store.db.notices = Store.db.notices.filter(n => n.orderId !== id); Integrations.files.drop('doc', id); Integrations.files.drop('report', id); Store.save(); },
  logDelivery(id, text) { const o = Store.db.orders.find(x => x.id === id); o.log.push({ at: Date.now(), by: 'Admin', text, internal: true }); Store.save(); },
  clearDemo() { needAdmin(); const ids = new Set(Store.db.orders.filter(o => o.demo).map(o => o.id)); Store.db.orders = Store.db.orders.filter(o => !o.demo); Store.db.notices = Store.db.notices.filter(n => !ids.has(n.orderId)); Store.save(); return ids.size; },

  /* --- Testimoni: hasil pengecekan --- pelanggan memberi izin, admin menyetujui, nama dan judul tidak ikut */
  testimonials() { return Store.db.testimonials.filter(t => t.approved).sort((a, b) => b.at - a.at); },
  offerSample(id) {
    const o = this.get(id); if (!o || o.status !== 'selesai') throw new Error('Hanya untuk pesanan yang sudah selesai.');
    if (Store.db.testimonials.some(t => t.orderId === id)) throw new Error('Izin untuk pesanan ini sudah tersimpan.');
    const r = o.result; Store.db.testimonials.push({ id: uid('t'), orderId: id, label: 'Dokumen pelanggan', similarity: r.similarity, parts: r.parts, pages: r.meta?.pages, words: r.meta?.words, at: r.checkedAt, demo: !!o.demo, approved: false });
    Integrations.notify.push('admin', id, `${o.name} mengizinkan hasilnya ditampilkan.`); Store.save();
  },
  addSample(t) { needAdmin(); Store.db.testimonials.push({ id: uid('t'), approved: true, ...t }); Store.save(); },
  setTestimonial(id, approved) { needAdmin(); Store.db.testimonials.find(t => t.id === id).approved = approved; Store.save(); },
  dropTestimonial(id) { needAdmin(); Store.db.testimonials = Store.db.testimonials.filter(t => t.id !== id); Store.save(); },
  saveSettings(patch) { needAdmin(); Object.assign(S(), patch); return Store.save(); },

  /* --- Notifikasi --- */
  notices() { const my = Access.all(), adm = adminView(); return Store.db.notices.filter(n => adm ? n.to === 'admin' : n.to in my).sort((a, b) => b.at - a.at); },
  readAll() { this.notices().forEach(n => n.read = true); Store.save(); },

  /* --- Retensi --- PRODUKSI: jalankan sebagai cron di server dan hapus berkas di bucket. */
  applyRetention() {
    const now = Date.now(); let n = 0;
    for (const o of Store.db.orders) {
      const end = o.doneAt || (CLOSED.includes(o.status) ? o.updatedAt : 0); if (!end) continue;
      if (!o.file.deletedAt && now > end + S().retentionDoc * DAY) { Integrations.files.drop('doc', o.id); o.file.deletedAt = end + S().retentionDoc * DAY; o.log.push({ at: o.file.deletedAt, by: 'Sistem', text: 'Dokumen dihapus otomatis sesuai masa simpan' }); n++; }
      if (o.result?.report && !o.result.report.deletedAt && now > end + S().retentionReport * DAY) { Integrations.files.drop('report', o.id); o.result.report.deletedAt = end + S().retentionReport * DAY; n++; }
    }
    if (n) Store.save();
  }
};

/* =====================================================================
   7. PERHITUNGAN (semua angka berasal dari Store.db.orders)
   ===================================================================== */
const counts = o => o.payment.state === 'verified' && !CLOSED.includes(o.status);   // dihitung sebagai pendapatan
const revenue = list => sum(list.filter(counts), o => o.price);
const isOpen = o => o.status !== 'selesai' && !CLOSED.includes(o.status);
const inRange = (t, a, b) => t && (!a || t >= a) && (!b || t < b);
const dateIn = v => { if (!v) return 0; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const MON = new Intl.DateTimeFormat('id-ID', { month: 'short' }), MONTHY = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }), DM = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const weekStart = t => { const d = startOfDay(t); return addDays(d, -((new Date(d).getDay() + 6) % 7)); };
function buckets(orders, mode) {
  const out = [], t = startOfDay(Date.now());
  if (mode === '6b') { const n = new Date(); for (let i = 5; i >= 0; i--) { const a = new Date(n.getFullYear(), n.getMonth() - i, 1), b = new Date(n.getFullYear(), n.getMonth() - i + 1, 1); out.push({ a: a.getTime(), b: b.getTime(), label: MON.format(a), full: MONTHY.format(a) }); } }
  else for (let i = +mode - 1; i >= 0; i--) { const a = addDays(t, -i); out.push({ a, b: addDays(a, 1), label: DM.format(a), full: fDate(a) }); }
  for (const x of out) { x.n = orders.filter(o => inRange(o.createdAt, x.a, x.b)).length; x.r = revenue(orders.filter(o => inRange(o.payment.verifiedAt, x.a, x.b))); }
  return out;
}
/* Pelanggan dikenali dari nama pemesan, karena tidak ada akun. */
function customerList() {
  const m = new Map();
  for (const o of Store.db.orders) { const k = nameKey(o.name); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }
  return [...m.values()].map(l => { l.sort((a, b) => b.createdAt - a.createdAt); return { name: l[0].name, demo: l.every(o => o.demo), first: l.at(-1).createdAt, last: l[0].createdAt, n: l.length, open: l.filter(isOpen).length, offer: l.filter(o => o.offer && !CLOSED.includes(o.status)).length, r: revenue(l) }; }).sort((a, b) => b.last - a.last);
}
/* Rekap per periode: pesanan menurut tanggal pesan, pendapatan menurut tanggal pembayaran diverifikasi. */
function recap(orders, mode, a, b) {
  const map = new Map();
  const slot = t => {
    const d = new Date(t), k = mode === 'harian' ? startOfDay(t) : mode === 'mingguan' ? weekStart(t) : new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    if (!map.has(k)) map.set(k, { k, label: mode === 'harian' ? fDate(k) : mode === 'mingguan' ? `${DM.format(k)} – ${fDate(addDays(k, 6))}` : MONTHY.format(k), n: 0, done: 0, open: 0, paid: 0, r: 0 });
    return map.get(k);
  };
  for (const o of orders) {
    if (inRange(o.createdAt, a, b)) { const s = slot(o.createdAt); s.n++; if (o.status === 'selesai') s.done++; if (isOpen(o)) s.open++; }
    if (counts(o) && inRange(o.payment.verifiedAt, a, b)) { const s = slot(o.payment.verifiedAt); s.paid++; s.r += o.price; }
  }
  return [...map.values()].sort((x, y) => y.k - x.k);
}
const queueList = () => Store.db.orders.filter(o => WORKING.includes(o.status)).sort((a, b) => a.dueAt - b.dueAt); // tenggat terdekat dulu
