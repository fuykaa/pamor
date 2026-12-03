# Design

> Baca sebelum mengubah tampilan.

## Aesthetic direction

Utilitarian dan tenang: alat ukur, bukan game. Layar bermain hanya soal, jawaban, dan waktu.

## Dials

- DESIGN_VARIANCE 3, MOTION_INTENSITY 1, VISUAL_DENSITY 3.
  Sengaja di bawah default skill: pengguna meminta minim distraksi.

## Type

Geist Variable (teks), Geist Mono Variable (angka dan soal), dipasang lokal lewat @fontsource. `tabular-nums`.

## Color

Token OKLCH di `src/style.css`: netral hangat gelap (hue 80), satu aksen amber.
Hijau dan merah hanya untuk benar/salah, selalu disertai teks.

## Motion

Tidak ada animasi masuk atau transisi layar. Hanya tombol (120 ms) dan bar waktu (`transform`).

## Layout

Satu kolom 46rem, target laptop. Tanpa framework UI; TypeScript vanilla.

## Grafik

Satu seri per grafik, warna aksen, satu sumbu (akurasi dan waktu dipisah). Garis 2px, titik 8px,
keterangan saat hover, tabel sebagai alternatif. Garis putus = level berubah.

## Aturan

- Semua aksi bisa lewat keyboard dan tombol pintasannya terlihat.
- Tanpa emoji, tanpa ikon, tanpa suara.
- Satu-satunya gambar: potret sintetis di latihan Kenalan.

## Last updated

2026-12-03, build awal tahap 1.
2026-12-03, tambah Daily, Progress (grafik), dan Custom.
2026-12-03, tambah bagian Memori; beranda memakai tab Math / Memori.
2026-12-03, tambah tab Logic.
2026-12-03, tambah tab Spasial; gambar SVG memakai gradasi aksen untuk sisi kubus.
