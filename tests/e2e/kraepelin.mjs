// Kraepelin: jam browser berjalan normal saat menjawab, lalu dipercepat 30 kali saat menunggu lajur berganti.
export default async function ({ problems, sleep, send, js, press, shot, check, text, screen, stored, waitFor }) {
  const SPEED = 30;
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const real = performance.now.bind(performance);
      let base = 0, from = real(), speed = 1;
      performance.now = () => base + (real() - from) * speed;
      window.__speed = (s) => { base = performance.now(); from = real(); speed = s; };
    })();`,
  });
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);

  const kraepelin = async () => (await stored())?.kraepelin;
  const fast = () => js(`window.__speed(${SPEED})`);
  const normal = () => js(`window.__speed(1)`);
  const status = () => text('#status');
  /** Jawaban benar untuk pasangan aktif, dibaca dari angka yang tampil. */
  const right = async () => {
    const [top, bottom] = await js(`[...document.querySelectorAll('.strip .digit.active')].map((d) => Number(d.textContent))`);
    return (top + bottom) % 10;
  };

  /* ---------- laptop ---------- */
  check('kartu Kraepelin di beranda Math', await js(`!!document.querySelector('[data-action=kraepelin]')`));
  check('beranda Math: Daily paling atas sebagai pintu masuk', await js(`document.querySelector('[data-action=daily]').getBoundingClientRect().bottom <= document.querySelector('[data-op=add]').getBoundingClientRect().top`));
  check('beranda Math: operasi bercentang dan disebut berlaku untuk Rush', await js(`document.querySelectorAll('.op .check').length === 4 && document.querySelector('.section-note').textContent.includes('Rush')`));
  await js(`document.querySelector('[data-op=div]').click()`);
  check('beranda Math: centang hilang saat operasi dimatikan', (await text('[data-op=div] .check')) === '' && (await text('[data-op=add] .check')) === '✓');
  await js(`document.querySelector('[data-op=div]').click()`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
  check('beranda Math masih muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  await shot('K-beranda');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });
  await press('k');
  await sleep(150);
  check('K membuka layar siap', (await status()) === 'siap' && (await js(`document.querySelector('#app').dataset.game`)) === 'kraepelin');
  await press('2');
  check('2 memilih Sedang', (await kraepelin()).preset === 'medium' && (await js(`document.querySelector('[data-preset=medium]').getAttribute('aria-pressed')`)) === 'true');
  await press('1');
  await press('b');
  check('B mematikan bunyi', (await kraepelin()).sound === false && (await text('[data-action=kraepelin-sound]')).includes('mati'));
  await press('b');
  check('B menyalakan lagi', (await kraepelin()).sound === true);
  await shot('K-siap');
  check('layar siap menjelaskan cara dan yang dinilai', (await text('.howto')).includes('digit terakhirnya') && (await text('.instruction')).includes('stabil'));
  check('contoh lajur bergerak', await (async () => {
    const first = await text('.demo figcaption');
    await sleep(1600);
    return first !== (await text('.demo figcaption'));
  })());
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
  check('layar siap muat di laptop, tombol Mulai terlihat', await js(`document.documentElement.scrollHeight <= innerHeight && document.querySelector('[data-action=kraepelin-begin]').getBoundingClientRect().bottom <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });

  // Coba 1 lajur: dua benar, satu salah, lalu kembali ke layar siap tanpa dicatat.
  await press('c');
  await sleep(100);
  check('C memulai coba 1 lajur', (await status()) === 'Lajur 1 / 1', await status());
  for (let i = 0; i < 2; i++) await press(String(await right()));
  await press(String(((await right()) + 1) % 10));
  await fast();
  await waitFor(`document.querySelector('#status')?.textContent === 'siap'`, 'kembali ke layar siap', 3000);
  await normal();
  check('hasil coba tampil: 3 jawaban, 2 benar', (await text('.trial-result')).includes('3 jawaban, 2 benar'), await text('.trial-result'));
  check('coba 1 lajur tidak dicatat', (await kraepelin()).sessions.length === 0);
  await shot('K-coba');

  // Esc di tengah tes: tidak dicatat.
  await press('Enter');
  await sleep(100);
  await press(String(await right()));
  await press('Escape');
  await sleep(100);
  check('Esc di tengah tes tidak mencatat', (await screen()) === 'home' && (await kraepelin()).sessions.length === 0);

  // Tes Singkat penuh: 5 benar lalu 1 salah di lajur 1, 3 benar di lajur 2, sisanya kosong.
  await press('k');
  await sleep(100);
  await press('Enter');
  await sleep(50);
  check('tes dimulai di lajur 1', (await status()) === 'Lajur 1 / 10', await status());
  for (let i = 0; i < 5; i++) await press(String(await right()));
  await press(String(((await right()) + 1) % 10));
  check('jawaban tampil di celah, tanpa tanda benar/salah', (await js(`[...document.querySelectorAll('.strip .slot')].filter((s) => s.textContent && s.textContent !== '?').length`)) >= 3 && !(await text('#feedback')));
  await shot('K-tes');
  await fast();
  await waitFor(`document.querySelector('#status')?.textContent.includes('Lajur 2')`, 'pindah ke lajur 2', 3000);
  await normal();
  check('pindah lajur sendiri setelah 15 detik', true);
  check('lajur baru mulai dari bawah, celah kosong', (await js(`[...document.querySelectorAll('.strip .slot')].filter((s) => /\\d/.test(s.textContent)).length`)) === 0);
  for (let i = 0; i < 3; i++) await press(String(await right()));
  await fast();
  await waitFor(`document.querySelector('#app').dataset.screen === 'kraepelin-result'`, 'hasil setelah 10 lajur', 10000);
  const saved = (await kraepelin()).sessions.at(-1);
  check('tersimpan: 10 lajur, jumlah dan salah per lajur', saved.counts.length === 10 && saved.counts[0] === 6 && saved.errors[0] === 1 && saved.counts[1] === 3 && saved.errors[1] === 0 && saved.counts.slice(2).every((c) => c === 0), JSON.stringify(saved));
  check('hasil: kecepatan 0,9 per lajur', (await text('.score')).startsWith('0,9'), await text('.score'));
  check('hasil: empat ukuran', (await js(`document.querySelectorAll('.tiles > div').length`)) === 4 && (await text('.tiles')).includes('1 salah'));
  check('hasil: kurva 10 titik dan tanda salah di lajur 1', (await js(`document.querySelector('.curve polyline').getAttribute('points').split(' ').length`)) === 10 && (await js(`document.querySelectorAll('.curve .miss').length`)) === 1);
  check('hasil: catatan versi latihan', (await text('#app')).includes('versi latihan'));
  check('hasil di laptop muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  await shot('K-hasil');
  await press('Escape');
  await sleep(100);
  check('beranda menampilkan hasil terakhir', (await text('[data-action=kraepelin]')).includes('Terakhir: 0,9 per lajur'), await text('[data-action=kraepelin]'));
  await press('p');
  await sleep(150);
  check('Progress Math memuat Kraepelin', (await text('#app')).includes('Kecepatan (jawaban per lajur)') && !(await js(`document.querySelector('#app').innerHTML.includes('NaN')`)));
  await shot('K-progress');
  await press('Escape');

  /* ---------- ponsel ---------- */
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.reload');
  await sleep(1200);
  /** Sentuhan sungguhan, supaya pointerdown ikut terpicu. */
  const touch = async (selector) => {
    const [x, y] = await js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await js(`document.querySelector('[data-action=kraepelin]').click()`);
  await sleep(150);
  check('ponsel: layar siap tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  check('ponsel: tombol Mulai terlihat', await js(`(() => { const r = document.querySelector('[data-action=kraepelin-begin]').getBoundingClientRect(); return r.bottom <= innerHeight; })()`));
  await shot('K-ponsel-siap');
  await normal();
  await js(`document.querySelector('[data-action=kraepelin-begin]').click()`);
  await sleep(100);
  check('ponsel: keypad 10 angka', (await js(`document.querySelectorAll('.keypad.digits button').length`)) === 10);
  check('ponsel: tombol angka cukup besar untuk jari', await js(`[...document.querySelectorAll('.keypad.digits button')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 48 && r.width >= 48; })`));
  check('ponsel: keypad dan lajur terlihat tanpa gulir', await js(`document.querySelector('.keypad.digits button:last-child').getBoundingClientRect().bottom <= innerHeight && document.querySelector('.strip').getBoundingClientRect().top >= 0`));
  for (let i = 0; i < 4; i++) await touch(`.keypad.digits [data-digit="${await right()}"]`);
  check('ponsel: sentuhan langsung jadi jawaban, 3 terakhir tampil', (await js(`[...document.querySelectorAll('.strip .slot')].filter((s) => /\\d/.test(s.textContent)).length`)) === 3);
  check('ponsel: tidak melebar saat tes', await js(`document.documentElement.scrollWidth <= innerWidth`));
  await shot('K-ponsel-tes');
  await fast();
  await waitFor(`document.querySelector('#app').dataset.screen === 'kraepelin-result'`, 'hasil di ponsel', 10000);
  check('ponsel: hasil tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  check('ponsel: 4 benar tercatat', (await kraepelin()).sessions.at(-1).counts[0] === 4 && (await kraepelin()).sessions.at(-1).errors[0] === 0);
  await shot('K-ponsel-hasil');
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
