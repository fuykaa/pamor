# Latihan Otak

Latihan mental math, memori, logic, dan spasial. Dibangun dengan React, TypeScript, dan Vite;
bisa dipakai dengan keyboard di laptop atau layar sentuh di ponsel. Berjalan di browser, tanpa server backend.

## Menjalankan

Klik dua kali pintasan **Latihan Otak** di desktop (atau `Latihan Otak.cmd` di folder ini).
Jendela yang muncul di taskbar adalah server-nya; tutup jendela itu untuk berhenti.

Lewat terminal:

    npm install     # sekali saja
    npm start       # membuka http://localhost:5199

Hentikan dengan Ctrl+C di terminal.

## Tombol

| Layar | Tombol |
|---|---|
| Beranda | 1-4 pilih operasi, H Daily, R Rush, D Weakness drill, C Custom, P Progress, S Statistik |
| Custom | 1-4 pilih operasi, Enter mulai, J jadikan level saya, Esc beranda |
| Bermain | angka lalu Enter, Esc berhenti |
| Hasil | Enter main lagi, Esc beranda |
| Beranda | M bagian Math, E bagian Memori, L bagian Logic, A bagian Spasial |
| Beranda Spasial | 1 rotasi 2D, 2 rotasi 3D, 3 lipat kertas, P Progress, S cadangan |
| Beranda Logic | 1 ksatria vs pembohong, 2 puzzle urutan, P Progress, S cadangan |
| Beranda Memori | 1 span maju, 2 span mundur, 3 N-back, 4 recall kata, 5 Kenalan, P Progress, S cadangan |
| Statistik | E ekspor, I impor, Esc beranda |

## Aturan main

- Level 1-5 terpisah per operasi, dinilai tiap 10 jawaban:
  akurasi minimal 90% dan cukup cepat naik, di bawah 70% turun.
- Batas "cepat" awalnya tebakan, lalu mengikuti waktu tengahmu setelah 30 jawaban benar.
- Weakness drill: 20 soal, sekitar 70% dari skill yang salah atau lambat.
- Daily: 30 soal (20 campuran 4 operasi, 10 dari kelemahan). Hanya percobaan pertama tiap hari
  yang dicatat; kalau terhenti bisa dilanjutkan. Streak boleh bolong satu hari.
- Custom: level, operasi, dan lama bebas. Tidak mengubah level maupun rekor Rush. Soal Custom di atas
  levelmu tidak masuk daftar kelemahan, jadi tidak muncul di Drill dan Daily.
- Progress: grafik per hari dari Rush dan Daily, 30 hari terakhir yang ada datanya.

## Latihan memori

- Digit span: mulai 3 angka, benar bertambah satu, selesai setelah gagal dua kali di panjang yang sama.
- N-back: 20 huruf dinilai, 6 di antaranya target. Akurasi = rata-rata ketepatan pada target dan
  bukan target. Minimal 85% N naik, di bawah 70% turun.
- Recall kata: mulai 8 kata, 2 detik per kata. Teringat 80% ke atas bertambah 2, di bawah 50% berkurang 2.
- Kenalan: mulai 4 orang, 5 detik tiap orang, lalu 5 hitungan selingan sebelum menebak nama.
  Teringat 80% ke atas bertambah 1 orang, di bawah 50% berkurang 1.
  Wajahnya sintetis (lihat `src/assets/wajah/LISENSI.md`).
- Sesi yang dibatalkan (Esc atau tab ditinggal saat soal tampil) tidak dicatat.

## Latihan logic

- Satu sesi 5 soal, tanpa timer. Tiap soal punya tepat satu solusi (dicek dengan mencoba semua kemungkinan).
- Level 1-5 per latihan: 3 benar beruntun naik, 2 salah beruntun turun.
- Tiap soal dicatat begitu dijawab.

## Latihan spasial

- Satu sesi 10 soal. Rotasi: sama atau cermin (panah kiri/kanan). Lipat kertas: pilih 1-4.
- Level 1-5 dinilai di akhir sesi: 9 benar ke atas naik, 6 ke bawah turun.
- Bentuk dipilih yang kiral dan tanpa simetri putar, jadi jawabannya tidak pernah ganda.

## Data

Tersimpan di localStorage browser untuk alamat `localhost:5199`. Pakai browser yang sama,
dan ekspor cadangan sesekali: menghapus data browser ikut menghapus progres.

## Pengembangan

    npm test                    # tes logika (cepat)
    npm run test:e2e            # uji di browser, beberapa menit; butuh Edge atau Chrome
    npm run test:e2e -- logic   # hanya sebagian: tahap1, mode-math, memori, kenalan, logic, spasial, ponsel, ponsel-memori, ponsel-soal
    npm run build

Uji browser memakai port 5198 dan 9333, dan profil browser sementara, jadi progresmu tidak tersentuh.
Tambahkan `--simpan` untuk menyimpan tangkapan layarnya.
