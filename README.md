# TeliTeks

Website jasa cek similarity dokumen: pesan tanpa akun, bayar QRIS atau Midtrans, lacak status, dan unduh laporan PDF. Berjalan di Cloudflare Workers dengan D1 dan KV.

Cara memasang, mengaktifkan Midtrans, dan mencadangkan data ada di [PANDUAN.md](PANDUAN.md).

| Folder | Isi |
|---|---|
| `src/worker.js` | Backend: pesanan, harga, akses, pembayaran, notifikasi |
| `public/` | Website yang dipasang. Hasil rakitan, jangan diubah langsung |
| `web/` | Sumber website. Setelah mengubahnya, jalankan `npm install` lalu `npm run build` |

Repositori ini publik. Jangan menyimpan password, server key, atau data pelanggan di sini. Semua rahasia dipasang lewat Cloudflare.
