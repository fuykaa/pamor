# Pamor

*Forge a sharper mind, one rep at a time.*

Latihan singkat untuk mental math, memori, penalaran logis, dan spasial, yaitu jenis kemampuan yang
sering muncul di psikotes dan tes potensi. Soal dibuat otomatis dan levelnya menyesuaikan kemampuan. Bisa
dimainkan dengan keyboard di laptop atau layar sentuh di ponsel, dipasang sebagai app (PWA), dan jalan
tanpa internet. Semua data tersimpan di perangkat: tanpa akun dan tanpa iklan. Hanya Battle (dua pemain)
yang memakai internet, dan server tidak menyimpan apa pun.

<p>
  <img src="docs/laptop-beranda.png" alt="Beranda Spasial di laptop: tiap mode menampilkan soal aslinya dalam ukuran mini" width="62%" />
  <img src="docs/ponsel-kenalan.png" alt="Latihan Kenalan di ponsel: wajah dan kolom tebak nama" width="28%" />
</p>

## Isi

| Bagian | Latihan |
|---|---|
| Math | Daily, Rush 60 detik, Weakness drill, Custom, Kraepelin (tes koran psikotes); 4 operasi masing-masing 5 level |
| Memori | Digit span maju dan mundur, N-back, recall kata, Kenalan (hafal wajah dan nama) |
| Logic | Ksatria vs pembohong, puzzle urutan antrean |
| Spasial | Rotasi 2D, rotasi 3D (kubus), lipat kertas, hitung kubus dari tampak atas, depan, dan kanan |
| Battle | Dua pemain lewat kode ruang: Math atau Hitung kubus (rebutan jawaban benar, pertama ke 7 poin), atau Digit span gugur |

Ada juga grafik Progress per hari, statistik per skill, dan ekspor/impor cadangan data.

Namanya diambil dari *pamor*, pola berkilau di bilah keris yang terbentuk karena logamnya dilipat dan
ditempa berulang kali sampai tajam. Begitu juga cara kerja app ini: latihan singkat, diulang tiap hari.

## Studi kasus

### Masalahnya

Pemilik proyek, seorang mahasiswa, merasa kemampuan dasar seperti berhitung di kepala dan menalar soal
mulai tumpul karena terbiasa bertanya ke AI. Yang dibutuhkan adalah latihan harian singkat yang soalnya
tidak habis, tingkat kesulitannya pas, dan bisa dibuka kapan saja.

### Keputusan utama

**Soal dibangkitkan, bukan diambil dari bank soal.** Masalahnya, soal buatan mesin bisa salah kunci atau
punya lebih dari satu jawaban. Maka setiap jenis soal punya penjaminnya sendiri:

- Logic: setiap soal diperiksa pemecah yang mencoba semua kemungkinan. Soal hanya dipakai kalau
  solusinya tepat satu.
- Rotasi: bentuk dipilih yang kiral dan tanpa simetri putar (dicek terhadap semua rotasinya, 24 untuk
  susunan kubus), jadi "sama" dan "cermin" tidak pernah tertukar.
- Lipat kertas: jawaban dihitung dengan mensimulasikan lipatan. Dua pengecoh punya jumlah lubang dan
  simetri yang sama dengan jawaban, jadi jawaban tidak bisa ditebak hanya dengan menghitung lubang. Satu
  pengecoh lagi meniru kesalahan umum saat membuka lipatan.
- Hitung kubus: dari tiga tampak saja, jumlah kubus sering tidak bisa dipastikan. Soal hanya dipakai
  kalau tidak ada susunan lain dengan tampak yang sama. Aturan pemeriksanya dibuktikan di unit test
  dengan mencoba semua 262.144 susunan 3×3 setinggi 3.

**Level adaptif per skill.** Math dinilai tiap 10 jawaban (akurasi dan kecepatan), logic dari benar atau
salah beruntun, spasial per sesi. Weakness drill memilih soal dari skill yang sering salah atau lambat.

**Data di perangkat, tanpa akun.** Tidak ada server berarti tidak ada biaya, tidak ada data pribadi yang
dikumpulkan, dan app tetap jalan offline. Konsekuensinya, progres tidak sinkron antar perangkat. Sebagai
gantinya ada ekspor dan impor cadangan, dan isi berkas impor divalidasi ketat.

**Dari laptop ke ponsel.** Versi pertama ditulis dengan TypeScript biasa, khusus laptop dan keyboard.
Supaya bisa dicoba teman lewat ponsel, app ditulis ulang dengan React secara bertahap: Math dulu, lalu
Memori, lalu Logic dan Spasial. Uji browser versi lama dipakai sebagai pengaman dan tidak diubah selama
penulisan ulang. Kalau uji lama tetap lolos, perilaku di laptop tidak berubah. Di ponsel, setiap aksi
yang dulu butuh Enter, spasi, atau Esc mendapat tombol sendiri: keypad angka, tombol "Sama" untuk N-back,
dan nama yang diketuk berurutan untuk puzzle antrean.

