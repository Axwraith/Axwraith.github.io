# Asset prompts: AXWRAITH (dark fantasy, frostbite)

Folder tujuan hasil: `docs/assets/img/art/` (simpan PNG/JPG asli apa adanya, saya yang kompres ke WebP).
Folder `design/` ini tidak ikut dipublikasikan oleh GitHub Pages (hanya `docs/` yang dilayani).

## Cara kerja (penting)
Generator AI sering gagal membuat latar transparan. Jadi semua elemen (kecuali latar penuh) dibuat di atas **hitam pekat murni** (#000000). Di situs, elemen itu dipasang dengan `mix-blend-mode: screen`, sehingga hitam jadi transparan tanpa perlu dipotong manual. Karena itu prompt selalu menyebut "pure black background".

Aturan umum untuk semua aset:
- Tanpa teks, huruf, logo, watermark, atau tanda tangan.
- Tanpa wajah manusia yang hidup. Hanya tengkorak, kerangka, siluet, dan lingkungan.
- Jika bisa, minta 2 sampai 4 variasi dan pilih yang paling gelap dan paling tajam.
- Hasil terbaik: ukuran mendekati yang tertera, format PNG atau JPG kualitas tinggi.

## Blok gaya (tempel di AWAL setiap prompt)
```
Dark fantasy concept art, grim and brutal, photorealistic painterly detail, in the style of Warcraft Frozen Throne and Diablo IV. Cold desaturated palette: soot black, steel blue-grey, pale bone, dried dark blood. Harsh cold rim light, volumetric fog, heavy frost, rust, decay, cracks, fine surface grain. No text, no watermark, no logo.
```

## Midjourney: parameter dan alur
Tambahkan di akhir setiap prompt (ganti `--ar` sesuai aset):
```
--ar 16:9 --style raw --stylize 200 --v 7 --no text, watermark, logo, signature, people, border
```
- `--style raw` mengurangi "pemanis" bawaan Midjourney, yang cenderung terlalu bersih dan terlalu terang untuk gaya kelam ini.
- `--stylize 200` cukup; naikkan ke 300 hanya jika hasilnya terlalu datar.
- Satu prompt menghasilkan 4 gambar. Pilih yang paling gelap dan paling kasar, lalu klik **Upscale (Subtle)** sampai ukurannya mencapai minimal yang tertera. Hasil dasar 16:9 sekitar 1456x816, jadi satu kali upscale 2x sudah cukup untuk 2560 piksel.
- Rasio ekstrem (1:4, 4:1) bisa ditolak atau tidak stabil. Kalau begitu pakai 1:2 (rantai) atau 2:1 (tulang di dasar); saya yang akan memotongnya.
- Latar "hitam pekat" sering keluar sebagai gradasi gelap, bukan #000000 murni. Itu tidak masalah, karena dipasang dengan blend `screen`.
- **Jangan unggah `design/layout-guide.png` ke Midjourney sebagai image prompt.** Kotak berwarna dan teksnya bisa ikut tergambar. Pakai deskripsi teks di prompt saja.
- Untuk menjaga satu gaya antar aset: setelah satu gambar bagus jadi, ambil kodenya (menu gambar → **Copy → Style reference code** atau tempel URL gambar) dan tambahkan `--sref <kode>` ke prompt aset berikutnya. Cocok untuk `skull-hero`, `bone-floor`, dan `gibbet` agar warnanya senada dengan `bg-hero`.

---

## 1. Latar utama: `bg-hero`
Rasio 16:9, minimal 2560x1440. Format JPG. Tidak perlu latar hitam; ini gambar penuh.

Sesuaikan dengan layout situs (lihat `design/layout-guide.png`, untuk dibaca manusia saja, bukan untuk diunggah ke generator):
- Judul AXWRAITH ada di kiri atas, menu di kiri tengah: bagian itu harus gelap dan sedikit detail.
- Pelat lagu ada di kanan bawah: tetap tenang, tanpa elemen terang.
- Detail utama (menara, reruntuhan, kabut) di tengah-kanan dan lantai bawah.
- Sangkar dan rantai dipasang terpisah dari kode, jadi jangan masukkan sangkar atau rantai besar ke latar.

```
[BLOK GAYA] Wide cinematic landscape of a ruined gothic citadel on a frozen mountain ridge at night, jagged black spires crowned with ice on the right half, broken stone arches, dead twisted trees, drifting snow and low ground mist, a faint pale moon high in the upper right behind thin clouds. The entire left 40% and the top-left corner are very dark, almost black, with only faint fog and no detail, because text will be placed there. The bottom-right area is calm and dark. Very dark overall, low-key lighting, deep blacks, heavy vignette, no characters, no chains, no cage. --ar 16:9
```

## 2. Tengkorak close-up: `skull-hero`
Rasio 1:1, minimal 1536x1536. Latar hitam murni.

```
[BLOK GAYA] A single weathered human skull, front three-quarter view, cracked cranium, missing teeth, empty black eye sockets, rust stains running from the sockets, patches of white frost and tiny ice crystals clinging to the bone, dark dried blood in the cracks, dramatic cold side lighting, centered, isolated on a pure black background (#000000), no floor, no props. --ar 1:1
```

## 3. Tumpukan tulang di dasar: `bone-floor`
Rasio kira-kira 4:1, minimal 2560x640. Latar hitam murni.

```
[BLOK GAYA] A horizontal strip of a pile of human skulls, femurs and ribs half buried in frozen ground, frost and ice crystals on the bones, dark soot and dried blood, seen from a low camera angle, the top edge of the pile fades softly into black, isolated on a pure black background (#000000). --ar 4:1
```

## 4. Rantai: `chain`
Rasio 1:4 (tinggi), minimal 512x2048. Latar hitam murni.

```
[BLOK GAYA] A single heavy iron chain hanging perfectly vertical from the top edge to the bottom edge, thick rusted links, flaking rust, pitting, frost on the upper surfaces of each link, a drop of dark blood on one link, cold rim light, centered, isolated on a pure black background (#000000). --ar 1:4
```
(Jika generator tidak mendukung rasio setinggi itu, pakai 1:2 atau 9:16.)

## 5. Sangkar gibbet dengan kerangka: `gibbet`
Rasio 2:3, minimal 1024x1536. Latar hitam murni.

```
[BLOK GAYA] A medieval iron gibbet cage hanging from a short chain, heavily rusted bars, a human skeleton slumped inside with the skull resting against the bars, tattered rotted cloth, frost and icicles on the cage, dried blood stains, cold moonlight from the upper right, full cage visible, isolated on a pure black background (#000000). --ar 2:3
```

## 6. Overlay frost tepi layar: `frost-overlay`
Rasio 16:9, minimal 2560x1440. Latar hitam murni.

```
Extreme close-up photograph of ice crystal frost growth spreading from all four edges of the frame toward the center, delicate fern-like ice crystals, sharp white and pale blue crystals, the center of the frame is pure black and empty, dense frost only at the borders, isolated on a pure black background (#000000), no objects, no text. --ar 16:9
```

## 7. Bingkai besi UI: `frame-iron`
Rasio 4:1, minimal 2400x600. Bagian tengah hitam murni (nanti jadi transparan).

```
[BLOK GAYA] A wide ornate gothic iron frame, front view, riveted heavy dark iron with rust, spiked corners, small skull ornaments at the corners, frost in the crevices, the entire interior of the frame is pure black and empty, isolated on a pure black background (#000000), flat orthographic view, no perspective. --ar 4:1
```

## 8. (Opsional) Ksatria kegelapan untuk lobby: `knight`
Rasio 2:3, minimal 1024x1536. Latar hitam murni.

```
[BLOK GAYA] A towering armored undead knight in heavy rusted plate armor, horned helm, glowing pale blue eyes inside the dark visor, tattered frozen cloak, a huge runed greatsword planted point-down in front of him, frost on the armor, chains wrapped around the arms, full body, symmetrical frontal pose, isolated on a pure black background (#000000). --ar 2:3
```

---

## Setelah gambar jadi
Beri nama file persis seperti judul tiap bagian (mis. `bg-hero.jpg`, `skull-hero.png`, `chain.png`) dan taruh di `docs/assets/img/art/`. Lalu bilang ke saya. Saya akan:
1. memeriksa tiap gambar (gelap, tajam, tanpa teks/watermark),
2. mengompres ke WebP dan membuat ukuran responsif,
3. menyusunnya ke halaman AXWRAITH dengan blend `screen`, parallax ringan, dan animasi rantai/tetesan darah dari kode.

Aset minimum agar mulai: **1 (bg-hero)**, **2 (skull-hero)**, **3 (bone-floor)**. Sisanya bisa menyusul.
