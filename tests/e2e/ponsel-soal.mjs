// Logic dan Spasial di ponsel: semua jawaban lewat sentuhan, tombol lanjut terlihat setelah menjawab.
export default async function ({ problems, sleep, send, js, shot, check, text, screen, stored }) {
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);

  const tap = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const count = (selector) => js(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  const narrow = () => js(`document.documentElement.scrollWidth <= innerWidth`);
  const width = () => js(`String(document.documentElement.scrollWidth)`);
  /** Elemen terlihat utuh di layar, tanpa perlu digulir. */
  const inView = (selector) =>
    js(`(() => { const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; })()`);
  const smallest = (selector) =>
    js(`Math.min(...[...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }))`);
  const attempts = async (part) => (await stored())?.[part]?.attempts ?? [];

  /* ---------- logic ---------- */
  await tap('[data-section=logic]');
  await sleep(150);
  await tap('[data-action=logic-start][data-kind=knights]');
  await sleep(150);
  check('ksatria: tidak melebar', await narrow(), await width());
  check('ksatria: ada tombol Jawab', (await text('[data-action=puzzle-next]')) === 'Jawab');
  await tap('[data-action=puzzle-next]');
  check('ksatria: Jawab sebelum lengkap ditolak', (await text('#feedback')).includes('semua orang') && (await attempts('logic')).length === 0);
  const guesses = await count('.guess');
  for (let i = 0; i < guesses; i++) await tap(`[data-guess="${i}"]`);
  await tap('[data-guess="0"]');
  check('ksatria: ketukan mengganti tebakan', (await text('[data-guess="0"] span')) === 'pembohong' && (await text('[data-guess="1"] span')) === 'ksatria');
  await tap('[data-action=puzzle-next]');
  await sleep(100);
  check('ksatria: jawaban tercatat', (await attempts('logic')).length === 1);
  check('ksatria: tombol lanjut terlihat setelah menjawab', await inView('[data-action=puzzle-next]'));
  check('ksatria: tombol berubah jadi Soal berikutnya', (await text('[data-action=puzzle-next]')) === 'Soal berikutnya');
  await shot('PS-ksatria');
  await tap('[data-action=puzzle-next]');
  await sleep(100);
  check('ksatria: lanjut ke soal 2', (await text('.hud')).includes('2 / 5'));
  await tap('#hint [data-action=home]');
  await sleep(150);

  await tap('[data-action=logic-start][data-kind=order]');
  await sleep(150);
  check('urutan: tidak melebar', await narrow(), await width());
  check('urutan: keyboard ponsel tidak dipanggil', (await js(`document.querySelector('#answer').inputMode`)) === 'none');
  const names = await count('[data-action=order-pick]');
  check('urutan: satu tombol per orang', names >= 3, String(names));
  check('urutan: tombol nama cukup besar', (await smallest('.name-picks button')) >= 44);
  await tap('[data-action=order-pick]');
  check('urutan: nama yang sudah dipilih tidak bisa dipilih lagi', await js(`document.querySelector('[data-action=order-pick]').disabled`));
  await tap('[data-action=puzzle-next]');
  check('urutan: belum lengkap ditolak', (await text('#feedback')).includes(`Ketuk ${names} nama`), await text('#feedback'));
  await tap('[data-action=order-undo]');
  check('urutan: Hapus mengosongkan pilihan terakhir', (await js(`document.querySelector('#answer').value`)) === '');
  for (let i = names - 1; i >= 0; i--) await tap(`.name-picks button:nth-child(${i + 1})`);
  const typed = await js(`document.querySelector('#answer').value`);
  check('urutan: kolom berisi inisial sesuai ketukan', typed.length === names && typed[0] === (await text(`.name-picks button:nth-child(${names})`))[0], typed);
  await tap('[data-action=puzzle-next]');
  await sleep(100);
  check('urutan: jawaban tercatat', (await attempts('logic')).filter((a) => a.kind === 'order').length === 1);
  check('urutan: tombol lanjut terlihat setelah menjawab', await inView('[data-action=puzzle-next]'));
  await shot('PS-urutan');
  await tap('#hint [data-action=home]');
  await sleep(150);

  /* ---------- spasial ---------- */
  await tap('[data-section=spatial]');
  await sleep(150);
  for (const kind of ['rotate2d', 'rotate3d', 'fold', 'count']) {
    await tap(`[data-action=spatial-start][data-kind=${kind}]`);
    await sleep(150);
    check(`${kind}: tidak melebar`, await narrow(), await width());
    check(`${kind}: pilihan cukup besar untuk jari`, (await smallest('.choice')) >= 44, String(await smallest('.choice')));
    check(`${kind}: pilihan terlihat tanpa gulir`, await inView('.choice:last-child'));
    await shot(`PS-${kind}`);
    // Jawab sampai ada yang salah, lalu pastikan tombol Lanjut muncul.
    let wrong = false;
    for (let i = 0; i < 6 && !wrong; i++) {
      await tap('.choice');
      await sleep(50);
      wrong = (await text('#feedback')).startsWith('Belum tepat');
      if (!wrong) {
        check(`${kind}: benar tanpa tombol lanjut`, (await count('[data-action=puzzle-next]')) === 0);
        await sleep(800);
      }
    }
    if (wrong) {
      check(`${kind}: salah memunculkan Lanjut yang terlihat`, await inView('[data-action=puzzle-next]'));
      const before = await text('.hud');
      await tap('[data-action=puzzle-next]');
      await sleep(100);
      check(`${kind}: Lanjut ke soal berikutnya`, (await text('.hud')) !== before, await text('.hud'));
    }
    check(`${kind}: jawaban tercatat`, (await attempts('spatial')).some((a) => a.kind === kind));
    await tap('#hint [data-action=home]');
    await sleep(150);
  }
  // Lipat kertas level 5: soal terbesar (empat gambar langkah, kisi 8 x 8).
  await js(`(() => { const d = JSON.parse(localStorage.getItem('latihan-otak:v1')); d.spatial.levels.fold = 5; localStorage.setItem('latihan-otak:v1', JSON.stringify(d)); })()`);
  await send('Page.reload');
  await sleep(1000);
  await tap('[data-section=spatial]');
  await sleep(150);
  await tap('[data-action=spatial-start][data-kind=fold]');
  await sleep(150);
  check('lipat level 5: gambar langkah satu baris', await js(`new Set([...document.querySelectorAll('.steps figure')].map((f) => Math.round(f.getBoundingClientRect().top))).size === 1`));
  check('lipat level 5: tidak melebar', await narrow(), await width());
  check('lipat level 5: semua pilihan terlihat tanpa gulir', await inView('.choice:last-child'));
  check('lipat level 5: pilihan dua kolom', await js(`getComputedStyle(document.querySelector('.options')).gridTemplateColumns.split(' ').length === 2`));
  await shot('PS-fold-5');

  // Hitung kubus level 5: kisi 4 x 4 setinggi 4, lalu jawab salah supaya susunan aslinya ikut tampil.
  await js(`(() => { const d = JSON.parse(localStorage.getItem('latihan-otak:v1')); d.spatial.levels.count = 5; localStorage.setItem('latihan-otak:v1', JSON.stringify(d)); })()`);
  await send('Page.reload');
  await sleep(1000);
  await tap('[data-section=spatial]');
  await sleep(150);
  await tap('[data-action=spatial-start][data-kind=count]');
  await sleep(150);
  check('kubus level 5: tidak melebar', await narrow(), await width());
  check('kubus level 5: petak tampak cukup besar', (await smallest('.view')) >= 120, String(await smallest('.view')));
  check('kubus level 5: semua pilihan terlihat tanpa gulir', await inView('.choice:last-child'));
  await shot('PS-count-5');
  let missed = false;
  for (let i = 0; i < 4 && !missed; i++) {
    await tap(`.choice:nth-child(${i + 1})`);
    await sleep(50);
    missed = (await text('#feedback')).startsWith('Belum tepat');
    if (!missed) await sleep(800);
  }
  check('kubus level 5 salah: tidak melebar', await narrow(), await width());
  check('kubus level 5 salah: tombol Lanjut terlihat', await inView('[data-action=puzzle-next]'));
  await shot('PS-count-5-salah');
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
