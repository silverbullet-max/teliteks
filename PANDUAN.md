# Memasang TeliTeks di Vercel

Semua langkah bisa dilakukan lewat browser. Setiap perubahan di branch `main` akan terpasang otomatis.

## Pilih paket yang sesuai

Paket gratis Vercel (Hobby) hanya untuk pemakaian pribadi yang tidak komersial, dan menerima pembayaran termasuk komersial. Untuk jasa berbayar seperti ini pakai paket Pro. Cek ketentuan terbarunya di https://vercel.com/docs/limits/fair-use-guidelines dan harganya di https://vercel.com/pricing.

## Pasang pertama kali

1. Masuk ke https://vercel.com dengan akun GitHub, lalu pilih **Add New > Project**. Pilih repositori `teliteks`, lalu tekan **Import**.
2. Biarkan pengaturan build apa adanya. Buka **Environment Variables**, tambahkan `ADMIN_PASSWORD` berisi password admin minimal 10 karakter, lalu tekan **Deploy**.
3. Buka proyeknya, pilih tab **Storage > Create Database > Turso**. Pilih lokasi yang paling dekat dengan Singapura, lalu hubungkan ke proyek `teliteks`. Variabel `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` terisi sendiri.
4. Buka tab **Deployments**, tekan titik tiga pada deployment teratas, lalu **Redeploy**. Langkah ini wajib supaya basis datanya terbaca.

Tabel dibuat otomatis saat website pertama kali dibuka. Halaman admin ada di `/#/admin-masuk`.

Sebelum membagikan alamatnya, coba satu pesanan sendiri dari HP sampai laporannya terunduh.

### Kalau ada masalah

| Pesan | Artinya |
|---|---|
| Basis data belum terhubung | Langkah 3 atau 4 belum selesai |
| ADMIN_PASSWORD belum dipasang di server | Variabelnya belum ada, atau kurang dari 10 karakter. Tambahkan di Settings > Environment Variables, lalu Redeploy |
| Server sedang bermasalah | Lihat rinciannya di tab Logs pada proyek |

## Mengaktifkan Midtrans

Selama belum aktif, pelanggan membayar lewat QRIS dan kamu memverifikasi buktinya.

1. Daftar di https://dashboard.midtrans.com, lalu pilih mode **Sandbox**.
2. Ambil **Server Key** di Settings > Access Keys. Di Vercel, tambahkan sebagai `MIDTRANS_SERVER_KEY` di Settings > Environment Variables, lalu Redeploy.
3. Di website, buka Pengaturan > Pembayaran, lalu centang "Aktifkan pembayaran otomatis Midtrans".
4. Coba bayar dengan simulator: https://simulator.sandbox.midtrans.com. Pesanan harus berubah menjadi "Pembayaran Diterima" sendiri.
5. Setelah akun produksi disetujui, ganti `MIDTRANS_SERVER_KEY` dengan kunci produksi, tambahkan `MIDTRANS_PRODUCTION` berisi `true`, lalu Redeploy.

Alamat notifikasi dikirim otomatis pada setiap tagihan. Kalau dashboard Midtrans memintanya, isi `https://alamat-websitemu/api/webhooks/midtrans`.

Cara bayar bawaannya hanya QRIS dan GoPay, karena biaya tetap virtual account terlalu besar untuk pesanan Rp12.000. Untuk mengubahnya, tambahkan variabel `MIDTRANS_PAYMENTS`, misalnya `other_qris,gopay,bca_va`.

## Notifikasi pelanggan

Tidak perlu disiapkan, kuncinya dibuat otomatis oleh server. Pelanggan menekan "Aktifkan notifikasi" di halaman pesanan, lalu perangkatnya dikabari saat status berubah, walau website ditutup.

- Android, Windows, dan Mac: langsung dari browser.
- iPhone: website perlu ditambahkan ke Layar Utama dulu (Bagikan > Tambah ke Layar Utama). Petunjuknya tampil di halaman pesanan.

## Domain sendiri

Di proyek Vercel, buka Settings > Domains, lalu tambahkan domainmu.

## Yang berjalan sendiri

- Pesanan yang tidak dibayar dalam 24 jam ditutup, dokumennya dihapus, dan kuota pelanggan barunya kembali.
- Dokumen dan laporan dihapus sesuai masa simpan di Pengaturan.
- Pembersihan berjalan paling sering sekali sejam saat website dikunjungi, dan paling lambat sekali sehari.

## Penyimpanan

Data dan berkas pelanggan disimpan di Turso. Tiap berkas paling besar 24 MB. Pantau pemakaiannya di dashboard Turso, dan perpendek masa simpan dokumen di Pengaturan bila hampir penuh. Cadangan data berisi informasi pelanggan, jadi simpan di tempat yang aman.

## Versi Cloudflare

Versi untuk Cloudflare Workers disimpan di branch `cloudflare`, lengkap dengan panduannya.
