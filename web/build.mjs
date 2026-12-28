import fs from 'fs';
/* Merakit website satu berkas dari folder ini. Jalankan: npm run rakit
   Hasil: public/index.html, server/defaults.js, header keamanan di vercel.json, dan pratinjau.html (mode demo, tidak ikut terpasang). */
import { fileURLToPath } from 'url';
const W=fileURLToPath(new URL('.',import.meta.url)).replace(/\/$/,''), B=W+'/..', r=f=>fs.readFileSync(`${W}/${f}`,'utf8');
const im=f=>'data:image/png;base64,'+fs.readFileSync(`${W}/img/${f}.png`).toString('base64');
const js=r('core.js')+'\n'+r('pdf.js')+'\n'+r('ui1.js')+'\n'+r('pub.js')+'\n'+r('ui2.js')+'\n'+r('live.js');
const names=new Set([...js.matchAll(/icon\('([a-z0-9-]+)'/g)].map(m=>m[1]));
const all=new Set(fs.readdirSync(`${B}/node_modules/lucide-static/icons`).map(f=>f.replace('.svg','')));
for(const m of js.matchAll(/'([a-z][a-z0-9-]*)'/g)) if(all.has(m[1])) names.add(m[1]);
const ic={}; for(const n of [...names].sort()){ if(!all.has(n)) throw 'ikon tidak ada: '+n; ic[n]=fs.readFileSync(`${B}/node_modules/lucide-static/icons/${n}.svg`,'utf8').replace(/<!--.*?-->/s,'').replace(/<svg[\s\S]*?>/,'').replace('</svg>','').replace(/\s+/g,' ').replace(/ \/>/g,'/>').trim(); }
const font=fs.readFileSync(`${B}/node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2`).toString('base64');
const fav=encodeURIComponent(js.match(/const LOGO = '(.*?)';/)[1].replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '));
const html=`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>TeliTeks | Cek Similarity Dokumen, Praktis dan Terpercaya.</title>
<meta name="description" content="Cek similarity skripsi, jurnal, makalah, dan laporan tanpa membuat akun. Bayar dengan QRIS, lalu unduh laporan PDF-nya.">
<meta name="theme-color" content="#1C1E22">
<script>/* tema dipasang sebelum halaman digambar */(()=>{let t;try{t=localStorage.getItem("teliteks:tema")}catch{}document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light")})()</script>
<link rel="icon" href="data:image/svg+xml,${fav}">
<style>
${r('style.css')}
/* DM Sans (SIL Open Font License 1.1), disematkan agar halaman bisa dibuka tanpa internet */
@font-face{font-family:"DM Sans";font-style:normal;font-display:swap;font-weight:100 1000;src:url(data:font/woff2;base64,${font}) format("woff2")}
</style>
</head>
<body>
<a class="skip" href="#main">Lewati ke isi</a>
<div id="app"></div>
<dialog id="dlg" aria-labelledby="dlg-t"></dialog>
<div id="toasts" aria-live="polite"></div>
<noscript>Aktifkan JavaScript untuk menggunakan halaman ini.</noscript>
<script>
'use strict';
/* TeliTeks: prototipe satu berkas. Ikon: Lucide (lisensi ISC).
   Daftar isi: 1 Konfigurasi, 2 Status, 3 Utilitas, 4 Penyimpanan demo, 5 Titik integrasi produksi,
   6 Layanan, 7 Perhitungan, 8 Komponen, 9-12 Halaman, 13 Dialog, 14 Aksi, 15 Router. */
${js}
const ICONS_READY = true;
</script>
</body>
</html>
`.replace("'use strict';",()=>`'use strict';\nconst QRIS_IMG = '${im('qris')}';\nconst REPORT_IMG = { a: '${im('lap-a')}', b: '${im('lap-b')}' }; // potongan laporan asli tanpa nama, judul, dan nomor kiriman\nconst ICONS = `+JSON.stringify(ic).replace(/<\/script/g,'<\\/script')+";").replace('\nconst ICONS_READY = true;','');
fs.writeFileSync(B+'/pratinjau.html',html); console.log(names.size,(html.length/1024|0)+'KB');
/* Versi untuk backend: MODE live, CSP dengan sidik jari skrip, dan pengaturan awal untuk server. */
import vm from 'vm'; import crypto from 'crypto';
if(!html.includes("MODE: 'demo',")) throw 'MODE tidak ditemukan';
const live=html.replace("MODE: 'demo',","MODE: 'live',").replace('<link rel="icon"','<link rel="manifest" href="/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/ikon-192.png">\n<link rel="icon"'); fs.writeFileSync(B+'/public/index.html',live);
const codes=[...live.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]); if(codes.length!==2) throw 'jumlah skrip '+codes.length; const h=codes.map(x=>`'sha256-${crypto.createHash('sha256').update(x).digest('base64')}'`).join(' ');
const csp=`default-src 'self'; script-src ${h}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self' data:; worker-src 'self'; manifest-src 'self'; frame-src blob:; object-src blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
const vj=JSON.parse(fs.readFileSync(B+'/vercel.json','utf8')); vj.headers=[{source:'/((?!api/).*)',headers:Object.entries({'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Strict-Transport-Security':'max-age=31536000'}).map(([key,value])=>({key,value}))}]; fs.writeFileSync(B+'/vercel.json',JSON.stringify(vj,null,2)+'\n');
const cx={}; vm.createContext(cx); const core=r('core.js'), cut=(a,z)=>{const i=core.indexOf(a);return core.slice(i,core.indexOf(z,i))};
vm.runInContext(`const QRIS_IMG='${im('qris')}';const CONFIG={ADMIN_WHATSAPP:'${core.match(/ADMIN_WHATSAPP: '(\d+)'/)[1]}'};${cut('function defaultSettings()','/* Data demonstrasi')};${cut('  const testimonials = [','  return { version')};globalThis.o=[defaultSettings(),testimonials]`,cx);
fs.writeFileSync(B+'/server/defaults.js','/* Dibuat otomatis dari sumber website. Setelah website berjalan, ubah lewat Pengaturan. */\nexport const DEFAULT_SETTINGS = '+JSON.stringify(cx.o[0],null,2)+';\nexport const DEFAULT_TESTIMONIALS = '+JSON.stringify(cx.o[1],null,2)+';\n');
