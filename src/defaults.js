/* Dibuat otomatis dari sumber website. Setelah website berjalan, ubah lewat Pengaturan. */
export const DEFAULT_SETTINGS = {
  "siteName": "TeliTeks",
  "tagline": "Cek Similarity Dokumen, Praktis dan Terpercaya.",
  "logo": "",
  "infoText": "Unggah dokumen, tulis namamu, lalu bayar pakai QRIS. Laporan PDF-nya bisa diunduh di sini tanpa membuat akun.",
  "wa": "6282282998018",
  "email": "",
  "address": "",
  "open": "09:00",
  "close": "23:00",
  "bar": {
    "on": true,
    "claim": "Dicek langsung di turnitin.com",
    "claimSub": "Memakai akses langganan kampus",
    "plusA": "Laporan PDF lengkap",
    "plusASub": "Unduh langsung di web",
    "plusB": "Tanpa bikin akun",
    "plusBSub": "Cukup tulis nama pemesan"
  },
  "offer": {
    "on": true,
    "price": 10000,
    "quota": 20,
    "times": 3
  },
  "methods": [
    {
      "id": "qris",
      "type": "qris",
      "name": "QRIS",
      "holder": "Warung Serba Ada",
      "nmid": "ID1025463652962",
      "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEUAAABFAQAAAAA09haEAAACjElEQVR42o3S3UtTYRzA8d/znDOdIpovS2cy1zQ1oxl6UaaYFZIgA7c0yWYvaEZR4bKXA5JNixIdKJUXQbiRZUQ4RbuwOVJBw0qLHKkwX0qn1jI9vmznnL2cdRHdddHn6vsHfJEP/uAw/PWvIjQyJm25MbpgCjGzt9IWsjoEYuytmzQU+rrWAQM0Z9ydvQmAwZHLml4wWiAJ3ZpDs9cdDIjekQ0A8HMf+PjAlhuiNB8LjpMlk0RlpJMF/odF0sW3dlPIN9S3aU5+Wz1Bcu1RBtuqcHCChGmVcOhQ6inAnCbg80b6ehTg4PFHVXraVw+kcyrIrlTTgznILfVTJxhFF9uwQ+XoEF4uEAMZsvuNdLLLO19KbpQ9DZSKy9a+wEbtu8KdZH43izwZM68Fj/O8AyQbr8gqbxmmlSTOnS0+PuDW5SBue71B1INqFjCIDiQpQ5siAcPpih7faud1wHyFuM6l/voAgEMahQApMYWZK53mSy67BnDwzIdz3wqWbICYKkdp+66I/lpg/Bp0ZEQ4QWFXq2nAImkaBsQpz6808JzxOfBtlP398ksrizzqbWFHzCeWjGitZtH2MYZEo8g9NpeplzHpMYjd47Cu93OJctgMY8NHsgV5FIlKvQZevno7GbsXheX5cc5XWhwQkyK2DMoDgHQFnZFekPFbfgHj4nQl08V6FrFH5z1xLN9sIKG5lx97ksADJoyqkGPRkmoAh4xLsfdl9FHYfylTFfXsOwai0pZnPnttuV0MtKV1AQ4X+VHEPeFDT5JVHUsgWm66KlTclyRif5N8JZa9sx1gM79XQSiLCIqEkFH9J6CtWhKcozmslk7VAjNJN47Pze1ngQ4dia/YejCVQv954m/vBxxpBeS7FgAAAABJRU5ErkJggg==",
      "note": "Pindai dengan aplikasi bank atau dompet digital apa pun.",
      "active": true
    }
  ],
  "gateway": {
    "on": false,
    "name": "Midtrans",
    "url": ""
  },
  "packages": [
    {
      "id": "cek",
      "name": "Cek Similarity",
      "price": 12000,
      "eta": 24,
      "desc": "Satu harga untuk semua jenis dokumen",
      "features": [
        "1 dokumen, 1 kali pemeriksaan",
        "Laporan PDF dengan bagian yang ditandai",
        "Rincian sumber internet, publikasi, dan tugas mahasiswa"
      ],
      "active": true
    }
  ],
  "maxMB": 20,
  "formats": [
    "pdf",
    "docx"
  ],
  "retentionDoc": 14,
  "retentionReport": 90,
  "csvSep": ";"
};
export const DEFAULT_TESTIMONIALS = [
  {
    "id": "t-a",
    "label": "Esai lomba mahasiswa",
    "similarity": 10,
    "parts": {
      "internet": 9,
      "publikasi": 5,
      "tugas": 8
    },
    "pages": 37,
    "words": 7964,
    "at": 1797144300000,
    "img": "a",
    "approved": true
  },
  {
    "id": "t-b",
    "label": "Esai lomba mahasiswa",
    "similarity": 2,
    "parts": {
      "internet": 1,
      "publikasi": 0,
      "tugas": 2
    },
    "pages": 10,
    "words": 2417,
    "at": 1795960260000,
    "img": "b",
    "approved": true
  }
];