<p>
  <img src="docs/ponsel-urutan.png" alt="Puzzle urutan di ponsel: nama diketuk dari depan ke belakang" width="30%" />
  <img src="docs/ponsel-lipat-kertas.png" alt="Lipat kertas level 5 di ponsel: tiga lipatan, empat pilihan" width="30%" />
</p>

**Battle tanpa server sendiri.** Supabase Realtime (Broadcast) hanya meneruskan pesan di dalam satu ruang;
tidak ada tabel dan tidak ada yang disimpan. HP pembuat ruang menjadi wasit dan memegang jalannya
pertandingan. Soal tidak dikirim: kedua HP membuatnya sendiri dari benih acak yang sama. Supaya sinyal
lambat tidak otomatis kalah, wasit tidak memakai urutan pesan tiba, tapi waktu reaksi yang diukur di HP
masing-masing (dari soal tampil sampai dijawab), dengan jeda 0,3 detik untuk menunggu jawaban yang lebih
lambat sampai. Batasannya: waktu reaksi dilaporkan HP pemain, jadi bisa dipalsukan; untuk main antar
teman itu diterima. Uji browsernya memakai dua tab yang tersambung lewat BroadcastChannel, tanpa internet.

**Offline tanpa dependensi tambahan.** Service worker-nya ditulis sendiri (sekitar 40 baris, lihat
`src/sw.js` dan plugin di `vite.config.ts`). Semua berkas hasil build, termasuk 479 wajah untuk latihan
Kenalan, disimpan saat app pertama dibuka. Nama cache diturunkan dari isi build, jadi versi baru terpasang
sendiri. Versi baru tidak diaktifkan di tengah sesi: begitu siap, beranda menawarkan "Muat ulang", dan
app memeriksa versi baru setiap kali dibuka lagi dari latar belakang.

### Pengujian

- **167 tes unit** (Vitest) untuk generator soal, penilaian level, pemecah soal, dan geometri.
- **388 pemeriksaan di browser sungguhan** (Edge atau Chrome tanpa jendela, dikendalikan langsung lewat
  Chrome DevTools Protocol tanpa library uji), dibagi ke 10 skenario untuk laptop, ponsel, dan offline.
- Uji browser **memecahkan soal dari apa yang tampil di layar**, tidak membaca kunci dari kode. Pemecah
  logic membaca kalimat soal, pemeriksa rotasi mengukur posisi kotak di layar, dan pemeriksa lipat kertas
  melipat ulang dari gambar. Dengan begitu, teks, gambar, dan kunci terbukti saling cocok.
- Uji offline benar-benar mematikan server uji, lalu memastikan app tetap terbuka dan wajah Kenalan tetap
  tampil.

Beberapa bug yang tertangkap dengan cara ini:

- Pengecoh lipat kertas bisa ditebak dengan menghitung lubang.
- Jawaban memori yang benar tampil merah.
- Di ponsel tidak ada cara berhenti dari latihan.
- Service worker memperlambat setiap pemuatan halaman dari sekitar 160 ms menjadi 500 ms. Setelah
  perbaikan, pemuatannya sekitar 90 ms.

### Keterbatasan

- Belum ada sinkronisasi antar perangkat.
- Dampaknya nyata tapi spesifik: kamu jadi lebih cepat di jenis soal yang dilatih. Riset belum
  menunjukkan bahwa latihan semacam ini menaikkan kecerdasan secara umum. Halaman Tentang di app
  menyebutkan ini apa adanya.
- Pengujian ponsel otomatis memakai emulasi layar sentuh. Di perangkat sungguhan, app baru dicoba
  manual di satu ponsel Android dengan Chrome; iPhone/Safari belum diuji.

### Cara dibuat

Kode ditulis dengan bantuan asisten AI (Claude Code). Arah produk, prioritas, dan uji coba ditentukan
pemilik proyek.

## Menjalankan

    npm install     # sekali saja
    npm start       # membuka http://localhost:5199

Di Windows bisa juga klik dua kali `Pamor.cmd`. Jendela yang muncul adalah server-nya; tutup
jendela itu untuk berhenti.

Untuk mencoba dari ponsel di Wi-Fi yang sama, jalankan `npm run dev -- --host` lalu buka alamat
"Network" yang tampil. Selama perintah itu jalan, app bisa dibuka siapa pun di jaringan tersebut.

### Membuat versi online

    npm run build   # hasilnya di folder dist/

Isi `dist/` adalah situs statis biasa dan bisa ditaruh di hosting statis mana pun (GitHub Pages,
Netlify, Cloudflare Pages), termasuk di subfolder. Service worker hanya aktif di hasil build, tidak saat
`npm start`.

Battle butuh proyek Supabase (paket gratis cukup) dengan Realtime menyala. Isi `.env.local`:

    VITE_SUPABASE_URL=https://xxxx.supabase.co
    VITE_SUPABASE_KEY=<publishable key>

