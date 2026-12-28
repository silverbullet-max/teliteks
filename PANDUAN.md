# Memasang TeliTeks

Backend ini berjalan di Cloudflare Workers. Websitenya sudah ikut di folder `public`, jadi sekali pasang keduanya langsung aktif di satu alamat.

Ada dua cara memasang. Pilih salah satu.

## Cara A: lewat browser, tanpa terminal

Cocok bila kamu hanya memegang HP atau tidak mau memasang apa pun di komputer.

1. Buka https://dash.cloudflare.com, lalu Workers & Pages > Create > Import a repository. Hubungkan GitHub dan pilih repositori `teliteks`.
2. Biarkan nama proyek `teliteks` dan deploy command `npx wrangler deploy`, lalu tekan Deploy. Basis data dan penyimpanan berkas dibuat otomatis.
3. Buka teliteks > Settings > Variables and Secrets > Add. Pilih jenis **Secret**, isi nama `ADMIN_PASSWORD`, lalu password admin minimal 10 karakter. Tekan Deploy.

Setiap perubahan di repositori otomatis terpasang.

## Cara B: lewat terminal di komputer

### Yang disiapkan

- Akun Cloudflare gratis: https://dash.cloudflare.com/sign-up
- Node.js versi 22 atau lebih baru di komputer: https://nodejs.org

### Pasang pertama kali

Buka terminal di folder ini, lalu jalankan satu per satu.

1. Pasang alatnya.
   ```bash
   npm install
   ```
2. Masuk ke Cloudflare. Browser akan terbuka, lalu tekan Allow.
   ```bash
   npx wrangler login
   ```
3. Pasang website. Basis data dan penyimpanan berkas dibuat otomatis.
   ```bash
   npx wrangler deploy
   ```
4. Buat password admin, minimal 10 karakter. Ketik saat diminta. Jangan ditulis di berkas mana pun.
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   ```

### Setelah terpasang

Alamat website muncul di akhir proses deploy, misalnya `https://teliteks.namamu.workers.dev`. Halaman admin ada di `/#/admin-masuk`.

Setelah masuk, coba satu pesanan sendiri dari HP sampai laporannya terunduh sebelum alamatnya dibagikan.

## Mengaktifkan Midtrans

Selama belum aktif, pelanggan membayar lewat QRIS dan kamu memverifikasi buktinya.

1. Daftar di https://dashboard.midtrans.com, lalu pilih mode **Sandbox**.
2. Ambil **Server Key** di Settings > Access Keys, lalu pasang di server.
   ```bash
   npx wrangler secret put MIDTRANS_SERVER_KEY
   ```
3. Di website, buka Pengaturan > Pembayaran, lalu centang "Aktifkan pembayaran otomatis Midtrans".
4. Coba bayar dengan simulator: https://simulator.sandbox.midtrans.com. Pesanan harus berubah menjadi "Pembayaran Diterima" sendiri.
5. Setelah akun produksi disetujui, ubah `MIDTRANS_PRODUCTION` menjadi `"true"` di `wrangler.jsonc`, jalankan lagi langkah 2 dengan Server Key produksi, lalu `npx wrangler deploy`.

Alamat notifikasi dikirim otomatis pada setiap tagihan. Kalau dashboard Midtrans memintanya, isi `https://alamat-websitemu/api/webhooks/midtrans`.

Cara bayar yang tampil diatur lewat `MIDTRANS_PAYMENTS`. Isinya sekarang hanya QRIS dan GoPay, karena biaya tetap virtual account terlalu besar untuk pesanan Rp12.000.

## Notifikasi pelanggan

Tidak perlu disiapkan, kuncinya dibuat otomatis oleh server. Pelanggan menekan "Aktifkan notifikasi" di halaman pesanan, lalu perangkatnya dikabari saat status berubah, walau website ditutup.

- Android, Windows, dan Mac: langsung dari browser.
- iPhone: website perlu ditambahkan ke Layar Utama dulu (Bagikan > Tambah ke Layar Utama). Petunjuknya tampil di halaman pesanan.
- Pelanggan yang tidak mengaktifkan tetap melihat statusnya di halaman Lacak dan unduh.

## Domain sendiri

Di dashboard Cloudflare, buka Workers & Pages > teliteks > Settings > Domains & Routes, lalu tambahkan domainmu.

## Yang berjalan sendiri

- Pesanan yang tidak dibayar dalam 24 jam ditutup, dokumennya dihapus, dan kuota pelanggan barunya kembali.
- Dokumen dan laporan dihapus sesuai masa simpan di Pengaturan.
- Tautan pribadi pelanggan bisa dibuka di perangkat mana pun.

## Batas paket gratis Cloudflare

Penyimpanan berkas total sekitar 1 GB dan 1.000 penyimpanan per hari. Tiap berkas paling besar 24 MB. Kalau penyimpanan hampir penuh, perpendek masa simpan dokumen di Pengaturan.

## Perintah lain

| Kebutuhan | Perintah |
|---|---|
| Mengganti password admin (semua sesi langsung keluar) | `npx wrangler secret put ADMIN_PASSWORD` |
| Melihat catatan kesalahan server | `npx wrangler tail` |
| Mencadangkan data pesanan | `npx wrangler d1 export DB --remote --output cadangan.sql` |
| Mencoba di komputer sendiri | isi `.dev.vars` dengan `ADMIN_PASSWORD=...`, lalu `npm run dev` |

Berkas cadangan berisi data pelanggan. Simpan di tempat yang aman.
