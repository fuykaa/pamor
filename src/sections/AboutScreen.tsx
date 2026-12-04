import { Kbd, goHome } from '../app/common';
import { ignorable, useKeys } from '../app/keys';
import { show } from '../app/state';
import { useTouch } from '../app/touch';

const KEYS: [string, string][] = [
  ['M E L A', 'Pindah bagian: Math, Memori, Logic, Spasial'],
  ['1 sampai 5', 'Pilih latihan (di Math: nyalakan atau matikan operasi)'],
  ['H R D C K', 'Math: Daily, Rush, Weakness drill, Custom, Kraepelin'],
  ['P S', 'Progress, Statistik dan cadangan data'],
  ['Enter', 'Jawab, lanjut, atau main lagi'],
  ['Esc', 'Berhenti atau kembali ke beranda'],
  ['B', 'Battle dengan teman'],
  ['T', 'Halaman ini'],
];

export function AboutScreen() {
  const touch = useTouch();
  useKeys((event) => {
    if (!ignorable(event) && event.key === 'Escape') goHome();
  });
  return (
    <>
      <header>
        <h1>Tentang Pamor</h1>
        <p lang="en">Forge a sharper mind, one rep at a time.</p>
        <p className="muted">Latihan singkat untuk mental math, memori, penalaran, dan spasial.</p>
      </header>
      <article className="prose">
        <section>
          <h2>Kenapa Pamor</h2>
          <p>
            Pamor adalah pola berkilau di bilah keris. Pola itu muncul karena logamnya dilipat dan ditempa berulang kali
            sampai tajam. Latihan di sini bekerja dengan cara yang sama: sedikit setiap hari, diulang terus.
          </p>
        </section>
        <section>
          <h2>Untuk siapa</h2>
          <p>
            Untuk siapa pun yang ingin menjaga kemampuan dasar tetap tajam, termasuk yang sedang bersiap menghadapi
            psikotes atau tes potensi. Jenis soalnya mirip beberapa bagian tes itu: berhitung cepat, penalaran logis, dan
            bangun ruang. Pamor bukan bank soal tes. Untuk persiapan, padukan dengan latihan soal dan simulasi yang sesuai
            format tes yang kamu hadapi.
          </p>
        </section>
        <section>
          <h2>Cara kerjanya</h2>
          <p>
            Semua soal dibuat otomatis, jadi tidak pernah habis. Level naik kalau kamu konsisten benar dan cukup cepat,
            dan turun kalau sering salah. Kunci jawaban logic dan spasial diperiksa dengan pemecah soal, jadi setiap soal
            punya tepat satu jawaban.
          </p>
        </section>
        <section>
          <h2>Yang bisa diharapkan</h2>
          <p>
            Kamu akan makin cepat dan teliti di jenis soal yang kamu latih. Riset belum menunjukkan bahwa latihan otak
            semacam ini menaikkan kecerdasan secara umum. Anggap seperti latihan otot tertentu: hasilnya nyata, tapi
            spesifik.
          </p>
        </section>
        <section>
          <h2>Data kamu</h2>
          <p>
            Semua progres tersimpan di perangkat ini saja. Tidak ada akun, iklan, atau pelacakan. Menghapus data browser
            ikut menghapus progres, jadi sesekali ekspor cadangan di halaman Statistik. Hanya Battle yang memakai internet,
            lewat Supabase: nama panggilan dan jawabanmu diteruskan ke lawan, dan tidak ada yang disimpan di server.
          </p>
          <button data-action="stats" onClick={() => show({ name: 'stats' })}>
            Buka Statistik dan cadangan
          </button>
        </section>
        <section>
          <h2>Pasang di HP</h2>
          <p>
            Di Chrome Android: menu titik tiga, lalu <strong>Instal aplikasi</strong> atau{' '}
            <strong>Tambahkan ke layar utama</strong>. Di Safari iPhone: tombol Bagikan, lalu{' '}
            <strong>Tambah ke Layar Utama</strong>. Setelah dibuka sekali, app jalan tanpa internet.
          </p>
        </section>
        {!touch && (
          <section>
            <h2>Tombol keyboard</h2>
            <table>
              <tbody>
                {KEYS.map(([key, what]) => (
                  <tr key={key}>
                    <th scope="row">{key}</th>
                    <td>{what}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <section>
          <h2>Kredit</h2>
          <p>
            Wajah di latihan Kenalan adalah potret sintetis buatan AI, bukan orang sungguhan, dari dataset{' '}
            <a href="https://huggingface.co/datasets/retowyss/Syn-Vis-v0" target="_blank" rel="noopener noreferrer">
              Syn-Vis-v0
            </a>{' '}
            oleh Reto Wyss (gambar CC0 1.0). Huruf Geist dan Geist Mono oleh Vercel (SIL Open Font License). Dibuat
            dengan React, TypeScript, dan Vite.
          </p>
        </section>
      </article>
      <div className="actions">
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
    </>
  );
}
