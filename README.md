# TeliTeks

Website jasa cek similarity dokumen: pesan tanpa akun, bayar QRIS atau Midtrans, lacak status, dan unduh laporan PDF. Berjalan di Vercel dengan basis data Turso.

Cara memasang di Vercel dan mengaktifkan Midtrans ada di [PANDUAN.md](PANDUAN.md).

| Folder | Isi |
|---|---|
| `api/`, `server/` | Backend: pesanan, harga, akses, pembayaran, notifikasi |
| `public/` | Website yang dipasang. Hasil rakitan, jangan diubah langsung |
| `web/` | Sumber website. Setelah mengubahnya, jalankan `npm install` lalu `npm run rakit` |

Repositori ini publik. Jangan menyimpan password, server key, atau data pelanggan di sini. Semua rahasia dipasang lewat Environment Variables di Vercel.

Versi untuk Cloudflare Workers ada di branch `cloudflare`.