Di GitHub Actions, isi keduanya sebagai *repository variables* dengan nama yang sama. Tanpa keduanya,
tombol Battle disembunyikan dan app lain tetap jalan seperti biasa.

## Aturan main

- **Math:** level 1-5 per operasi, dinilai tiap 10 jawaban. Naik kalau minimal 9 benar dan cukup cepat,
  turun kalau kurang dari 7 benar. Batas "cepat" awalnya perkiraan, lalu mengikuti waktu tengahmu setelah
  30 jawaban benar.
- **Daily:** 30 soal (20 campuran, 10 dari kelemahan), selalu keempat operasi supaya hasil antarhari bisa
  dibandingkan. Hanya percobaan pertama tiap hari yang dicatat. Rush dan Weakness drill memakai operasi yang
  dicentang di beranda; Custom punya pilihan operasinya sendiri.
  Streak boleh bolong satu hari.
- **Custom:** tidak mengubah level atau rekor. Soal di atas levelmu tidak masuk daftar kelemahan.
- **Kraepelin:** 10, 25, atau 50 lajur, pindah lajur tiap 15 detik dengan getar dan bunyi (bisa dimatikan).
  Layar siap menampilkan contoh lajur yang bergerak, dan ada "Coba 1 lajur" yang tidak dicatat.
  Jawaban salah tidak ditandai sampai tes selesai, seperti tes aslinya. Hasilnya kecepatan, ketelitian,
  keajegan (selisih lajur terbanyak dan tersedikit), dan ketahanan (kemiringan garis jumlah jawaban per
  lajur). Ini versi latihan: norma penilaian psikolog tidak ditiru. Uji browsernya mempercepat jam browser
  30 kali supaya 10 lajur selesai dalam beberapa detik.
- **Digit span:** mulai 3 angka, selesai setelah dua kali gagal di panjang yang sama.
- **N-back:** 20 huruf dinilai, 6 di antaranya target. Akurasi dihitung sebagai rata-rata ketepatan pada
  target dan bukan target, jadi diam saja atau menekan terus sama-sama dapat 50%. N naik hanya kalau
  salah paling banyak 1 (target terlewat ditambah salah pencet), turun kalau akurasi di bawah 70%.
- **Recall kata dan Kenalan:** jumlahnya bertambah satu hanya kalau salah paling banyak 1, berkurang
  kalau yang teringat di bawah 50%. Aturan ketat ini datang dari masukan penguji: lupa 2 kata tapi tetap
  naik terasa terlalu lunak.
  Kenalan memakai 5 hitungan selingan sebelum menebak nama.
- **Logic:** 5 soal per sesi. Naik setelah 3 benar beruntun, turun setelah 2 salah beruntun.
- **Spasial:** 10 soal per sesi. Naik kalau 9 ke atas benar, turun kalau 6 ke bawah.
- **Battle:** pertama ke 7 poin. Batas waktu per soal makin panjang untuk soal sulit (Math 15, 25, atau 45
  detik; Hitung kubus 20 sampai 45 detik), dan bar waktunya baru memerah di 5 detik terakhir. Jawaban benar dengan waktu reaksi tercepat dapat poin,
  yang salah terkunci di soal itu. Lawan hilang 30 detik di tengah pertandingan berarti menang WO. Riwayat
  menang dan kalah tersimpan di perangkat masing-masing.
- **Battle Digit span:** deret yang sama tampil di kedua layar mulai 4 angka, lalu keduanya mengetik ulang
  (tanpa pilihan jawaban). Keduanya benar: deret bertambah satu. Keduanya salah: diulang dengan deret baru
  sepanjang itu. Satu salah: yang benar menang. Tersedia Maju dan Mundur.
- Sesi memori yang dibatalkan (Esc, Berhenti, atau tab ditinggal saat soal tampil) tidak dicatat. Soal
  logic dan spasial dicatat begitu dijawab.

Daftar tombol keyboard ada di halaman Tentang (tekan T di beranda).

## Data

Tersimpan di localStorage browser, terikat ke alamat situsnya (versi lokal: `localhost:5199`). Menghapus
data browser ikut menghapus progres, jadi ekspor cadangan sesekali dari halaman Statistik.

## Pengembangan

    npm test                    # tes unit (cepat)
    npm run typecheck
    npm run test:e2e            # uji browser, beberapa menit; butuh Edge atau Chrome
    npm run test:e2e -- logic   # sebagian: tahap1, mode-math, memori, kenalan, logic, spasial,
                                #           ponsel, ponsel-memori, ponsel-soal, offline
    npm run build

Uji browser memakai port 5198 dan 9333, serta profil browser sementara, jadi progresmu tidak tersentuh.
Tambahkan `--simpan` untuk menyimpan tangkapan layarnya.

Struktur singkat: `src/core` berisi logika murni (generator, penilaian, pemecah soal) tanpa React.
`src/sections` berisi layar per bagian, dan `src/app` berisi state, penangan keyboard, dan komponen
bersama. Wajah ada di `src/assets/wajah`; sumber dan lisensinya di `LISENSI.md` di folder itu.
