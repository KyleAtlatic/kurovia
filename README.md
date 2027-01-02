# Kurovia

Web baca manhwa berbahasa Indonesia dengan chat global, chat pribadi, status, dan voice room.
Online di <https://kurovia.roast.web.id>.

## Susunan folder

```
index.html        halaman utama (urutan <script> di sini penting)
CNAME             domain GitHub Pages
css/style.css     seluruh tampilan
js/
  inti.js         pengaturan Supabase dan alat bantu
  data.js         data akun, chat, teman, status (Supabase)
  api.js          klien API komik (Shinigami dan Kiryuu)
  tata.js         header, menu bawah, komponen umum
  chat.js         ruang chat, pesan suara, stiker
  komik.js        beranda, katalog, jadwal, peringkat, pustaka, detail, baca
  sosial.js       masuk/daftar, teman, status, profil
  admin.js        panel admin
  suara.js        voice room
  app.js          router, dijalankan paling akhir
assets/           gambar
database/         SQL untuk Supabase
```

## Menjalankan di komputer

```sh
python3 -m http.server 8000
```

Lalu buka <http://localhost:8000>.

## Deploy

- Web: GitHub Pages, dari isi repo ini.
- API: repo terpisah `kurovia-api`. Alamatnya diatur di `js/api.js` (`KUROVIA_API_BASE`).
- Voice room: jalankan `database/tambahan-voice.sql` sekali di Supabase > SQL Editor.

- Chat pribadi tanpa berteman: jalankan `database/chat-tanpa-berteman.sql` sekali di Supabase > SQL Editor.

- Blokir pengguna: jalankan `database/blokir.sql` sekali di Supabase > SQL Editor.

Di `js/inti.js` hanya boleh ada publishable/anon key Supabase, **jangan pernah** `service_role`.

## Setelah mengubah file

Naikkan angka `?v=` file tersebut di `index.html` supaya browser pengunjung mengambil versi baru.
Format kode: `npx prettier --write index.html css js`.

## Yang belum berfungsi

- Panel admin (tambah komik/bab) masih menulis ke Supabase, padahal komik sekarang dibaca dari API.
- Halaman Jadwal selalu kosong, dan Peringkat bernilai 0, karena daftar dari API belum mengirim hari rilis, rating, dan jumlah dibaca.
