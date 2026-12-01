# Menampilkan lagu Spotify yang sedang didengar

Situs menampilkan kotak ASCII `[ listening ]` / `[ last played ]` dari akun Spotify Anda.
Caranya: GitHub Action membaca Spotify setiap ±10 menit lalu menulis `docs/data/nowplaying.json`.
Token rahasia hanya ada di GitHub Secrets, tidak pernah sampai ke browser pengunjung.

Batasan yang jujur:
- Data tidak real-time: bisa tertinggal 10–15 menit (jadwal GitHub bisa tertunda).
- File hanya di-commit saat lagu atau status berubah, jadi riwayat git tidak dibanjiri.
- Kotak tetap tersembunyi sampai file berisi lagu.

## 1. Buat app Spotify (sekali)

1. Buka https://developer.spotify.com/dashboard dan masuk dengan akun Spotify Anda.
2. **Create app**. Nama bebas. Di **Redirect URI** isi persis:
   `http://127.0.0.1:8888/callback`
3. Centang **Web API**, simpan. Dari **Settings** catat **Client ID** dan **Client secret**.

## 2. Ambil refresh token (sekali, di komputer Anda)

```bash
SPOTIFY_CLIENT_ID=isi_client_id SPOTIFY_CLIENT_SECRET=isi_client_secret node scripts/spotify-auth.mjs
```

Salin URL yang dicetak ke browser, setujui akses, lalu salin `SPOTIFY_REFRESH_TOKEN` yang muncul di terminal.
Scope yang diminta hanya baca: `user-read-currently-playing` dan `user-read-recently-played`.

## 3. Simpan sebagai GitHub Secrets

Di repo: **Settings > Secrets and variables > Actions > New repository secret**. Buat tiga secret:

- `SPOTIFY_CLIENT_ID`
- `SPOTIFY_CLIENT_SECRET`
- `SPOTIFY_REFRESH_TOKEN`

Jangan menaruh nilai ini di file mana pun di repo.

## 4. Jalankan

**Actions > Update now playing > Run workflow**. Setelah sukses, `docs/data/nowplaying.json` terisi dan
kotak muncul di situs (GitHub Pages butuh satu atau dua menit untuk memperbarui).

## Pemutar lagu pilihan (opsional)

Terpisah dari di atas: pengunjung bisa memutar satu lagu pilihan Anda lewat pemutar ASCII.
Isi atribut di `docs/index.html` pada elemen `#player`:

```html
<div class="player" id="player" data-track="spotify:track:ID_LAGU" data-title="Judul" data-artist="Artis" hidden></div>
```

ID lagu ada di link Spotify: `https://open.spotify.com/track/ID_LAGU`.
Tidak ada permintaan ke Spotify sampai pengunjung menekan play. Tanpa login Spotify, yang terputar
pratinjau 30 detik; pengunjung yang login mendapat lagu penuh.

## Jika Action gagal dengan 403

Spotify menjelaskan alasannya di log (bagian setelah `failed: 403`). Penyebab yang paling umum:

1. **Akun belum didaftarkan di app (mode Development).** Di dashboard: app > **Settings > User Management**,
   tambahkan nama dan email akun Spotify yang dipakai saat `spotify-auth.mjs`. Ini penyebab terbanyak.
2. **Scope kurang.** Token harus dibuat dengan `user-read-currently-playing` dan `user-read-recently-played`.
   Jalankan ulang `scripts/spotify-auth.mjs`, setujui layar izin yang muncul, lalu ganti secret `SPOTIFY_REFRESH_TOKEN`.
3. **Syarat akun Spotify.** Spotify membatasi app mode Development; pemilik app mungkin perlu Premium.
   Cek pengumuman terbaru di dashboard developer, karena aturan ini bisa berubah.
