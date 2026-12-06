# Menampilkan lagu yang sedang didengar

Situs menampilkan kotak ASCII `[ listening ]` / `[ last played ]`. GitHub Action membaca sumber data
setiap ±10 menit lalu menulis `docs/data/nowplaying.json`. Kunci API hanya ada di GitHub Secrets,
tidak pernah sampai ke browser pengunjung.

Ada tiga sumber untuk Action. **Dengan Premium, pakai bagian Realtime di bawah.** Tanpa Premium, pakai ListenBrainz (A).

| | A. ListenBrainz (disarankan) | B. Last.fm | C. Spotify Web API |
|---|---|---|---|
| Biaya | gratis | API key **butuh Last.fm Pro** | **hanya akun Premium** |
| Cara kerja | ListenBrainz mengimpor riwayat Spotify, Action membacanya | Spotify scrobble ke Last.fm | Action membaca Spotify langsung |
| Setup | akun + 1 variabel, tanpa secret | akun + API key | app developer + token OAuth |

Spotify memblokir Web API untuk app milik akun non-Premium. Di dashboard developer akan muncul banner
"Your application is blocked from accessing the Web API since you do not have a Spotify Premium
subscription", dan semua panggilan gagal dengan 403. Itu tidak bisa diperbaiki dari kode.

Batasan umum: data tidak real-time (bisa tertinggal 10-15 menit karena jadwal GitHub), file hanya
di-commit saat lagu atau status berubah, dan kotak tersembunyi sampai file berisi lagu.

## Realtime: Worker + Spotify Premium (disarankan bila Premium)

Cloudflare Worker (`worker/index.mjs`) membaca player Spotify langsung setiap request (cache 5 detik),
jadi situs dan README tertinggal hanya beberapa detik, bukan menit. Bila secret Spotify kosong atau
Spotify error, Worker otomatis memakai ListenBrainz. GitHub Action tetap jalan sebagai cadangan file.

- **Situs**: polling 10 detik, langsung fetch saat lagu diperkirakan selesai, progres `1:23 / 3:45` berdetik.
- **README profil**: `<img src="https://nowplaying.axwraith.workers.dev/">`. GitHub tidak bisa push ke
  README; gambar diperbarui setiap kali profil dibuka/di-refresh (header `no-cache` + `ETag`). Progress bar
  di SVG beranimasi sampai akhir lagu.

### 1. Token Spotify (sekali)
Ikuti bagian **C.1 dan C.2** di bawah (buat app, tambahkan akun Anda di **User Management**, jalankan
`scripts/spotify-auth.mjs`). Jangan tempel nilainya ke chat atau file yang di-commit.

### 2. Uji lokal
```bash
cp .dev.vars.example .dev.vars   # isi tiga nilai Spotify (file ini di-ignore git)
npm run worker:dev               # Worker di http://127.0.0.1:8787
npm run dev                      # situs di http://localhost:8765 (otomatis membaca Worker lokal)
```
Cek `http://127.0.0.1:8787/now.json` (harus ada `"source":"spotify"` dan `progressMs`) dan
`http://127.0.0.1:8787/` (kartu SVG). Skip lagu di Spotify: situs berganti dalam ±10 detik.

### 3. Uji staging (Worker terpisah, prod tidak tersentuh)
```bash
npx wrangler secret put SPOTIFY_CLIENT_ID --env staging
npx wrangler secret put SPOTIFY_CLIENT_SECRET --env staging
npx wrangler secret put SPOTIFY_REFRESH_TOKEN --env staging
npx wrangler deploy --env staging
```
Buka situs lokal dengan `?live=https://nowplaying-staging.<akun>.workers.dev/now.json`, dan tempel
`https://nowplaying-staging.<akun>.workers.dev/` sebagai gambar di README repo uji untuk melihat perilaku cache GitHub.

### 4. Produksi
Ulangi `wrangler secret put` tanpa `--env staging`, lalu `npx wrangler deploy`. Situs prod sudah membaca
`https://nowplaying.axwraith.workers.dev/now.json`.

## A. ListenBrainz (gratis, tanpa API key)

1. Buat akun di https://listenbrainz.org (bisa login dengan akun MusicBrainz).
2. Sambungkan Spotify: https://listenbrainz.org/settings/music-services/details/ > **Connect to Spotify**,
   aktifkan **Import listens**. Setelah itu riwayat putar Spotify Anda diimpor otomatis.
3. Pastikan profil Anda publik (itu default). Data publik dibaca tanpa token.
4. Di repo GitHub: **Settings > Secrets and variables > Actions > tab Variables**, buat variabel
   `LISTENBRAINZ_USER` = username ListenBrainz Anda. Ini bukan rahasia, jadi tidak perlu secret.
5. **Actions > Update now playing > Run workflow**.

Catatan: impor Spotify memeriksa riwayat secara berkala, jadi "sedang diputar" bisa tertinggal beberapa
menit dan lagu yang baru selesai mungkin muncul sebagai "last played".

## B. Last.fm (butuh Pro untuk API key)

1. Buat/masuk akun di https://www.last.fm (akun lama `Axwraith` bisa dipakai).
2. Sambungkan Spotify: https://www.last.fm/settings/applications > **Connect** pada Spotify.
   Mulai saat itu setiap lagu yang Anda putar di Spotify tercatat di Last.fm.
3. Pastikan privasi tidak menyembunyikan data: https://www.last.fm/settings/privacy, matikan
   **Hide recent listening information**.
4. Buat API key (gratis): https://www.last.fm/api/account/create. Nama aplikasi bebas.
5. Di repo GitHub: **Settings > Secrets and variables > Actions**
   - Secret baru: `LASTFM_API_KEY` = API key Anda.
   - (Opsional) tab **Variables**, variabel `LASTFM_USER` bila username Last.fm bukan `Axwraith`.
6. **Actions > Update now playing > Run workflow**. Setelah sukses, kotak muncul di situs.

## C. Spotify Web API (hanya Premium)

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

Di repo: **Settings > Secrets and variables > Actions > New repository secret**. Buat tiga secret (hanya dipakai bila `LASTFM_API_KEY` tidak diisi):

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

## Keamanan

Jangan menempelkan client secret, refresh token, atau API key ke chat, issue, atau screenshot.
Bila sempat terlihat orang lain: di dashboard Spotify pilih **Settings > View client secret > Rotate**
lalu buat ulang token; untuk Last.fm, hapus API key lama di https://www.last.fm/api/accounts dan buat yang baru.
